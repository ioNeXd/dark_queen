/**
 * Static P2P Room & Waiting-Room Manager for DARK QUEEN (zero custom backend required).
 *
 * 3-Tier Resilient Transport Architecture:
 * 1. Same-browser BroadcastChannel bridge (instant <5ms when testing two tabs locally).
 * 2. Direct WebRTC DataChannel via PeerJS public signaling + multi-provider STUN/TURN.
 * 3. Automatic Cloud WebSocket Relay (MQTT-over-WSS with multi-broker failover: EMQX -> HiveMQ)
 *    that activates automatically whenever WebRTC cannot traverse CGNAT, Symmetric NAT,
 *    strict firewalls, 4G/5G mobile carriers, or Brave Shields WebRTC blocking.
 *
 * Handshake & Conflict Guarantees:
 * - Guest joins ONLY with the room code + player name (Host is the sole rule authority).
 * - Guest retries `hello` automatically until Host replies with authoritative `lobby_state`
 *   (eliminates dropped-first-packet stalls on WebRTC and Relay).
 * - Single-transport lock: once Local, WebRTC, or Cloud WSS Relay is active, secondary
 *   transports never reset, overwrite, or duplicate messages.
 */

import type Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import type { GameAction } from '../game/types';
import {
  generateRoomCode,
  normalizeRoomCode,
  type GuestDeckChangePayload,
  type GuestHelloPayload,
  type P2PLobbySnapshot,
  type P2PMatchInitPayload,
} from './lobbyProtocol';
import { MqttWsRelay } from './mqttRelay';
import { describeP2PFailure, p2pDiagnostics } from './p2pDiagnostics';

let peerCtorPromise: Promise<typeof Peer> | null = null;
function loadPeerCtor(): Promise<typeof Peer> {
  if (!peerCtorPromise) {
    peerCtorPromise = import('peerjs').then((mod) => mod.default);
  }
  return peerCtorPromise;
}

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

export type ActiveTransport = 'none' | 'local' | 'webrtc' | 'relay';

const PEER_PREFIX = 'darkqueen-tarot-';
const RELAY_TOPIC_PREFIX = 'darkqueen/p2p/v1/';
const WEBRTC_GRACE_BEFORE_RELAY_MS = 4500;
const JOIN_TIMEOUT_MS = 25000;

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
    ],
  },
};

function isRelayForcedByQuery(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mode = new URLSearchParams(window.location.search).get('p2p');
    return mode === 'relay';
  } catch {
    return false;
  }
}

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

type RelayEnvelope = {
  senderId: string;
  role: 'host' | 'guest';
  msgId: string;
  msg: P2PMessage;
};

export class P2PRoomManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private localChannel: BroadcastChannel | null = null;
  private relay: MqttWsRelay | null = null;
  private activeTransport: ActiveTransport = 'none';
  private relayPeerSenderId: string | null = null;
  private relayPeerGuestId: string | null = null;
  private seenRelayMsgIds = new Set<string>();
  private relayMsgCounter = 0;
  private hostMarkedWaiting = false;
  private handshakeAcked = false;
  private instanceId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  private joinTimeout: number | null = null;
  private relayFallbackTimeout: number | null = null;
  private helloRetryInterval: number | null = null;
  private reconnectTimeout: number | null = null;
  private visibilityListener: (() => void) | null = null;
  private callbacks: P2PCallbacks | null = null;
  private outboundSeq = 0;
  private lastReceivedSeq = -1;
  private intentionallyClosed = false;
  public roomCode = '';
  public role: 'host' | 'guest' | null = null;

  public get transport(): ActiveTransport {
    return this.activeTransport;
  }

  private clearTimers(): void {
    if (this.joinTimeout !== null) {
      window.clearTimeout(this.joinTimeout);
      this.joinTimeout = null;
    }
    if (this.relayFallbackTimeout !== null) {
      window.clearTimeout(this.relayFallbackTimeout);
      this.relayFallbackTimeout = null;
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

  private removeVisibilityListener(): void {
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
  }

  private closeLocalChannel(): void {
    try {
      this.localChannel?.close();
    } catch {
      /* noop */
    }
    this.localChannel = null;
    if (this.activeTransport === 'local') {
      this.activeTransport = 'none';
    }
  }

  private closeRelay(): void {
    try {
      this.relay?.close();
    } catch {
      /* noop */
    }
    this.relay = null;
    this.relayPeerSenderId = null;
    this.relayPeerGuestId = null;
    if (this.activeTransport === 'relay') {
      this.activeTransport = 'none';
    }
  }

  private recordRelayMsgId(msgId: string): boolean {
    if (this.seenRelayMsgIds.has(msgId)) return false;
    this.seenRelayMsgIds.add(msgId);
    if (this.seenRelayMsgIds.size > 250) {
      const first = this.seenRelayMsgIds.values().next().value;
      if (first !== undefined) {
        this.seenRelayMsgIds.delete(first);
      }
    }
    return true;
  }

  private publishOverRelay(msg: P2PMessage): boolean {
    if (!this.relay || !this.role) return false;
    this.relayMsgCounter += 1;
    const envelope: RelayEnvelope = {
      senderId: this.instanceId,
      role: this.role,
      msgId: `${this.instanceId}-${this.relayMsgCounter}`,
      msg,
    };
    return this.relay.publish(JSON.stringify(envelope));
  }

  private openLocalChannel(roomCode: string, role: 'host' | 'guest'): void {
    if (typeof BroadcastChannel === 'undefined') return;
    if (isRelayForcedByQuery()) return;
    this.closeLocalChannel();
    const ch = new BroadcastChannel(`darkqueen-p2p-${roomCode}`);
    this.localChannel = ch;
    ch.onmessage = (ev: MessageEvent<LocalEnvelope>) => {
      const data = ev.data;
      if (!data || data.senderId === this.instanceId) return;
      if (data.role === role) return;
      // Ignore BroadcastChannel if WebRTC or Cloud Relay is already active
      if (this.activeTransport === 'webrtc' || this.activeTransport === 'relay') return;

      if (this.activeTransport !== 'local') {
        this.activeTransport = 'local';
        if (this.joinTimeout !== null) {
          window.clearTimeout(this.joinTimeout);
          this.joinTimeout = null;
        }
        if (this.relayFallbackTimeout !== null) {
          window.clearTimeout(this.relayFallbackTimeout);
          this.relayFallbackTimeout = null;
        }
        this.closeRelay();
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
        this.activeTransport = 'none';
      }
      this.handleIncomingMessage(data.msg);
    };
  }

  private openRelayChannel(
    roomCode: string,
    role: 'host' | 'guest',
    onReadyExtra?: (brokerName: string) => void,
  ): void {
    if (typeof WebSocket === 'undefined' || this.intentionallyClosed) return;
    if (this.relay) return;

    const topic = `${RELAY_TOPIC_PREFIX}${roomCode}`;
    const clientId = `dq-${role}-${roomCode.replace(/[^A-Z0-9]/gi, '')}-${Math.random().toString(36).slice(2, 7)}`;

    const relay = new MqttWsRelay(topic, clientId, {
      onReady: (brokerName) => {
        if (this.relay !== relay || this.intentionallyClosed) return;
        p2pDiagnostics.log(
          'info',
          'transport',
          'RELAY_READY',
          role === 'host'
            ? `Canal de contingência Cloud WSS pronto (${brokerName}) — protege contra NAT/CGNAT.`
            : `Conectado ao relay Cloud WSS (${brokerName}). Enviando handshake ao Anfitrião...`,
          role === 'host'
            ? `Cloud WSS fallback channel ready (${brokerName}) — protects against NAT/CGNAT.`
            : `Connected to Cloud WSS relay (${brokerName}). Sending handshake to Host...`,
          `room=${roomCode}`,
        );
        onReadyExtra?.(brokerName);
      },
      onMessage: (payloadText) => {
        if (this.relay !== relay || this.intentionallyClosed) return;
        let envelope: RelayEnvelope;
        try {
          envelope = JSON.parse(payloadText) as RelayEnvelope;
        } catch {
          return;
        }
        if (!envelope || !envelope.msg || envelope.senderId === this.instanceId) return;
        if (envelope.role === role) return;
        if (envelope.msgId && !this.recordRelayMsgId(envelope.msgId)) return;
        // Ignore Relay if Local or WebRTC is already active
        if (this.activeTransport === 'local' || this.activeTransport === 'webrtc') return;

        if (role === 'host') {
          const isNewGuest =
            this.relayPeerSenderId !== null && this.relayPeerSenderId !== envelope.senderId;
          if (isNewGuest) {
            const sameGuestReconnecting =
              envelope.msg.type === 'hello' &&
              this.relayPeerGuestId !== null &&
              envelope.msg.guestId === this.relayPeerGuestId;
            if (!sameGuestReconnecting) {
              p2pDiagnostics.log(
                'warn',
                'peer',
                'SECOND_GUEST_REJECTED',
                'Segunda conexão de desafiante recusada via Relay — já existe um jogador conectado.',
                'Second challenger connection rejected via Relay — a player is already connected.',
              );
              return;
            }
          }
          if (envelope.msg.type === 'hello') {
            this.relayPeerSenderId = envelope.senderId;
            this.relayPeerGuestId = envelope.msg.guestId;
          }
        }

        if (this.activeTransport !== 'relay') {
          this.activeTransport = 'relay';
          if (this.joinTimeout !== null) {
            window.clearTimeout(this.joinTimeout);
            this.joinTimeout = null;
          }
          if (this.relayFallbackTimeout !== null) {
            window.clearTimeout(this.relayFallbackTimeout);
            this.relayFallbackTimeout = null;
          }
          // Close local bridge and any half-open WebRTC attempt to lock single transport
          this.closeLocalChannel();
          if (this.conn) {
            try {
              this.conn.close();
            } catch {
              /* noop */
            }
            this.conn = null;
          }
          p2pDiagnostics.log(
            'ok',
            'transport',
            'RELAY_SESSION_OPEN',
            `Conexão estabelecida via Cloud WSS Relay (${relay.activeBrokerName}) na sala ${this.roomCode}!`,
            `Connection established via Cloud WSS Relay (${relay.activeBrokerName}) on room ${this.roomCode}!`,
            `role=${role}`,
          );
          this.callbacks?.onStatus('connected', this.roomCode);
        }

        if (envelope.msg.type === 'leave_lobby') {
          if (role === 'host') {
            this.relayPeerSenderId = null;
            this.relayPeerGuestId = null;
            this.activeTransport = 'none';
          }
        }
        this.handleIncomingMessage(envelope.msg);
      },
      onError: (reason, brokerName) => {
        if (this.relay !== relay || this.intentionallyClosed) return;
        p2pDiagnostics.log(
          'warn',
          'transport',
          'RELAY_BROKER_WARN',
          `Broker Cloud WSS (${brokerName}) instável (${reason}) — tentando próximo broker...`,
          `Cloud WSS broker (${brokerName}) unstable (${reason}) — trying next broker...`,
        );
      },
      onDisconnected: (brokerName) => {
        if (this.relay !== relay || this.intentionallyClosed) return;
        p2pDiagnostics.log(
          'warn',
          'transport',
          'RELAY_RECONNECTING',
          `Relay Cloud WSS (${brokerName}) desconectou — reconectando automaticamente...`,
          `Cloud WSS relay (${brokerName}) disconnected — reconnecting automatically...`,
        );
      },
    });

    this.relay = relay;
    relay.connect();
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
          `room=${this.roomCode} via=${this.activeTransport}`,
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
    this.hostMarkedWaiting = false;
    this.activeTransport = 'none';
    this.callbacks = callbacks;
    this.role = 'host';
    this.roomCode = preferredCode ? normalizeRoomCode(preferredCode) : generateRoomCode();
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;

    const markHostWaiting = () => {
      if (this.intentionallyClosed || this.hostMarkedWaiting) return;
      if (this.activeTransport !== 'none') return;
      this.hostMarkedWaiting = true;
      callbacks.onStatus('waiting', this.roomCode);
    };

    callbacks.onStatus('creating', this.roomCode);
    p2pDiagnostics.log(
      'info',
      'peer',
      'HOST_OPENING',
      `Abrindo sala ${this.roomCode} como Anfitrião (Brancas) na rede P2P + Cloud WSS Relay...`,
      `Opening room ${this.roomCode} as Host (White) on P2P + Cloud WSS Relay...`,
      `peerId=${PEER_PREFIX}${this.roomCode} attempt=${attempt}`,
    );

    this.openLocalChannel(this.roomCode, 'host');
    // Always open Cloud WSS Relay in standby so Guests behind CGNAT/Symmetric NAT/firewalls connect seamlessly
    this.openRelayChannel(this.roomCode, 'host', () => {
      markHostWaiting();
    });

    // Keep Host PeerJS signaling & Cloud WSS Relay alive when returning from background tab (e.g. sharing invite on WhatsApp/Discord)
    if (typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (document.visibilityState !== 'visible' || this.intentionallyClosed) return;
        if (this.relay) {
          this.relay.ensureConnected();
        }
        const activePeer = this.peer;
        if (
          activePeer &&
          !activePeer.destroyed &&
          activePeer.disconnected &&
          this.activeTransport === 'none'
        ) {
          p2pDiagnostics.log(
            'info',
            'peer',
            'SIGNALING_WAKE_RECONNECT',
            'Aba reativada — reconectando sinalização PeerJS...',
            'Tab resumed — reconnecting PeerJS signaling...',
          );
          try {
            activePeer.reconnect();
          } catch {
            /* relay remains active */
          }
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }

    if (isRelayForcedByQuery()) {
      p2pDiagnostics.log(
        'info',
        'transport',
        'RELAY_FORCED_MODE',
        'Modo Cloud WSS Relay forçado (?p2p=relay) — ignorando WebRTC direto.',
        'Cloud WSS Relay mode forced (?p2p=relay) — skipping direct WebRTC.',
      );
      return this.roomCode;
    }

    const expectedRoom = this.roomCode;
    const peerId = `${PEER_PREFIX}${expectedRoom}`;

    void loadPeerCtor()
      .then((PeerCtor) => {
        if (this.intentionallyClosed || this.roomCode !== expectedRoom) return;
        const peer = new PeerCtor(peerId, PEER_OPTIONS);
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
          markHostWaiting();
        });

        peer.on('connection', (connection) => {
          if (this.peer !== peer || this.intentionallyClosed) return;
          // If same-browser local bridge or Cloud Relay already connected this room, do not disrupt it
          if (this.activeTransport === 'local' || this.activeTransport === 'relay') {
            p2pDiagnostics.log(
              'info',
              'transport',
              'WEBRTC_IGNORED_OTHER_ACTIVE',
              `Conexão WebRTC secundária ignorada (transporte ${this.activeTransport} já ativo).`,
              `Secondary WebRTC connection ignored (${this.activeTransport} transport already active).`,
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
          if (this.activeTransport === 'local' || this.activeTransport === 'relay') return;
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
          // If Cloud WSS Relay is active/ready, keep the room open without failing!
          if (this.relay) {
            p2pDiagnostics.log(
              'warn',
              'peer',
              'PEERJS_FALLBACK_RELAY',
              `Sinalização PeerJS falhou (${code}) — mantendo sala aberta via Cloud WSS Relay.`,
              `PeerJS signaling failed (${code}) — keeping room open via Cloud WSS Relay.`,
            );
            if (this.relay.ready) {
              markHostWaiting();
            }
            return;
          }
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
          if (this.activeTransport !== 'none') return;
          if (this.reconnectTimeout !== null) return;
          p2pDiagnostics.log(
            'warn',
            'peer',
            'SIGNALING_DISCONNECTED',
            'Sinalização PeerJS desconectou — tentando reconectar em 1,5s (Cloud WSS Relay segue ativo)...',
            'PeerJS signaling disconnected — reconnecting in 1.5s (Cloud WSS Relay remains active)...',
          );
          this.reconnectTimeout = window.setTimeout(() => {
            this.reconnectTimeout = null;
            if (this.peer !== peer || this.intentionallyClosed || peer.destroyed) return;
            try {
              peer.reconnect();
            } catch {
              if (!this.relay?.ready) {
                callbacks.onStatus('closed');
              }
            }
          }, 1500);
        });
      })
      .catch((err) => {
        if (this.intentionallyClosed || this.roomCode !== expectedRoom) return;
        p2pDiagnostics.log(
          'warn',
          'peer',
          'PEERJS_IMPORT_FAILED',
          'Falha ao carregar módulo WebRTC — sala permanece operando via Cloud WSS Relay.',
          'Failed to load WebRTC module — room continues via Cloud WSS Relay.',
          err instanceof Error ? err.message : String(err),
        );
        if (this.relay?.ready) {
          markHostWaiting();
        }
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
    this.activeTransport = 'none';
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
    let relayHelloLogged = false;
    const postHello = () => {
      if (this.intentionallyClosed || this.handshakeAcked) return;
      if (this.conn?.open && (this.activeTransport === 'webrtc' || this.activeTransport === 'none')) {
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

      if (this.relay?.ready && this.activeTransport !== 'local' && this.activeTransport !== 'webrtc') {
        if (!relayHelloLogged) {
          relayHelloLogged = true;
          p2pDiagnostics.log(
            'info',
            'handshake',
            'HELLO_SENT_RELAY',
            'Enviando handshake (hello) ao Anfitrião via Cloud WSS Relay...',
            'Sending handshake (hello) to Host via Cloud WSS Relay...',
          );
        }
        this.publishOverRelay({ type: 'hello', ...helloPayload });
      }

      if (this.localChannel && this.activeTransport !== 'webrtc' && this.activeTransport !== 'relay') {
        this.localChannel.postMessage({
          senderId: this.instanceId,
          role: 'guest',
          msg: { type: 'hello', ...helloPayload },
        } satisfies LocalEnvelope);
      }
    };

    const activateRelayFallback = (reason: string) => {
      if (this.intentionallyClosed || this.handshakeAcked) return;
      if (this.activeTransport === 'local' || this.activeTransport === 'webrtc') return;
      if (this.relay) return;
      if (this.relayFallbackTimeout !== null) {
        window.clearTimeout(this.relayFallbackTimeout);
        this.relayFallbackTimeout = null;
      }
      p2pDiagnostics.log(
        'info',
        'transport',
        'RELAY_FALLBACK_ACTIVATING',
        `Ativando rota de contingência Cloud WSS Relay (${reason}) para atravessar NAT/firewall...`,
        `Activating Cloud WSS Relay fallback (${reason}) to traverse NAT/firewall...`,
        `room=${this.roomCode}`,
      );
      this.openRelayChannel(this.roomCode, 'guest', () => {
        postHello();
      });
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

    // Timeout guard if none of Local, WebRTC, or Cloud WSS Relay connects
    this.joinTimeout = window.setTimeout(() => {
      if (!this.handshakeAcked && this.activeTransport === 'none' && !this.intentionallyClosed) {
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
    }, JOIN_TIMEOUT_MS);

    if (isRelayForcedByQuery()) {
      activateRelayFallback('forced ?p2p=relay');
      return;
    }

    // Automatic Cloud WSS Relay fallback if direct WebRTC doesn't open within 4.5s
    this.relayFallbackTimeout = window.setTimeout(() => {
      this.relayFallbackTimeout = null;
      activateRelayFallback('WebRTC > 4.5s');
    }, WEBRTC_GRACE_BEFORE_RELAY_MS);

    const expectedRoom = this.roomCode;
    void loadPeerCtor()
      .then((PeerCtor) => {
        if (
          this.intentionallyClosed ||
          this.roomCode !== expectedRoom ||
          this.activeTransport === 'local' ||
          this.activeTransport === 'relay' ||
          this.handshakeAcked
        ) {
          return;
        }
        const peer = new PeerCtor(PEER_OPTIONS);
        this.peer = peer;

        peer.on('open', (myId) => {
          if (
            this.peer !== peer ||
            this.activeTransport === 'local' ||
            this.activeTransport === 'relay' ||
            this.handshakeAcked ||
            this.intentionallyClosed
          ) {
            return;
          }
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
          this.attachConnection(
            connection,
            () => {
              // Real WebRTC succeeded before BroadcastChannel/Relay — close secondary transports
              this.closeLocalChannel();
              this.closeRelay();
              postHello();
            },
            (iceReason) => {
              activateRelayFallback(iceReason);
            },
          );
        });

        peer.on('error', (err) => {
          if (
            this.peer !== peer ||
            this.activeTransport === 'local' ||
            this.activeTransport === 'relay' ||
            this.handshakeAcked ||
            this.intentionallyClosed
          ) {
            return;
          }
          const errType = (err as { type?: string })?.type || err?.message || 'Peer error';
          // Trigger Cloud WSS Relay immediately instead of aborting on PeerJS/NAT errors
          p2pDiagnostics.log(
            'warn',
            'peer',
            `PEERJS_${errType.toUpperCase()}`,
            `PeerJS retornou "${errType}" — tentando conectar via Cloud WSS Relay...`,
            `PeerJS returned "${errType}" — falling back to Cloud WSS Relay...`,
          );
          activateRelayFallback(`PeerJS ${errType}`);
        });
      })
      .catch(() => {
        if (this.intentionallyClosed || this.roomCode !== expectedRoom) return;
        activateRelayFallback('PeerJS dynamic import failed');
      });
  }

  private attachConnection(
    connection: DataConnection,
    onOpenExtra?: () => void,
    onIceFallback?: (reason: string) => void,
  ): void {
    this.conn = connection;

    // Monitor underlying WebRTC ICE state, signaling state, and candidate errors
    const pc = (connection as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
    if (pc && typeof pc.addEventListener === 'function') {
      const seenCandidateTypes = new Set<string>();
      const seenIceErrors = new Set<string>();

      pc.addEventListener('signalingstatechange', () => {
        if (this.conn !== connection || this.intentionallyClosed) return;
        if (this.activeTransport === 'local' || this.activeTransport === 'relay') return;
        const sig = pc.signalingState;
        if (sig === 'stable') {
          p2pDiagnostics.log(
            'info',
            'ice',
            'SDP_NEGOTIATED',
            'Negociação SDP WebRTC concluída (stable).',
            'WebRTC SDP negotiation completed (stable).',
          );
        }
      });

      pc.addEventListener('icecandidate', (ev) => {
        if (this.conn !== connection || this.intentionallyClosed) return;
        if (this.activeTransport === 'local' || this.activeTransport === 'relay') return;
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

      pc.addEventListener('icecandidateerror', (ev) => {
        if (this.conn !== connection || this.intentionallyClosed) return;
        if (this.activeTransport === 'local' || this.activeTransport === 'relay') return;
        const iceEv = ev as RTCPeerConnectionIceErrorEvent;
        const key = `${iceEv.errorCode}-${iceEv.url ?? ''}`;
        if (seenIceErrors.has(key)) return;
        seenIceErrors.add(key);
        if (seenIceErrors.size <= 3) {
          p2pDiagnostics.log(
            'warn',
            'ice',
            `ICE_ERR_${iceEv.errorCode}`,
            `Servidor STUN/TURN respondeu erro ${iceEv.errorCode} (${iceEv.url || 'ice'}).`,
            `STUN/TURN server error ${iceEv.errorCode} (${iceEv.url || 'ice'}).`,
            iceEv.errorText || undefined,
          );
        }
      });

      pc.addEventListener('iceconnectionstatechange', () => {
        if (this.conn !== connection || this.intentionallyClosed) return;
        if (this.activeTransport === 'local' || this.activeTransport === 'relay') return;
        const st = pc.iceConnectionState;
        if (st === 'failed') {
          p2pDiagnostics.log(
            'warn',
            'ice',
            'ICE_FAILED',
            describeP2PFailure('ICE_FAILED', 'pt-BR'),
            describeP2PFailure('ICE_FAILED', 'en'),
            `candidates=${Array.from(seenCandidateTypes).join(',') || 'none'}`,
          );
          if (this.role === 'guest' && onIceFallback && !this.handshakeAcked) {
            onIceFallback('ICE_FAILED');
            return;
          }
          this.clearTimers();
          if (this.role === 'host') {
            if (this.activeTransport === 'webrtc') {
              this.activeTransport = 'none';
              this.callbacks?.onGuestDisconnected?.();
            }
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
      if (this.activeTransport === 'local' || this.activeTransport === 'relay') {
        try {
          connection.close();
        } catch {
          /* noop */
        }
        return;
      }
      this.activeTransport = 'webrtc';
      if (this.joinTimeout !== null) {
        window.clearTimeout(this.joinTimeout);
        this.joinTimeout = null;
      }
      if (this.relayFallbackTimeout !== null) {
        window.clearTimeout(this.relayFallbackTimeout);
        this.relayFallbackTimeout = null;
      }
      // Close standby relay once direct WebRTC DataChannel is open
      this.closeRelay();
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
      if (this.activeTransport !== 'webrtc') return;
      this.handleIncomingMessage(raw as P2PMessage);
    });

    connection.on('close', () => {
      const wasWebrtcActive = this.activeTransport === 'webrtc';
      if (this.conn === connection) {
        this.conn = null;
      }
      if (this.intentionallyClosed || !wasWebrtcActive) return;
      this.activeTransport = 'none';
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
        // Re-open standby Cloud WSS Relay so the next challenger can also use relay if needed
        this.openRelayChannel(this.roomCode, 'host');
        this.callbacks?.onGuestDisconnected?.();
      } else {
        this.callbacks?.onStatus('closed');
      }
    });

    connection.on('error', (err) => {
      if (this.conn !== connection || this.intentionallyClosed) return;
      if (this.activeTransport === 'local' || this.activeTransport === 'relay') return;
      const msg = err?.message || 'Connection error';
      p2pDiagnostics.log(
        'warn',
        'transport',
        'DATA_ERROR',
        `Erro no canal de dados WebRTC: ${msg}`,
        `WebRTC DataChannel error: ${msg}`,
      );
      if (this.role === 'guest' && onIceFallback && !this.handshakeAcked) {
        onIceFallback(`DATA_ERROR:${msg}`);
        return;
      }
      this.callbacks?.onStatus('error', msg);
    });
  }

  public send(msg: P2PMessage): boolean {
    if (this.activeTransport === 'webrtc' && this.conn && this.conn.open) {
      this.conn.send(msg);
      return true;
    }
    if (this.activeTransport === 'relay' && this.relay && this.role) {
      return this.publishOverRelay(msg);
    }
    if (this.activeTransport === 'local' && this.localChannel && this.role) {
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
      const transport =
        this.activeTransport === 'webrtc'
          ? 'webrtc'
          : this.activeTransport === 'relay'
            ? `relay(${this.relay?.activeBrokerName ?? 'wss'})`
            : 'broadcast_channel';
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
    this.hostMarkedWaiting = false;
    this.clearTimers();
    this.removeVisibilityListener();
    try {
      if (this.activeTransport === 'webrtc' && this.conn?.open) {
        this.conn.send({ type: 'leave_lobby' } satisfies P2PMessage);
      } else if (this.activeTransport === 'relay' && this.relay?.ready && this.role) {
        this.publishOverRelay({ type: 'leave_lobby' });
      } else if (this.activeTransport === 'local' && this.localChannel && this.role) {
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
    this.closeRelay();
    this.seenRelayMsgIds.clear();
    this.activeTransport = 'none';
    this.conn = null;
    this.peer = null;
    this.role = null;
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;
  }
}

export const p2pManager = new P2PRoomManager();
