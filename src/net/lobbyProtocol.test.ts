import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CARD_IDS, CLASS_DECK_PRESETS } from '../data/cards';
import { createInitialGameState, dispatchGameAction } from '../game/engine';
import {
  applyGuestDeckChange,
  applyGuestDisconnect,
  applyGuestHello,
  applyHostDeckChange,
  applyLobbyReadyToggle,
  applyRematchAccept,
  applyRematchDecline,
  buildMatchInitPayload,
  createGuestConnectingLobby,
  createHostLobby,
  createInitialRematchState,
  isLobbyReadyToLaunch,
  isRematchAgreed,
  normalizeRoomCode,
  type HostRoomConfig,
} from './lobbyProtocol';

test('normalizeRoomCode parses bare codes, DQ codes, spaces, lowercase, and full invite URLs', () => {
  assert.equal(normalizeRoomCode('DQ-K7M2'), 'DQ-K7M2');
  assert.equal(normalizeRoomCode('dq-k7m2'), 'DQ-K7M2');
  assert.equal(normalizeRoomCode('k7m2'), 'DQ-K7M2');
  assert.equal(normalizeRoomCode('  DQ - k7 m2  '), 'DQ-K7M2');
  assert.equal(normalizeRoomCode('dqk7m2'), 'DQ-K7M2');
  assert.equal(
    normalizeRoomCode('https://darkqueen.github.io/game/?room=DQ-X9P4&foo=1'),
    'DQ-X9P4',
  );
  assert.equal(normalizeRoomCode('DQ-AB'), '');
  assert.equal(normalizeRoomCode('   '), '');
});

test('Host random_all room: Guest joins with code only and CANNOT inject deck rules', () => {
  const hostCfg: HostRoomConfig = {
    deckPlayMode: 'random_all',
    hostName: 'NOCTIS',
    hostCharacterId: 'oracle',
    hostDeckIds: [...ALL_CARD_IDS],
    hostDeckName: 'Todas as 54 cartas',
  };

  let lobby = createHostLobby('DQ-7777', hostCfg, 'widow');
  assert.equal(lobby.guestConnected, false);
  assert.equal(lobby.deckPlayMode, 'random_all');

  // Guest connects with ONLY name + char + guestId (no rules, no deck!)
  const helloRes = applyGuestHello(
    lobby,
    hostCfg,
    { guestId: 'guest-1', guestName: 'SELENE', guestCharacterId: 'oracle' },
    [],
    () => 'scribe',
  );
  lobby = helloRes.lobby;
  let guestDeckIds = helloRes.guestDeckIds;

  assert.equal(helloRes.isDuplicate, false);
  assert.equal(lobby.guestConnected, true);
  assert.equal(lobby.deckPlayMode, 'random_all');
  assert.equal(lobby.guestName, 'SELENE');
  assert.equal(lobby.guestCharacterId, 'scribe', 'Colliding portrait resolves to distinct character');
  assert.equal(guestDeckIds.length, 54);

  // Even if a stale/rogue guest_deck_change arrives, Host strictly rejects it in random_all mode
  const rogueChange = applyGuestDeckChange(
    lobby,
    hostCfg,
    {
      deckId: CLASS_DECK_PRESETS[1].id,
      deckName: CLASS_DECK_PRESETS[1].name['pt-BR'],
      deckIds: [...CLASS_DECK_PRESETS[1].cardIds],
    },
    guestDeckIds,
  );
  assert.equal(rogueChange.accepted, false);

  // Ready flow: 0/2 -> 1/2 -> 2/2
  lobby = applyLobbyReadyToggle(lobby, 'host', true);
  assert.equal(isLobbyReadyToLaunch(lobby), false);
  lobby = applyLobbyReadyToggle(lobby, 'guest', true);
  assert.equal(isLobbyReadyToLaunch(lobby), true);

  // Duplicate hello retry from the same guest must NOT clear guestReady!
  const dupHello = applyGuestHello(
    lobby,
    hostCfg,
    { guestId: 'guest-1', guestName: 'SELENE', guestCharacterId: 'oracle' },
    guestDeckIds,
    () => 'widow',
  );
  assert.equal(dupHello.isDuplicate, true);
  assert.equal(dupHello.lobby.guestReady, true);

  // Build match init payload and verify deterministic identical game state on BOTH peers
  const payload = buildMatchInitPayload(lobby, hostCfg, guestDeckIds, 123456);
  assert.equal(payload.deckPlayMode, 'random_all');
  assert.equal(payload.whiteDeckIds.length, 54);
  assert.equal(payload.blackDeckIds.length, 54);

  const hostState = createInitialGameState({
    mode: 'p2p',
    deckPlayMode: payload.deckPlayMode,
    seed: payload.seed,
    whiteName: payload.whiteName,
    blackName: payload.blackName,
    whiteDeckIds: payload.whiteDeckIds,
    blackDeckIds: payload.blackDeckIds,
    whiteCharacterId: payload.whiteCharacterId,
    blackCharacterId: payload.blackCharacterId,
  });
  const guestState = createInitialGameState({
    mode: 'p2p',
    deckPlayMode: payload.deckPlayMode,
    seed: payload.seed,
    whiteName: payload.whiteName,
    blackName: payload.blackName,
    whiteDeckIds: payload.whiteDeckIds,
    blackDeckIds: payload.blackDeckIds,
    whiteCharacterId: payload.whiteCharacterId,
    blackCharacterId: payload.blackCharacterId,
  });

  // Exact match synchronization check: 45 HP, identical hands, identical decks
  assert.equal(hostState.players.white.hp, 45);
  assert.equal(guestState.players.black.hp, 45);
  assert.deepEqual(hostState.players.white.hand, guestState.players.white.hand);
  assert.deepEqual(hostState.players.black.hand, guestState.players.black.hand);

  // Sync a real move action (White e2 -> e4: row 6 col 4 -> row 4 col 4) across both peers
  const moveAction = {
    type: 'MOVE_PIECE' as const,
    from: { row: 6, col: 4 },
    to: { row: 4, col: 4 },
  };
  const hostAfter = dispatchGameAction(hostState, moveAction);
  const guestAfter = dispatchGameAction(guestState, moveAction);
  assert.equal(hostAfter.board[4][4]?.type, 'pawn');
  assert.equal(guestAfter.board[4][4]?.type, 'pawn');
  assert.equal(hostAfter.turnPhase, 'post_move');
  assert.equal(guestAfter.turnPhase, 'post_move');
});

test('Host decks room: Guest joins without choosing beforehand, gets safe default deck, and can switch deck inside Waiting Room', () => {
  const hostDeck = CLASS_DECK_PRESETS[0];
  const guestNewDeck = CLASS_DECK_PRESETS[2];
  const hostCfg: HostRoomConfig = {
    deckPlayMode: 'decks',
    hostName: 'ARCANA',
    hostCharacterId: 'inquisitor',
    hostDeckIds: [...hostDeck.cardIds],
    hostDeckName: hostDeck.name['pt-BR'],
  };

  let lobby = createHostLobby('DQ-9999', hostCfg, 'widow');
  const joined = applyGuestHello(
    lobby,
    hostCfg,
    { guestId: 'guest-2', guestName: 'VESPERA', guestCharacterId: 'widow' },
    [],
    () => 'scribe',
  );
  lobby = joined.lobby;
  let guestDeckIds = joined.guestDeckIds;

  assert.equal(lobby.deckPlayMode, 'decks');
  assert.ok(guestDeckIds.length >= 30, 'Guest receives valid default deck automatically');
  assert.equal(lobby.guestDeckId, CLASS_DECK_PRESETS[0].id);

  // Guest marks Ready, then swaps deck in Waiting Room -> Ready safely resets to false
  lobby = applyLobbyReadyToggle(lobby, 'guest', true);
  assert.equal(lobby.guestReady, true);

  const swapped = applyGuestDeckChange(
    lobby,
    hostCfg,
    {
      deckId: guestNewDeck.id,
      deckName: guestNewDeck.name['pt-BR'],
      deckIds: [...guestNewDeck.cardIds],
    },
    guestDeckIds,
  );
  assert.equal(swapped.accepted, true);
  lobby = swapped.lobby;
  guestDeckIds = swapped.guestDeckIds;
  assert.equal(lobby.guestDeckId, guestNewDeck.id);
  assert.equal(lobby.guestReady, false);

  // Both click Ready -> launches with Host deck for White and Guest's chosen deck for Black
  lobby = applyLobbyReadyToggle(lobby, 'host', true);
  lobby = applyLobbyReadyToggle(lobby, 'guest', true);
  assert.equal(isLobbyReadyToLaunch(lobby), true);

  const payload = buildMatchInitPayload(lobby, hostCfg, guestDeckIds, 987654);
  assert.equal(payload.deckPlayMode, 'decks');
  assert.deepEqual(payload.whiteDeckIds, hostDeck.cardIds);
  assert.deepEqual(payload.blackDeckIds, guestNewDeck.cardIds);
});

test('Guest disconnecting returns Host lobby cleanly to waiting state for next challenger', () => {
  const hostCfg: HostRoomConfig = {
    deckPlayMode: 'random_all',
    hostName: 'NOCTIS',
    hostCharacterId: 'oracle',
    hostDeckIds: [...ALL_CARD_IDS],
    hostDeckName: '',
  };

  let lobby = createHostLobby('DQ-4242', hostCfg, 'widow');
  const guestPlaceholder = createGuestConnectingLobby({
    roomCode: 'DQ-4242',
    guestId: 'g-1',
    guestName: 'ORION',
    guestCharacterId: 'scribe',
    placeholderHostCharacterId: 'oracle',
  });
  assert.equal(guestPlaceholder.guestConnected, false);

  lobby = applyGuestHello(
    lobby,
    hostCfg,
    { guestId: 'g-1', guestName: 'ORION', guestCharacterId: 'scribe' },
    [],
    () => 'widow',
  ).lobby;
  lobby = applyLobbyReadyToggle(lobby, 'host', true);
  lobby = applyLobbyReadyToggle(lobby, 'guest', true);

  lobby = applyGuestDisconnect(lobby);
  assert.equal(lobby.guestConnected, false);
  assert.equal(lobby.guestId, '');
  assert.equal(lobby.guestReady, false);
  assert.equal(lobby.hostReady, true, 'Host keeps their own ready preference');
  assert.equal(isLobbyReadyToLaunch(lobby), false);
});

test('Multi-turn P2P sync: MOVE_PIECE + PASS_TURN stays identical on Host (White) and Challenger (Black)', () => {
  const seed = 777123;
  let hostState = createInitialGameState({
    mode: 'p2p',
    deckPlayMode: 'random_all',
    seed,
    whiteName: 'HOST',
    blackName: 'CHALLENGER',
    whiteCharacterId: 'oracle',
    blackCharacterId: 'widow',
    whiteDeckIds: [...ALL_CARD_IDS],
    blackDeckIds: [...ALL_CARD_IDS],
  });
  let guestState = createInitialGameState({
    mode: 'p2p',
    deckPlayMode: 'random_all',
    seed,
    whiteName: 'HOST',
    blackName: 'CHALLENGER',
    whiteCharacterId: 'oracle',
    blackCharacterId: 'widow',
    whiteDeckIds: [...ALL_CARD_IDS],
    blackDeckIds: [...ALL_CARD_IDS],
  });

  const actions = [
    { type: 'MOVE_PIECE' as const, from: { row: 6, col: 4 }, to: { row: 4, col: 4 } },
    { type: 'PASS_TURN' as const },
    { type: 'MOVE_PIECE' as const, from: { row: 1, col: 4 }, to: { row: 3, col: 4 } },
    { type: 'PASS_TURN' as const },
  ];

  // Simulate monotonic network sequence guard (1, 2, 3, 4)
  let hostLastRecv = -1;
  let guestLastRecv = -1;
  let hostOutbound = 0;
  let guestOutbound = 0;

  for (let i = 0; i < actions.length; i++) {
    const act = actions[i];
    const isHostTurn = hostState.turn === 'white';
    if (isHostTurn) {
      hostState = dispatchGameAction(hostState, act);
      const seq = ++hostOutbound;
      assert.ok(seq > guestLastRecv, 'Guest must never drop Host PASS_TURN or MOVE_PIECE');
      guestLastRecv = seq;
      guestState = dispatchGameAction(guestState, act);
    } else {
      guestState = dispatchGameAction(guestState, act);
      const seq = ++guestOutbound;
      assert.ok(seq > hostLastRecv, 'Host must never drop Challenger PASS_TURN or MOVE_PIECE');
      hostLastRecv = seq;
      hostState = dispatchGameAction(hostState, act);
    }
  }

  assert.equal(hostState.turn, 'white');
  assert.equal(guestState.turn, 'white');
  assert.equal(hostState.roundNumber, 2);
  assert.equal(guestState.roundNumber, 2);
  assert.deepEqual(hostState.board, guestState.board);
  assert.deepEqual(hostState.players.white.hand, guestState.players.white.hand);
  assert.deepEqual(hostState.players.black.hand, guestState.players.black.hand);
});

test('Host custom deck switch + invalid deck rejection + Mutual Rematch (2/2) state machine', () => {
  const preset0 = CLASS_DECK_PRESETS[0];
  const preset1 = CLASS_DECK_PRESETS[1];
  const hostCfg: HostRoomConfig = {
    deckPlayMode: 'decks',
    hostName: 'ANFITRIAO',
    hostCharacterId: 'oracle',
    hostDeckIds: [...preset0.cardIds],
    hostDeckName: preset0.name['pt-BR'],
  };
  let lobby = createHostLobby('DQ-5454', hostCfg, 'widow');
  lobby = applyLobbyReadyToggle(lobby, 'host', true);

  // Invalid deck (< 30 cards) must be rejected
  const badHostSwap = applyHostDeckChange(lobby, hostCfg, {
    deckId: 'too-short',
    deckName: 'Curto',
    deckIds: ['sovereign_crown_war', 'ash_pact_discard'],
  });
  assert.equal(badHostSwap.accepted, false);

  // Valid custom deck switch succeeds and resets hostReady to false
  const goodHostSwap = applyHostDeckChange(lobby, hostCfg, {
    deckId: preset1.id,
    deckName: preset1.name['pt-BR'],
    deckIds: [...preset1.cardIds],
  });
  assert.equal(goodHostSwap.accepted, true);
  assert.equal(goodHostSwap.lobby.hostReady, false);
  assert.equal(goodHostSwap.hostConfig.hostDeckName, preset1.name['pt-BR']);

  // Mutual Rematch (2/2): requires BOTH host and guest to accept; decline resets votes
  let rematch = createInitialRematchState();
  assert.equal(isRematchAgreed(rematch), false);
  rematch = applyRematchAccept(rematch, 'host');
  assert.equal(isRematchAgreed(rematch), false, '1/2 must NOT launch rematch');
  rematch = applyRematchDecline(rematch, 'guest');
  assert.equal(rematch.declinedBy, 'guest');
  assert.equal(isRematchAgreed(rematch), false);

  // Both accept -> 2/2 agreed!
  rematch = applyRematchAccept(rematch, 'guest');
  assert.equal(isRematchAgreed(rematch), false);
  rematch = applyRematchAccept(rematch, 'host');
  assert.equal(isRematchAgreed(rematch), true);
});
