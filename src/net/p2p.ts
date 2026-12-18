/**
 * Static WebRTC P2P Room & Waiting-Room Manager for DARK QUEEN (zero backend required).
 * Uses PeerJS public signaling + multi-provider STUN ICE servers for internet matches (GitHub Pages),
 * plus an automatic same-browser BroadcastChannel bridge when testing two tabs locally.
 *
 * Handshake & Conflict Guarantees:
 * - Guest joins ONLY with the room code + player name (Host is the sole rule authority).
 * - Guest retries `hello` automatically until Host replies with authoritative `lobby_state`
 *   (eliminates dropped-first-packet stalls on WebRTC).
 * - Dual-transport collision guard: once either BroadcastChannel (same browser) OR WebRTC
 *   DataConnection is active, the secondary transport never resets or overwrites the room.
 */

import Peer, { type DataConnection } from 'peerjs';
import type { GameAction } from '../game/types';
import {
  generateRoomCode,
  normalizeRoomCode,
  type GuestDeckChangePayload,
  type GuestHelloPayload,
  type P2PLobbySnapshot,
  type P2PMatchInitPayload,
} from './lobbyProtocol';
import { describeP2PFailure, p2pDiagnostics } from './p2pDiagnostics';

export {
  generateRoomCode,
  normalizeRoomCode,
  type GuestDeckChangePayload,
  type GuestHelloPayload,
  type P2PLobbySnapshot,
  type P2PMatchInitPayload,
};

export type P2PStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'error'
  | 'closed';

export type P2PMessage =
  | ({ type: 'hello' } & GuestHelloPayload)
  | { type: 'lobby_state'; lobby: P2PLobbySnapshot }
  | ({ type: 'guest_deck_change' } & GuestDeckChangePayload)
  | { type: 'ready_toggle'; ready: boolean }
  | { type: 'leave_lobby' }
  | { type: 'match_leave' }
  | { type: 'match_init'; payload: P2PMatchInitPayload }
  | { type: 'action'; seq: number; action: GameAction }
  | { type: 'rematch_offer'; by: 'host' | 'guest' }
  | { type: 'rematch_accept'; by: 'host' | 'guest' }
  | { type: 'rematch_decline'; by: 'host' | 'guest' }
  | { type: 'rematch_request'; payload: P2PMatchInitPayload };

const PEER_PREFIX = 'darkqueen-tarot-';
const PEER_OPTIONS = {
  debug: 0,
  secure: true,
  config: {
    iceCandidatePoolSize: 6,
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: 'stun:stun.relay.metered.ca:80' },
      {
        urls: 'turn:standard.relay.metered.ca:80',
        username: 'e8dd65b92f6dde54a4f1b43e',
        credential: '1lQ8oM0Q0k3W+V8w',
      },
      {
        urls: 'turn:standard.relay.metered.ca:80?transport=tcp',
        username: 'e8dd65b92f6dde54a4f1b43e',
        credential: '1lQ8oM0Q0k3W+V8w',
      },
      {
        urls: 'turn:standard.relay.metered.ca:443',
        username: 'e8dd65b92f6dde54a4f1b43e',
        credential: '1lQ8oM0Q0k3W+V8w',
      },
      {
        urls: 'turns:standard.relay.metered.ca:443?transport=tcp',
        username: 'e8dd65b92f6dde54a4f1b43e',
        credential: '1lQ8oM0Q0k3W+V8w',
      },
    ],
  },
};

export function buildInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `?room=${roomCode}`;
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  url.searchParams.delete('autostart');
  return url.toString();
}

export interface P2PCallbacks {
  onStatus: (status: P2PStatus, detail?: string) => void;
  onMessage: (msg: P2PMessage) => void;
  onGuestDisconnected?: () => void;
}

type LocalEnvelope = {
  senderId: string;
  role: 'host' | 'guest';
  msg: P2PMessage;
};

export class P2PRoomManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private localChannel: BroadcastChannel | null = null;
  private localConnected = false;
  private handshakeAcked = false;
  private instanceId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  private joinTimeout: number | null = null;
  private helloRetryInterval: number | null = null;
  private reconnectTimeout: number | null = null;
  private callbacks: P2PCallbacks | null = null;
  private outboundSeq = 0;
  private lastReceivedSeq = -1;
  private intentionallyClosed = false;
  public roomCode = '';
  public role: 'host' | 'guest' | null = null;

  private clearTimers(): void {
    if (this.joinTimeout !== null) {
      window.clearTimeout(this.joinTimeout);
      this.joinTimeout = null;
    }
    if (this.helloRetryInterval !== null) {
      window.clearInterval(this.helloRetryInterval);
      this.helloRetryInterval = null;
    }
    if (this.reconnectTimeout !== null) {
      window.clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
  }

  private closeLocalChannel(): void {
    try {
      this.localChannel?.close();
    } catch {
      /* noop */
    }
    this.localChannel = null;
    this.localConnected = false;
  }

  private openLocalChannel(roomCode: string, role: 'host' | 'guest'): void {
    if (typeof BroadcastChannel === 'undefined') return;
    this.closeLocalChannel();
    const ch = new BroadcastChannel(`darkqueen-p2p-${roomCode}`);
    this.localChannel = ch;
    ch.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
      const data = ev.data;
      if (!data || data.senderId === this.instanceId) return;
      if (data.role === role) return;
      // Ignore BroadcastChannel if a real WebRTC DataConnection is already open
      if (this.conn?.open) return;

      if (!this.localConnected) {
        this.localConnected = true;
        if (this.joinTimeout !== null) {
          window.clearTimeout(this.joinTimeout);
          this.joinTimeout = null;
        }
        p2pDiagnostics.log(
          'ok',
          'transport',
          'LOCAL_BRIDGE_OPEN',
          `Conectado via BroadcastChannel local (mesmo navegador) na sala ${this.roomCode}.`,
          `Connected via local BroadcastChannel (same browser) on room ${this.roomCode}.`,
          `role=${role}`,
        );
        this.callbacks?.onStatus('connected', this.roomCode);
      }
      if (data.msg.type === 'leave_lobby') {
        this.localConnected = false;
      }
      this.handleIncomingMessage(data.msg);
    };
  }

  private handleIncomingMessage(msg: P2PMessage): void {
    if (!msg || typeof msg !== 'object' || !('type' in msg)) return;
    if (msg.type === 'lobby_state' || msg.type === 'match_init') {
      if (!this.handshakeAcked) {
        p2pDiagnostics.log(
          'ok',
          'handshake',
          'HANDSHAKE_ACK',
          `Handshake confirmado pelo Anfitrião (${msg.type}).`,
          `Handshake confirmed by Host (${msg.type}).`,
          `room=${this.roomCode}`,
        );
      }
      this.handshakeAcked = true;
      this.clearTimers();
    }
    if (msg.type === 'action') {
      if (msg.seq <= this.lastReceivedSeq) {
        p2pDiagnostics.log(
          'warn',
          'sync',
          'DUPLICATE_SEQ_IGNORED',
          `Pacote de ação duplicado ignorado (seq=${msg.seq} <= ${this.lastReceivedSeq}).`,
          `Duplicate action packet ignored (seq=${msg.seq} <= ${this.lastReceivedSeq}).`,
          `action=${msg.action.type}`,
        );
        return; // Idempotency guard
      }
      this.lastReceivedSeq = msg.seq;
    }
    this.callbacks?.onMessage(msg);
  }

  public hostRoom(callbacks: P2PCallbacks, preferredCode?: string, attempt = 0): string {
    this.disconnect();
    this.intentionallyClosed = false;
    this.handshakeAcked = false;
    this.callbacks = callbacks;
    this.role = 'host';
    this.roomCode = preferredCode ? normalizeRoomCode(preferredCode) : generateRoomCode();
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;

    callbacks.onStatus('creating', this.roomCode);
    p2pDiagnostics.log(
      'info',
      'peer',
      'HOST_OPENING',
      `Abrindo sala ${this.roomCode} como Anfitrião (Brancas) no servidor PeerJS...`,
      `Opening room ${this.roomCode} as Host (White) on PeerJS server...`,
      `peerId=${PEER_PREFIX}${this.roomCode} attempt=${attempt}`,
    );
    this.openLocalChannel(this.roomCode, 'host');

    const peerId = `${PEER_PREFIX}${this.roomCode}`;
    const peer = new Peer(peerId, PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer || this.intentionallyClosed) return;
      p2pDiagnostics.log(
        'ok',
        'peer',
        'HOST_READY',
        `Sala ${this.roomCode} registrada na rede PeerJS! Aguardando Desafiante.`,
        `Room ${this.roomCode} registered on PeerJS network! Waiting for Challenger.`,
        `peerId=${peerId}`,
      );
      if (!this.conn?.open && !this.localConnected) {
        callbacks.onStatus('waiting', this.roomCode);
      }
    });

    peer.on('connection', (connection) => {
      if (this.peer !== peer || this.intentionallyClosed) return;
      // If same-browser local bridge already connected this room, do not disrupt it
      if (this.localConnected) {
        p2pDiagnostics.log(
          'info',
          'transport',
          'WEBRTC_IGNORED_LOCAL_ACTIVE',
          'Conexão WebRTC secundária ignorada (ponte local do mesmo navegador já ativa).',
          'Secondary WebRTC connection ignored (same-browser local bridge already active).',
        );
        try {
          connection.close();
        } catch {
          /* noop */
        }
        return;
      }
      if (this.conn) {
        const iceState = (
          this.conn as unknown as { peerConnection?: RTCPeerConnection }
        ).peerConnection?.iceConnectionState;
        const isAlive =
          this.conn.open &&
          iceState !== 'disconnected' &&
          iceState !== 'failed' &&
          iceState !== 'closed';
        if (isAlive) {
          p2pDiagnostics.log(
            'warn',
            'peer',
            'SECOND_GUEST_REJECTED',
            'Segunda conexão de desafiante recusada — já existe um jogador conectado na sala.',
            'Second challenger connection rejected — a player is already connected to this room.',
          );
          try {
            connection.close();
          } catch {
            /* noop */
          }
          return;
        }
        p2pDiagnostics.log(
          'warn',
          'transport',
          'ZOMBIE_CONN_CLEANED',
          'Conexão anterior inativa removida para permitir reconexão do Desafiante.',
          'Stale previous connection cleaned up to allow Challenger reconnect.',
          `prevIce=${iceState ?? 'unknown'}`,
        );
        // Clean up dead/zombie previous connection so the challenger can reconnect
        try {
          this.conn.close();
        } catch {
          /* noop */
        }
        this.conn = null;
      }
      p2pDiagnostics.log(
        'info',
        'peer',
        'INCOMING_CHALLENGER',
        'Desafiante iniciou conexão WebRTC com a sala.',
        'Challenger initiated WebRTC connection to room.',
        `remotePeer=${connection.peer}`,
      );
      this.attachConnection(connection);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer || this.intentionallyClosed) return;
      if (this.localConnected) return;
      const errType = (err as { type?: string })?.type;
      if (errType === 'unavailable-id' && attempt < 3) {
        p2pDiagnostics.log(
          'warn',
          'peer',
          'HOST_ID_COLLISION',
          `Código ${this.roomCode} já estava em uso — gerando novo código automaticamente.`,
          `Code ${this.roomCode} already in use — generating a fresh room code.`,
          `attempt=${attempt + 1}`,
        );
        this.hostRoom(callbacks, undefined, attempt + 1);
        return;
      }
      const code = errType || err?.message || 'Peer error';
      p2pDiagnostics.log(
        'error',
        'peer',
        code,
        describeP2PFailure(code, 'pt-BR'),
        describeP2PFailure(code, 'en'),
        err?.message,
      );
      callbacks.onStatus('error', code);
    });

    peer.on('disconnected', () => {
      if (this.peer !== peer || this.intentionallyClosed || peer.destroyed) return;
      if (this.conn?.open || this.localConnected) return;
      if (this.reconnectTimeout !== null) return;
      p2pDiagnostics.log(
        'warn',
        'peer',
        'SIGNALING_DISCONNECTED',
        'Sinalização PeerJS desconectou — tentando reconectar em 1,5s...',
        'PeerJS signaling disconnected — attempting reconnect in 1.5s...',
      );
      this.reconnectTimeout = window.setTimeout(() => {
        this.reconnectTimeout = null;
        if (this.peer !== peer || this.intentionallyClosed || peer.destroyed) return;
        try {
          peer.reconnect();
        } catch {
          callbacks.onStatus('closed');
        }
      }, 1500);
    });

    return this.roomCode;
  }

  public joinRoom(
    roomCodeInput: string,
    callbacks: P2PCallbacks,
    helloPayload: GuestHelloPayload,
  ): void {
    this.disconnect();
    this.intentionallyClosed = false;
    this.handshakeAcked = false;
    this.callbacks = callbacks;
    this.role = 'guest';
    this.roomCode = normalizeRoomCode(roomCodeInput);
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;

    if (!this.roomCode || this.roomCode.length < 7) {
      p2pDiagnostics.log(
        'error',
        'peer',
        'INVALID_CODE',
        describeP2PFailure('INVALID_CODE', 'pt-BR'),
        describeP2PFailure('INVALID_CODE', 'en'),
        `input="${roomCodeInput}"`,
      );
      callbacks.onStatus('error', 'INVALID_CODE');
      return;
    }

    callbacks.onStatus('connecting', this.roomCode);
    p2pDiagnostics.log(
      'info',
      'peer',
      'GUEST_JOINING',
      `Entrando na sala ${this.roomCode} como Desafiante (Pretas)...`,
      `Joining room ${this.roomCode} as Challenger (Black)...`,
      `guestName=${helloPayload.guestName}`,
    );

    let helloAttempts = 0;
    const postHello = () => {
      if (this.intentionallyClosed || this.handshakeAcked) return;
      if (this.conn?.open) {
        helloAttempts += 1;
        if (helloAttempts === 1) {
          p2pDiagnostics.log(
            'info',
            'handshake',
            'HELLO_SENT',
            'Enviando handshake inicial (hello) ao Anfitrião via WebRTC...',
            'Sending initial handshake (hello) to Host via WebRTC...',
          );
        } else if (helloAttempts === 5 || helloAttempts === 15) {
          p2pDiagnostics.log(
            'warn',
            'handshake',
            'HELLO_RETRY',
            `Aguardando resposta do Anfitrião (tentativa ${helloAttempts})...`,
            `Waiting for Host reply (attempt ${helloAttempts})...`,
          );
        }
        if (helloAttempts > 30) {
          this.clearTimers();
          p2pDiagnostics.log(
            'error',
            'handshake',
            'HANDSHAKE_TIMEOUT',
            describeP2PFailure('HANDSHAKE_TIMEOUT', 'pt-BR'),
            describeP2PFailure('HANDSHAKE_TIMEOUT', 'en'),
            `attempts=${helloAttempts}`,
          );
          callbacks.onStatus('error', 'HANDSHAKE_TIMEOUT');
          return;
        }
        this.conn.send({ type: 'hello', ...helloPayload } satisfies P2PMessage);
        return;
      }
      if (this.localChannel) {
        this.localChannel.postMessage({
          senderId: this.instanceId,
          role: 'guest',
          msg: { type: 'hello', ...helloPayload },
        } satisfies LocalEnvelope);
      }
    };

    // Same-browser tab bridge (instant when Host & Guest are in two tabs on the same browser)
    this.openLocalChannel(this.roomCode, 'guest');
    window.setTimeout(() => {
      postHello();
    }, 15);

    // Retry hello gently until Host replies with authoritative lobby_state
    this.helloRetryInterval = window.setInterval(() => {
      if (this.handshakeAcked || this.intentionallyClosed) {
        if (this.helloRetryInterval !== null) {
          window.clearInterval(this.helloRetryInterval);
          this.helloRetryInterval = null;
        }
        return;
      }
      postHello();
    }, 650);

    // Timeout guard if neither WebRTC nor same-browser bridge connects
    this.joinTimeout = window.setTimeout(() => {
      if (!this.handshakeAcked && !this.conn?.open && !this.localConnected && !this.intentionallyClosed) {
        this.clearTimers();
        p2pDiagnostics.log(
          'error',
          'transport',
          'CONNECTION_TIMEOUT',
          describeP2PFailure('CONNECTION_TIMEOUT', 'pt-BR'),
          describeP2PFailure('CONNECTION_TIMEOUT', 'en'),
          `room=${this.roomCode}`,
        );
        callbacks.onStatus('error', 'CONNECTION_TIMEOUT');
      }
    }, 25000);

    const peer = new Peer(PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', (myId) => {
      if (this.peer !== peer || this.localConnected || this.handshakeAcked || this.intentionallyClosed) return;
      const targetId = `${PEER_PREFIX}${this.roomCode}`;
      p2pDiagnostics.log(
        'info',
        'peer',
        'GUEST_DIALING_HOST',
        `Conectado ao servidor PeerJS. Discando para o Anfitrião (${this.roomCode})...`,
        `Connected to PeerJS server. Dialing Host (${this.roomCode})...`,
        `myId=${myId} target=${targetId}`,
      );
      const connection = peer.connect(targetId, { reliable: true, serialization: 'json' });
      this.attachConnection(connection, () => {
        // Real WebRTC succeeded before BroadcastChannel — stop BroadcastChannel to prevent dual-transport collision
        this.closeLocalChannel();
        postHello();
      });
    });

    peer.on('error', (err) => {
      if (this.peer !== peer || this.localConnected || this.handshakeAcked || this.intentionallyClosed) return;
      // Allow a brief grace window for same-browser BroadcastChannel before failing on PeerJS signaling error
      const errType = (err as { type?: string })?.type;
      window.setTimeout(() => {
        if (this.peer !== peer || this.localConnected || this.handshakeAcked || this.intentionallyClosed) return;
        this.clearTimers();
        const code = errType || err?.message || 'Peer error';
        p2pDiagnostics.log(
          'error',
          'peer',
          code,
          describeP2PFailure(code, 'pt-BR'),
          describeP2PFailure(code, 'en'),
          err?.message,
        );
        callbacks.onStatus('error', code);
      }, 250);
    });
  }

  private attachConnection(connection: DataConnection, onOpenExtra?: () => void): void {
    this.conn = connection;

    // Monitor underlying WebRTC ICE state & candidate types so NAT/firewall failures are crystal clear
    const pc = (connection as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
    if (pc && typeof pc.addEventListener === 'function') {
      const seenCandidateTypes = new Set<string>();
      pc.addEventListener('icecandidate', (ev) => {
        if (this.conn !== connection || this.intentionallyClosed || this.localConnected) return;
        const candStr = ev.candidate?.candidate ?? '';
        const typeMatch = candStr.match(/\btyp\s+(host|srflx|prflx|relay)\b/);
        if (typeMatch && !seenCandidateTypes.has(typeMatch[1])) {
          seenCandidateTypes.add(typeMatch[1]);
          const kind = typeMatch[1];
          const labelPt =
            kind === 'relay'
              ? 'TURN relay (atravessa NAT restrito)'
              : kind === 'srflx'
                ? 'STUN público (IP externo)'
                : 'rede local (host)';
          p2pDiagnostics.log(
            'info',
            'ice',
            `ICE_CANDIDATE_${kind.toUpperCase()}`,
            `Candidato ICE descoberto: ${labelPt}.`,
            `ICE candidate discovered: ${kind}.`,
          );
        }
      });

      pc.addEventListener('iceconnectionstatechange', () => {
        if (this.conn !== connection || this.intentionallyClosed || this.localConnected) return;
        const st = pc.iceConnectionState;
        if (st === 'failed') {
          this.clearTimers();
          p2pDiagnostics.log(
            'error',
            'ice',
            'ICE_FAILED',
            describeP2PFailure('ICE_FAILED', 'pt-BR'),
            describeP2PFailure('ICE_FAILED', 'en'),
            `candidates=${Array.from(seenCandidateTypes).join(',') || 'none'}`,
          );
          if (this.role === 'host') {
            this.callbacks?.onGuestDisconnected?.();
          } else {
            this.callbacks?.onStatus('error', 'ICE_FAILED');
          }
        } else if (st === 'disconnected') {
          p2pDiagnostics.log(
            'warn',
            'ice',
            'ICE_DISCONNECTED',
            'Conexão WebRTC instável (ICE disconnected) — aguardando recuperação...',
            'WebRTC connection unstable (ICE disconnected) — waiting for recovery...',
          );
        } else if (st === 'connected' || st === 'completed') {
          p2pDiagnostics.log(
            'ok',
            'ice',
            `ICE_${st.toUpperCase()}`,
            `Túnel WebRTC estabelecido (${st}).`,
            `WebRTC tunnel established (${st}).`,
            `candidates=${Array.from(seenCandidateTypes).join(',') || 'direct'}`,
          );
        }
      });
    }

    connection.on('open', () => {
      if (this.conn !== connection || this.intentionallyClosed) return;
      if (this.localConnected) {
        try {
          connection.close();
        } catch {
          /* noop */
        }
        return;
      }
      if (this.joinTimeout !== null) {
        window.clearTimeout(this.joinTimeout);
        this.joinTimeout = null;
      }
      p2pDiagnostics.log(
        'ok',
        'transport',
        'WEBRTC_DATA_OPEN',
        `Canal de dados WebRTC aberto na sala ${this.roomCode}!`,
        `WebRTC DataChannel open on room ${this.roomCode}!`,
        `role=${this.role}`,
      );
      this.callbacks?.onStatus('connected', this.roomCode);
      onOpenExtra?.();
    });

    connection.on('data', (raw) => {
      if (this.conn !== connection || this.intentionallyClosed) return;
      this.handleIncomingMessage(raw as P2PMessage);
    });

    connection.on('close', () => {
      if (this.conn === connection) {
        this.conn = null;
      }
      if (this.intentionallyClosed || this.localConnected) return;
      p2pDiagnostics.log(
        'warn',
        'transport',
        'DATA_CLOSED',
        this.role === 'host'
          ? 'O Desafiante desconectou. Sala voltou para espera.'
          : 'Conexão WebRTC com o Anfitrião foi encerrada.',
        this.role === 'host'
          ? 'Challenger disconnected. Room returned to waiting state.'
          : 'WebRTC connection to Host was closed.',
      );
      if (this.role === 'host' && this.peer && !this.peer.destroyed) {
        this.callbacks?.onGuestDisconnected?.();
      } else {
        this.callbacks?.onStatus('closed');
      }
    });

    connection.on('error', (err) => {
      if (this.conn !== connection || this.localConnected || this.intentionallyClosed) return;
      const msg = err?.message || 'Connection error';
      p2pDiagnostics.log(
        'error',
        'transport',
        'DATA_ERROR',
        `Erro no canal de dados WebRTC: ${msg}`,
        `WebRTC DataChannel error: ${msg}`,
      );
      this.callbacks?.onStatus('error', msg);
    });
  }

  public send(msg: P2PMessage): boolean {
    if (this.conn && this.conn.open) {
      this.conn.send(msg);
      return true;
    }
    if (this.localConnected && this.localChannel && this.role) {
      this.localChannel.postMessage({
        senderId: this.instanceId,
        role: this.role,
        msg,
      } satisfies LocalEnvelope);
      return true;
    }
    p2pDiagnostics.log(
      'error',
      'sync',
      'SEND_FAILED',
      describeP2PFailure('SEND_FAILED', 'pt-BR'),
      describeP2PFailure('SEND_FAILED', 'en'),
      `msg=${msg.type}`,
    );
    return false;
  }

  public sendAction(action: GameAction): boolean {
    this.outboundSeq += 1;
    const seq = this.outboundSeq;
    const ok = this.send({ type: 'action', seq, action });
    if (ok) {
      const transport = this.conn?.open ? 'webrtc' : 'broadcast_channel';
      p2pDiagnostics.log(
        'info',
        'sync',
        'ACTION_SENT',
        `Ação enviada (#${seq}: ${action.type}).`,
        `Action sent (#${seq}: ${action.type}).`,
        `via=${transport}`,
      );
    }
    return ok;
  }

  public resetSeq(): void {
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;
  }

  public disconnect(): void {
    this.intentionallyClosed = true;
    this.handshakeAcked = false;
    this.clearTimers();
    try {
      if (this.conn?.open) {
        this.conn.send({ type: 'leave_lobby' } satisfies P2PMessage);
      } else if (this.localConnected && this.localChannel && this.role) {
        this.localChannel.postMessage({
          senderId: this.instanceId,
          role: this.role,
          msg: { type: 'leave_lobby' },
        } satisfies LocalEnvelope);
      }
    } catch {
      /* noop */
    }
    try {
      this.conn?.close();
    } catch {
      /* noop */
    }
    try {
      this.peer?.destroy();
    } catch {
      /* noop */
    }
    this.closeLocalChannel();
    this.conn = null;
    this.peer = null;
    this.role = null;
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;
  }
}

export const p2pManager = new P2PRoomManager();
