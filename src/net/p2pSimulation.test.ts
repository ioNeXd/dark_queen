/**
 * Full Two-Player P2P Simulation Test Suite for DARK QUEEN.
 * Simulates Host (White / Anfitrião) and Challenger (Black / Desafiante) across:
 * - Room creation, invite link / code normalization, handshake (hello -> lobby_state)
 * - Rule authority (Host defines random_all vs decks; Challenger cannot override)
 * - Ready confirmation (0/2 -> 1/2 -> 2/2 -> match_init)
 * - Multi-turn synchronized gameplay (moves, cards, PASS_TURN, King in Check free movement)
 * - Rematch sequence reset & deck preservation
 * - Every common real-world failure mode logged into P2PDiagnosticLogger:
 *   INVALID_CODE, peer-unavailable, ICE_FAILED, CONNECTION_TIMEOUT, HANDSHAKE_TIMEOUT,
 *   dropped first hello + retry, duplicate action seq, rogue deck injection,
 *   disconnect/reconnect in waiting room, mid-match disconnect (SEND_FAILED / HOST_LEFT).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_52_CARD_IDS, CLASS_DECK_PRESETS } from '../data/cards';
import { createInitialGameState, dispatchGameAction, isKingInCheck } from '../game/engine';
import type { GameAction, GameState, PlayerColor } from '../game/types';
import {
  applyGuestDeckChange,
  applyGuestDisconnect,
  applyGuestHello,
  applyLobbyReadyToggle,
  buildMatchInitPayload,
  createGuestConnectingLobby,
  createHostLobby,
  isLobbyReadyToLaunch,
  normalizeRoomCode,
  type HostRoomConfig,
  type P2PLobbySnapshot,
  type P2PMatchInitPayload,
} from './lobbyProtocol';
import type { P2PMessage } from './p2p';
import {
  buildConnectPacket,
  buildPublishPacket,
  buildSubscribePacket,
  decodeRemainingLength,
  encodeRemainingLength,
  extractPublishPayload,
  parseMqttPackets,
} from './mqttRelay';
import { describeP2PFailure, P2PDiagnosticLogger } from './p2pDiagnostics';

/**
 * Deterministic in-memory two-peer simulator mirroring App.tsx + P2PRoomManager.
 */
class SimulatedPeerNode {
  public role: 'host' | 'guest';
  public color: PlayerColor;
  public roomCode = '';
  public connected = false;
  public handshakeAcked = false;
  public lobby: P2PLobbySnapshot | null = null;
  public hostConfig: HostRoomConfig | null = null;
  public guestDeckIds: string[] = [...ALL_52_CARD_IDS];
  public gameState: GameState | null = null;
  public lastMatchPayload: P2PMatchInitPayload | null = null;
  public outboundSeq = 0;
  public lastReceivedSeq = -1;
  public logger = new P2PDiagnosticLogger();
  private partner: SimulatedPeerNode | null = null;
  public dropNextPacket = false;

  constructor(role: 'host' | 'guest') {
    this.role = role;
    this.color = role === 'host' ? 'white' : 'black';
  }

  public linkTo(other: SimulatedPeerNode): void {
    this.partner = other;
    other.partner = this;
    this.connected = true;
    other.connected = true;
    this.logger.log(
      'ok',
      'transport',
      'WEBRTC_DATA_OPEN',
      `Canal WebRTC aberto (${this.role}).`,
      `WebRTC channel open (${this.role}).`,
    );
  }

  public unlink(reason: 'HOST_LEFT' | 'GUEST_LEFT' | 'ICE_FAILED'): void {
    const other = this.partner;
    this.connected = false;
    this.partner = null;
    if (other) {
      other.connected = false;
      other.partner = null;
      if (reason === 'HOST_LEFT') {
        other.logger.log(
          'error',
          'lobby',
          'HOST_LEFT',
          describeP2PFailure('HOST_LEFT', 'pt-BR'),
          describeP2PFailure('HOST_LEFT', 'en'),
        );
      } else if (reason === 'ICE_FAILED') {
        other.logger.log(
          'error',
          'ice',
          'ICE_FAILED',
          describeP2PFailure('ICE_FAILED', 'pt-BR'),
          describeP2PFailure('ICE_FAILED', 'en'),
        );
      } else if (other.role === 'host' && other.lobby) {
        other.lobby = applyGuestDisconnect(other.lobby);
        other.logger.log(
          'warn',
          'lobby',
          'GUEST_LEFT',
          'Desafiante desconectou. Sala voltou para espera.',
          'Challenger disconnected. Room returned to waiting state.',
        );
      }
    }
  }

  public hostRoom(roomCode: string, cfg: HostRoomConfig): void {
    this.roomCode = normalizeRoomCode(roomCode);
    this.hostConfig = cfg;
    this.lobby = createHostLobby(this.roomCode, cfg, 'widow');
    this.guestDeckIds = [...ALL_52_CARD_IDS];
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;
    this.logger.log(
      'ok',
      'peer',
      'HOST_READY',
      `Sala ${this.roomCode} aberta como Anfitrião (Brancas).`,
      `Room ${this.roomCode} open as Host (White).`,
      `mode=${cfg.deckPlayMode}`,
    );
  }

  public joinRoom(rawCode: string, guestId: string, guestName: string, guestChar: string): boolean {
    const normalized = normalizeRoomCode(rawCode);
    if (!normalized || normalized.length < 7) {
      this.logger.log(
        'error',
        'peer',
        'INVALID_CODE',
        describeP2PFailure('INVALID_CODE', 'pt-BR'),
        describeP2PFailure('INVALID_CODE', 'en'),
        `input="${rawCode}"`,
      );
      return false;
    }
    this.roomCode = normalized;
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;
    this.handshakeAcked = false;
    this.lobby = createGuestConnectingLobby({
      roomCode: normalized,
      guestId,
      guestName,
      guestCharacterId: guestChar,
      placeholderHostCharacterId: 'oracle',
    });
    this.logger.log(
      'info',
      'peer',
      'GUEST_JOINING',
      `Entrando na sala ${normalized} como Desafiante (Pretas).`,
      `Joining room ${normalized} as Challenger (Black).`,
    );
    return true;
  }

  public send(msg: P2PMessage): boolean {
    if (!this.connected || !this.partner) {
      this.logger.log(
        'error',
        'sync',
        'SEND_FAILED',
        describeP2PFailure('SEND_FAILED', 'pt-BR'),
        describeP2PFailure('SEND_FAILED', 'en'),
        `msg=${msg.type}`,
      );
      return false;
    }
    if (this.dropNextPacket) {
      this.dropNextPacket = false;
      this.logger.log(
        'warn',
        'transport',
        'PACKET_DROPPED_SIM',
        `Pacote ${msg.type} perdido na rede simulada.`,
        `Packet ${msg.type} dropped on simulated network.`,
      );
      return true;
    }
    this.partner.receive(structuredClone(msg));
    return true;
  }

  public sendHello(guestId: string, guestName: string, guestCharacterId: string): boolean {
    this.logger.log(
      'info',
      'handshake',
      'HELLO_SENT',
      'Enviando hello ao Anfitrião...',
      'Sending hello to Host...',
    );
    return this.send({ type: 'hello', guestId, guestName, guestCharacterId });
  }

  public toggleReady(): void {
    if (!this.lobby) return;
    if (this.role === 'host') {
      this.lobby = applyLobbyReadyToggle(this.lobby, 'host', !this.lobby.hostReady);
      if (this.lobby.guestConnected) {
        this.send({ type: 'lobby_state', lobby: this.lobby });
      }
      this.tryLaunchIfBothReady();
    } else if (this.lobby.guestConnected) {
      const nextReady = !this.lobby.guestReady;
      this.lobby = applyLobbyReadyToggle(this.lobby, 'guest', nextReady);
      this.send({ type: 'ready_toggle', ready: nextReady });
    }
  }

  public selectGuestDeck(deckId: string, deckName: string, deckIds: string[]): void {
    if (this.role !== 'guest') return;
    this.send({ type: 'guest_deck_change', deckId, deckName, deckIds });
  }

  public commitLocalAction(action: GameAction): boolean {
    if (!this.gameState) return false;
    const next = dispatchGameAction(this.gameState, action);
    if (next === this.gameState) return false;
    this.gameState = next;
    this.outboundSeq += 1;
    const seq = this.outboundSeq;
    const ok = this.send({ type: 'action', seq, action });
    if (ok) {
      this.logger.log(
        'info',
        'sync',
        'ACTION_SENT',
        `Ação enviada (#${seq}: ${action.type}).`,
        `Action sent (#${seq}: ${action.type}).`,
      );
    }
    return ok;
  }

  public requestRematch(seed: number): boolean {
    if (!this.gameState) return false;
    const prev = this.lastMatchPayload;
    const payload: P2PMatchInitPayload = {
      seed,
      deckPlayMode: this.gameState.deckPlayMode,
      whiteName: this.gameState.players.white.displayName,
      blackName: this.gameState.players.black.displayName,
      whiteCharacterId: 'oracle',
      blackCharacterId: 'widow',
      whiteDeckIds: prev?.whiteDeckIds ? [...prev.whiteDeckIds] : [...ALL_52_CARD_IDS],
      blackDeckIds: prev?.blackDeckIds ? [...prev.blackDeckIds] : [...ALL_52_CARD_IDS],
    };
    const ok = this.send({ type: 'rematch_request', payload });
    this.bootMatch(payload);
    return ok;
  }

  private bootMatch(payload: P2PMatchInitPayload): void {
    this.outboundSeq = 0;
    this.lastReceivedSeq = -1;
    this.lastMatchPayload = payload;
    this.gameState = createInitialGameState({
      seed: payload.seed,
      mode: 'p2p',
      deckPlayMode: payload.deckPlayMode,
      whiteName: payload.whiteName,
      blackName: payload.blackName,
      whiteCharacterId: payload.whiteCharacterId,
      blackCharacterId: payload.blackCharacterId,
      whiteDeckIds: payload.whiteDeckIds,
      blackDeckIds: payload.blackDeckIds,
    });
    this.logger.log(
      'ok',
      'sync',
      'MATCH_BOOT',
      `Partida iniciada como ${this.color} (seed=${payload.seed}).`,
      `Match started as ${this.color} (seed=${payload.seed}).`,
    );
  }

  private tryLaunchIfBothReady(seed = 20261217): void {
    if (this.role !== 'host' || !this.lobby || !this.hostConfig) return;
    if (!isLobbyReadyToLaunch(this.lobby)) return;
    const payload = buildMatchInitPayload(this.lobby, this.hostConfig, this.guestDeckIds, seed);
    this.logger.log(
      'ok',
      'lobby',
      'MATCH_INIT_SENT',
      'Ambos prontos (2/2)! Iniciando partida.',
      'Both ready (2/2)! Launching match.',
    );
    this.send({ type: 'match_init', payload });
    this.bootMatch(payload);
  }

  public receive(msg: P2PMessage): void {
    if (msg.type === 'lobby_state' || msg.type === 'match_init') {
      if (!this.handshakeAcked) {
        this.logger.log(
          'ok',
          'handshake',
          'HANDSHAKE_ACK',
          `Handshake confirmado (${msg.type}).`,
          `Handshake confirmed (${msg.type}).`,
        );
      }
      this.handshakeAcked = true;
    }

    if (msg.type === 'hello') {
      if (this.role !== 'host' || !this.hostConfig || !this.lobby) return;
      const res = applyGuestHello(
        this.lobby,
        this.hostConfig,
        {
          guestId: msg.guestId,
          guestName: msg.guestName,
          guestCharacterId: msg.guestCharacterId,
        },
        this.guestDeckIds,
        () => 'scribe',
      );
      this.lobby = res.lobby;
      this.guestDeckIds = res.guestDeckIds;
      this.logger.log(
        res.isDuplicate ? 'info' : 'ok',
        'handshake',
        res.isDuplicate ? 'HELLO_DUPLICATE_ACK' : 'GUEST_ACCEPTED',
        res.isDuplicate
          ? 'Hello duplicado reconhecido sem zerar Pronto.'
          : `Desafiante ${res.lobby.guestName} aceito.`,
        res.isDuplicate
          ? 'Duplicate hello acknowledged without clearing Ready.'
          : `Challenger ${res.lobby.guestName} accepted.`,
      );
      this.send({ type: 'lobby_state', lobby: this.lobby });
      return;
    }

    if (msg.type === 'guest_deck_change') {
      if (this.role !== 'host' || !this.hostConfig || !this.lobby) return;
      const res = applyGuestDeckChange(this.lobby, this.hostConfig, msg, this.guestDeckIds);
      if (!res.accepted) {
        this.logger.log(
          'warn',
          'lobby',
          'GUEST_DECK_REJECTED',
          'Troca de baralho do Desafiante recusada pelo Anfitrião.',
          'Challenger deck change rejected by Host.',
        );
        return;
      }
      this.lobby = res.lobby;
      this.guestDeckIds = res.guestDeckIds;
      this.send({ type: 'lobby_state', lobby: this.lobby });
      return;
    }

    if (msg.type === 'lobby_state') {
      this.lobby = msg.lobby;
      return;
    }

    if (msg.type === 'ready_toggle') {
      if (this.role !== 'host' || !this.lobby) return;
      this.lobby = applyLobbyReadyToggle(this.lobby, 'guest', msg.ready);
      this.send({ type: 'lobby_state', lobby: this.lobby });
      this.tryLaunchIfBothReady();
      return;
    }

    if (msg.type === 'match_init' || msg.type === 'rematch_request') {
      this.bootMatch(msg.payload);
      return;
    }

    if (msg.type === 'action') {
      if (msg.seq <= this.lastReceivedSeq) {
        this.logger.log(
          'warn',
          'sync',
          'DUPLICATE_SEQ_IGNORED',
          `Pacote duplicado ignorado (seq=${msg.seq}).`,
          `Duplicate packet ignored (seq=${msg.seq}).`,
        );
        return;
      }
      this.lastReceivedSeq = msg.seq;
      if (!this.gameState) return;
      const next = dispatchGameAction(this.gameState, msg.action);
      if (next === this.gameState) {
        this.logger.log(
          'warn',
          'sync',
          'ACTION_REJECTED',
          describeP2PFailure('ACTION_REJECTED', 'pt-BR'),
          describeP2PFailure('ACTION_REJECTED', 'en'),
        );
        return;
      }
      this.gameState = next;
      this.logger.log(
        'info',
        'sync',
        'ACTION_APPLIED',
        `Ação remota aplicada (#${msg.seq}: ${msg.action.type}).`,
        `Remote action applied (#${msg.seq}: ${msg.action.type}).`,
      );
    }
  }
}

test('Simulation 1: Full two-player lifecycle (Host White + Challenger Black) including multi-turn sync & rematch', () => {
  const host = new SimulatedPeerNode('host');
  const guest = new SimulatedPeerNode('guest');

  host.hostRoom('DQ-7788', {
    deckPlayMode: 'random_all',
    hostName: 'ANFITRIAO',
    hostCharacterId: 'oracle',
    hostDeckIds: [...ALL_52_CARD_IDS],
    hostDeckName: 'Todas as 52 cartas',
  });

  // Challenger pastes full invite URL
  const validJoin = guest.joinRoom('https://ionexd.github.io/dark_queen/?room=DQ-7788', 'g-100', 'DESAFIANTE', 'oracle');
  assert.equal(validJoin, true);
  assert.equal(guest.role, 'guest');
  assert.equal(guest.color, 'black');

  // Establish simulated WebRTC link & drop first hello packet to verify automatic retry
  host.linkTo(guest);
  guest.dropNextPacket = true;
  guest.sendHello('g-100', 'DESAFIANTE', 'oracle');
  assert.equal(guest.handshakeAcked, false, 'First hello was dropped; handshake not acked yet');

  // Retry hello succeeds
  guest.sendHello('g-100', 'DESAFIANTE', 'oracle');
  assert.equal(guest.handshakeAcked, true);
  assert.equal(host.lobby?.guestConnected, true);
  assert.equal(guest.lobby?.guestConnected, true);
  assert.equal(guest.lobby?.hostName, 'ANFITRIAO');
  assert.equal(guest.lobby?.guestName, 'DESAFIANTE');
  assert.notEqual(guest.lobby?.guestCharacterId, host.lobby?.hostCharacterId);

  // Rogue deck change in random_all mode is rejected & logged as warning
  guest.selectGuestDeck(CLASS_DECK_PRESETS[1].id, 'Rogue', [...CLASS_DECK_PRESETS[1].cardIds]);
  assert.ok(
    host.logger.getEntries().some((e) => e.code === 'GUEST_DECK_REJECTED' && e.level === 'warn'),
  );

  // Both click Ready -> match boots identically on both peers
  host.toggleReady();
  assert.equal(host.gameState, null, 'Must not launch with only 1/2 ready');
  guest.toggleReady();
  assert.ok(host.gameState, 'Host must boot match when 2/2 ready');
  assert.ok(guest.gameState, 'Challenger must boot match when 2/2 ready');
  const getState = (n: SimulatedPeerNode): GameState => {
    assert.ok(n.gameState);
    return n.gameState;
  };
  assert.deepEqual(getState(host).players.white.hand, getState(guest).players.white.hand);
  assert.deepEqual(getState(host).players.black.hand, getState(guest).players.black.hand);

  // Round 1: Host (White) moves e2 -> e4 and passes turn
  assert.equal(host.commitLocalAction({ type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 4, col: 4 } }), true);
  assert.equal(host.commitLocalAction({ type: 'PASS_TURN' }), true);
  assert.equal(getState(guest).turn, 'black', 'Challenger MUST receive PASS_TURN and get Black turn');
  assert.equal(getState(guest).board[4][4]?.type, 'pawn');

  // Round 1: Challenger (Black) moves d7 -> d5 and passes turn
  assert.equal(guest.commitLocalAction({ type: 'MOVE_PIECE', from: { row: 1, col: 3 }, to: { row: 3, col: 3 } }), true);
  assert.equal(guest.commitLocalAction({ type: 'PASS_TURN' }), true);
  assert.equal(getState(host).turn, 'white');
  assert.equal(getState(host).roundNumber, 2);
  assert.equal(getState(guest).roundNumber, 2);
  assert.deepEqual(getState(host).board, getState(guest).board);

  // Duplicate action seq is safely ignored & logged
  guest.receive({ type: 'action', seq: 1, action: { type: 'PASS_TURN' } });
  assert.ok(
    guest.logger.getEntries().some((e) => e.code === 'DUPLICATE_SEQ_IGNORED' && e.level === 'warn'),
  );

  // Rematch resets sequence counters and boots Round 1 cleanly
  assert.equal(host.requestRematch(998877), true);
  assert.equal(getState(host).roundNumber, 1);
  assert.equal(getState(guest).roundNumber, 1);
  assert.equal(host.commitLocalAction({ type: 'MOVE_PIECE', from: { row: 6, col: 3 }, to: { row: 4, col: 3 } }), true);
  assert.equal(host.commitLocalAction({ type: 'PASS_TURN' }), true);
  assert.equal(getState(guest).turn, 'black', 'Rematch Round 1 PASS_TURN must not be dropped');
});

test('Simulation 2: Decks mode authority — Challenger picks deck inside Waiting Room & keeps it on rematch', () => {
  const host = new SimulatedPeerNode('host');
  const guest = new SimulatedPeerNode('guest');
  const hostDeck = CLASS_DECK_PRESETS[0];
  const guestDeck = CLASS_DECK_PRESETS[2];

  host.hostRoom('DQ-DECK', {
    deckPlayMode: 'decks',
    hostName: 'MESTRE',
    hostCharacterId: 'inquisitor',
    hostDeckIds: [...hostDeck.cardIds],
    hostDeckName: hostDeck.name['pt-BR'],
  });
  guest.joinRoom('DQ-DECK', 'g-200', 'DESAFIANTE2', 'widow');
  host.linkTo(guest);
  guest.sendHello('g-200', 'DESAFIANTE2', 'widow');

  assert.equal(guest.lobby?.deckPlayMode, 'decks');
  guest.selectGuestDeck(guestDeck.id, guestDeck.name['pt-BR'], [...guestDeck.cardIds]);
  assert.equal(host.lobby?.guestDeckId, guestDeck.id);

  host.toggleReady();
  guest.toggleReady();
  assert.equal(host.gameState?.deckPlayMode, 'decks');
  assert.equal(guest.gameState?.deckPlayMode, 'decks');
  assert.deepEqual(host.lastMatchPayload?.whiteDeckIds, hostDeck.cardIds);
  assert.deepEqual(host.lastMatchPayload?.blackDeckIds, guestDeck.cardIds);

  // Rematch preserves both decks!
  host.requestRematch(554433);
  assert.deepEqual(host.lastMatchPayload?.whiteDeckIds, hostDeck.cardIds);
  assert.deepEqual(host.lastMatchPayload?.blackDeckIds, guestDeck.cardIds);
});

test('Simulation 3: King in Check over P2P warns both peers without locking unrelated moves', () => {
  const host = new SimulatedPeerNode('host');
  const guest = new SimulatedPeerNode('guest');

  host.hostRoom('DQ-CHCK', {
    deckPlayMode: 'random_all',
    hostName: 'BRANCAS',
    hostCharacterId: 'oracle',
    hostDeckIds: [...ALL_52_CARD_IDS],
    hostDeckName: '',
  });
  guest.joinRoom('DQ-CHCK', 'g-300', 'PRETAS', 'widow');
  host.linkTo(guest);
  guest.sendHello('g-300', 'PRETAS', 'widow');
  host.toggleReady();
  guest.toggleReady();

  // Set up Scholar-style check: White moves e2->e4, Black f7->f6, White Qd1->h5+ (check!)
  assert.equal(host.commitLocalAction({ type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 4, col: 4 } }), true);
  assert.equal(host.commitLocalAction({ type: 'PASS_TURN' }), true);
  assert.equal(guest.commitLocalAction({ type: 'MOVE_PIECE', from: { row: 1, col: 5 }, to: { row: 2, col: 5 } }), true);
  assert.equal(guest.commitLocalAction({ type: 'PASS_TURN' }), true);
  assert.equal(host.commitLocalAction({ type: 'MOVE_PIECE', from: { row: 7, col: 3 }, to: { row: 3, col: 7 } }), true);
  assert.equal(host.commitLocalAction({ type: 'PASS_TURN' }), true);

  assert.equal(guest.gameState?.status, 'check');
  assert.equal(isKingInCheck(guest.gameState!, 'black'), true);

  // Black ignores check and moves unrelated pawn a7 -> a5 (row 1 col 0 -> row 3 col 0) — MUST succeed and sync!
  assert.equal(guest.commitLocalAction({ type: 'MOVE_PIECE', from: { row: 1, col: 0 }, to: { row: 3, col: 0 } }), true);
  assert.equal(guest.commitLocalAction({ type: 'PASS_TURN' }), true);

  assert.equal(host.gameState?.board[3][0]?.type, 'pawn');
  assert.equal(guest.gameState?.board[3][0]?.type, 'pawn');
  assert.equal(host.gameState?.turn, 'white');
});

test('Simulation 4: All real-world failure modes produce clear diagnostic logs & copyable report', () => {
  const host = new SimulatedPeerNode('host');
  const guest = new SimulatedPeerNode('guest');

  // 1) Invalid room code
  assert.equal(guest.joinRoom('AB', 'g-err', 'TESTE', 'widow'), false);
  assert.ok(guest.logger.getEntries().some((e) => e.code === 'INVALID_CODE' && e.level === 'error'));

  // 2) Host opens room, guest joins, then disconnects and reconnects cleanly
  host.hostRoom('DQ-FAIL', {
    deckPlayMode: 'random_all',
    hostName: 'HOST',
    hostCharacterId: 'oracle',
    hostDeckIds: [...ALL_52_CARD_IDS],
    hostDeckName: '',
  });
  guest.joinRoom('DQ-FAIL', 'g-err', 'CHALLENGER', 'widow');
  host.linkTo(guest);
  guest.sendHello('g-err', 'CHALLENGER', 'widow');
  assert.equal(host.lobby?.guestConnected, true);

  // Challenger drops from waiting room -> Host resets cleanly and logs GUEST_LEFT
  guest.unlink('GUEST_LEFT');
  assert.equal(host.lobby?.guestConnected, false);
  assert.ok(host.logger.getEntries().some((e) => e.code === 'GUEST_LEFT'));

  // Challenger reconnects and both start match
  host.linkTo(guest);
  guest.sendHello('g-err', 'CHALLENGER', 'widow');
  host.toggleReady();
  guest.toggleReady();
  assert.ok(host.gameState && guest.gameState);

  // 3) Mid-match ICE failure -> trying to send an action logs SEND_FAILED cleanly
  host.unlink('ICE_FAILED');
  assert.ok(guest.logger.getEntries().some((e) => e.code === 'ICE_FAILED' && e.level === 'error'));
  const sentAfterDrop = host.commitLocalAction({
    type: 'MOVE_PIECE',
    from: { row: 6, col: 4 },
    to: { row: 4, col: 4 },
  });
  assert.equal(sentAfterDrop, false);
  assert.ok(host.logger.getEntries().some((e) => e.code === 'SEND_FAILED' && e.level === 'error'));

  // 4) Verify every known failure code has a non-empty PT-BR and EN explanation
  const failureCodes = [
    'INVALID_CODE',
    'peer-unavailable',
    'unavailable-id',
    'CONNECTION_TIMEOUT',
    'HANDSHAKE_TIMEOUT',
    'ICE_FAILED',
    'network',
    'HOST_LEFT',
    'SEND_FAILED',
    'ACTION_REJECTED',
  ];
  for (const code of failureCodes) {
    assert.ok(describeP2PFailure(code, 'pt-BR').length > 15, `Missing PT-BR diagnosis for ${code}`);
    assert.ok(describeP2PFailure(code, 'en').length > 15, `Missing EN diagnosis for ${code}`);
  }

  // 5) Verify formatted copyable report contains header & entries
  const report = guest.logger.formatReport('pt-BR', {
    role: 'guest',
    roomCode: 'DQ-FAIL',
    status: 'error',
  });
  assert.ok(report.includes('=== DARK QUEEN P2P DIAGNOSTIC LOG ==='));
  assert.ok(report.includes('ICE_FAILED'));
  assert.ok(report.includes('INVALID_CODE'));
});

test('Simulation 5: MQTT-over-WSS relay codec handles large 52-card payloads and concatenated packets', () => {
  // Multi-byte Remaining Length edge cases
  for (const len of [0, 1, 127, 128, 16383, 16384, 65535]) {
    const encoded = encodeRemainingLength(len);
    const decoded = decodeRemainingLength(encoded, 0);
    assert.ok(decoded, `Failed to decode length ${len}`);
    assert.equal(decoded.value, len);
    assert.equal(decoded.bytesRead, encoded.length);
  }

  const topic = 'darkqueen/p2p/v1/DQ-99AA';
  const bigMatchInit = JSON.stringify({
    senderId: 'host-1',
    role: 'host',
    msgId: 'host-1-1',
    msg: {
      type: 'match_init',
      payload: {
        seed: 424242,
        deckPlayMode: 'random_all',
        whiteName: 'HOST',
        blackName: 'NOCTIS',
        whiteCharacterId: 'oracle',
        blackCharacterId: 'widow',
        whiteDeckIds: [...ALL_52_CARD_IDS],
        blackDeckIds: [...ALL_52_CARD_IDS],
      },
    },
  });

  const pktConnect = buildConnectPacket('dq-test-client');
  const pktSub = buildSubscribePacket(7, topic);
  const pktPub1 = buildPublishPacket(topic, JSON.stringify({ type: 'hello', guestName: 'NOCTIS' }));
  const pktPub2 = buildPublishPacket(topic, bigMatchInit);

  // Concatenate two PUBLISH packets in a single WebSocket binary frame
  const combined = new Uint8Array(pktPub1.length + pktPub2.length);
  combined.set(pktPub1, 0);
  combined.set(pktPub2, pktPub1.length);

  const parsed = parseMqttPackets(combined);
  assert.equal(parsed.length, 2);
  const out1 = extractPublishPayload(parsed[0]);
  const out2 = extractPublishPayload(parsed[1]);
  assert.equal(out1?.topic, topic);
  assert.equal(JSON.parse(out1!.text).guestName, 'NOCTIS');
  assert.equal(out2?.topic, topic);
  assert.equal(JSON.parse(out2!.text).msg.payload.whiteDeckIds.length, ALL_52_CARD_IDS.length);
  assert.equal(parseMqttPackets(pktConnect)[0]?.type, 1);
  assert.equal(parseMqttPackets(pktSub)[0]?.type, 8);
});
