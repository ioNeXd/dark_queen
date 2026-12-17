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
  | { type: 'match_init'; payload: P2PMatchInitPayload }
  | { type: 'action'; seq: number; action: GameAction }
  | { type: 'rematch_request'; payload: P2PMatchInitPayload };

const PEER_PREFIX = 'darkqueen-tarot-';
const PEER_OPTIONS = {
  debug: 0,
  secure: true,
  config: {
    iceCandidatePoolSize: 4,
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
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
  private callbacks: P2PCallbacks | null = null;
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
      this.handshakeAcked = true;
      this.clearTimers();
    }
    if (msg.type === 'action') {
      if (msg.seq <= this.lastReceivedSeq) return; // Idempotency guard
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
    this.lastReceivedSeq = -1;

    callbacks.onStatus('creating', this.roomCode);
    this.openLocalChannel(this.roomCode, 'host');

    const peerId = `${PEER_PREFIX}${this.roomCode}`;
    const peer = new Peer(peerId, PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', () => {
      if (!this.conn?.open && !this.localConnected) {
        callbacks.onStatus('waiting', this.roomCode);
      }
    });

    peer.on('connection', (connection) => {
      // If same-browser local bridge already connected this room, do not disrupt it
      if (this.localConnected) {
        try {
          connection.close();
        } catch {
          /* noop */
        }
        return;
      }
      if (this.conn && this.conn.open) {
        connection.close();
        return;
      }
      this.attachConnection(connection);
    });

    peer.on('error', (err) => {
      if (this.localConnected) return;
      const errType = (err as { type?: string })?.type;
      if (errType === 'unavailable-id' && !preferredCode && attempt < 3) {
        this.hostRoom(callbacks, undefined, attempt + 1);
        return;
      }
      callbacks.onStatus('error', errType || err?.message || 'Peer error');
    });

    peer.on('disconnected', () => {
      if (this.intentionallyClosed) return;
      if (this.conn?.open || this.localConnected) return;
      try {
        peer.reconnect();
      } catch {
        callbacks.onStatus('closed');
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
    this.callbacks = callbacks;
    this.role = 'guest';
    this.roomCode = normalizeRoomCode(roomCodeInput);
    this.lastReceivedSeq = -1;

    if (!this.roomCode || this.roomCode.length < 7) {
      callbacks.onStatus('error', 'INVALID_CODE');
      return;
    }

    callbacks.onStatus('connecting', this.roomCode);

    const postHello = () => {
      if (this.intentionallyClosed || this.handshakeAcked) return;
      if (this.conn?.open) {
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
    }, 100);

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
        callbacks.onStatus('error', 'CONNECTION_TIMEOUT');
      }
    }, 15000);

    const peer = new Peer(PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', () => {
      if (this.localConnected || this.handshakeAcked || this.intentionallyClosed) return;
      const targetId = `${PEER_PREFIX}${this.roomCode}`;
      const connection = peer.connect(targetId, { reliable: true, serialization: 'json' });
      this.attachConnection(connection, () => {
        // Real WebRTC succeeded before BroadcastChannel — stop BroadcastChannel to prevent dual-transport collision
        this.closeLocalChannel();
        postHello();
      });
    });

    peer.on('error', (err) => {
      if (this.localConnected || this.handshakeAcked) return;
      this.clearTimers();
      const errType = (err as { type?: string })?.type;
      callbacks.onStatus('error', errType || err?.message || 'Peer error');
    });
  }

  private attachConnection(connection: DataConnection, onOpenExtra?: () => void): void {
    this.conn = connection;

    connection.on('open', () => {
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
      this.callbacks?.onStatus('connected', this.roomCode);
      onOpenExtra?.();
    });

    connection.on('data', (raw) => {
      this.handleIncomingMessage(raw as P2PMessage);
    });

    connection.on('close', () => {
      if (this.conn === connection) {
        this.conn = null;
      }
      if (this.intentionallyClosed || this.localConnected) return;
      if (this.role === 'host' && this.peer && !this.peer.destroyed) {
        this.callbacks?.onGuestDisconnected?.();
      } else {
        this.callbacks?.onStatus('closed');
      }
    });

    connection.on('error', (err) => {
      if (this.localConnected) return;
      this.callbacks?.onStatus('error', err?.message || 'Connection error');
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
    return false;
  }

  public sendAction(seq: number, action: GameAction): boolean {
    return this.send({ type: 'action', seq, action });
  }

  public resetSeq(): void {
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
    this.lastReceivedSeq = -1;
  }
}

export const p2pManager = new P2PRoomManager();
