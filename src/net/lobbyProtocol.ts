/**
 * Pure, deterministic P2P Waiting-Room & Rule-Authority State Machine for DARK QUEEN.
 *
 * Core Guarantee:
 * - The Host who creates the room is the SINGLE authority for match rules (`deckPlayMode`:
 *   'random_all' vs 'decks').
 * - A Guest joining with a room code NEVER defines rules or chooses a deck before joining;
 *   they only enter the room code and connect.
 * - Inside the Waiting Room, the Host broadcasts authoritative `lobby_state`. If the Host
 *   chose 'decks', the Guest may optionally pick their deck inside the Waiting Room (with a
 *   valid preset default already assigned). If the Host chose 'random_all', deck selection is
 *   locked out and both players draw from all 52 cards randomly.
 */

import { ALL_CARD_IDS, CLASS_DECK_PRESETS } from '../data/cards';
import { GAME_BALANCE } from '../config/balance';
import { validateDeckCardIds } from '../game/deckValidation';
import type { DeckPlayMode } from '../game/types';

export interface P2PLobbySnapshot {
  roomCode: string;
  deckPlayMode: DeckPlayMode;
  hostName: string;
  hostCharacterId: string;
  hostDeckName: string;
  hostReady: boolean;
  guestConnected: boolean;
  guestId: string;
  guestName: string;
  guestCharacterId: string;
  guestDeckId: string;
  guestDeckName: string;
  guestReady: boolean;
}

export interface P2PMatchInitPayload {
  seed: number;
  deckPlayMode: DeckPlayMode;
  whiteName: string;
  blackName: string;
  whiteCharacterId: string;
  blackCharacterId: string;
  whiteDeckIds: string[];
  blackDeckIds: string[];
}

export interface HostRoomConfig {
  deckPlayMode: DeckPlayMode;
  hostName: string;
  hostCharacterId: string;
  hostDeckIds: string[];
  hostDeckName: string;
}

export interface GuestHelloPayload {
  guestId: string;
  guestName: string;
  guestCharacterId: string;
}

export interface GuestDeckChangePayload {
  deckId: string;
  deckName: string;
  deckIds: string[];
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = 'DQ-';
  for (let i = 0; i < 4; i += 1) {
    code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Normalizes any user-entered room code or pasted invite URL into canonical `DQ-XXXX`.
 * Returns `''` if the input does not contain at least 4 valid room characters.
 */
export function normalizeRoomCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Support pasting full invite links like "https://example.com/?room=DQ-ABCD"
  const roomParamMatch = trimmed.match(/[?&]room=([A-Za-z0-9-]+)/i);
  const candidate = roomParamMatch ? roomParamMatch[1] : trimmed;

  const upper = candidate.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!upper) return '';

  const withoutPrefix = upper.startsWith('DQ-')
    ? upper.slice(3)
    : upper.startsWith('DQ') && upper.length >= 6
      ? upper.slice(2)
      : upper.replace(/-/g, '');

  const body = withoutPrefix.replace(/-/g, '').slice(0, 4);
  if (body.length < 4) return '';
  return `DQ-${body}`;
}

export function getDefaultGuestDeck(): { id: string; name: string; cardIds: string[] } {
  const preset = CLASS_DECK_PRESETS[0];
  return {
    id: preset.id,
    name: preset.name['pt-BR'],
    cardIds: [...preset.cardIds],
  };
}

export function createHostLobby(
  roomCode: string,
  hostConfig: HostRoomConfig,
  fallbackGuestCharacterId: string,
): P2PLobbySnapshot {
  return {
    roomCode,
    deckPlayMode: hostConfig.deckPlayMode,
    hostName: hostConfig.hostName.trim() || GAME_BALANCE.defaultPlayerBadgeName,
    hostCharacterId: hostConfig.hostCharacterId,
    hostDeckName:
      hostConfig.deckPlayMode === 'random_all' ? '' : hostConfig.hostDeckName,
    hostReady: false,
    guestConnected: false,
    guestId: '',
    guestName: '',
    guestCharacterId: fallbackGuestCharacterId,
    guestDeckId: '',
    guestDeckName: '',
    guestReady: false,
  };
}

export function createGuestConnectingLobby(opts: {
  roomCode: string;
  guestId: string;
  guestName: string;
  guestCharacterId: string;
  placeholderHostCharacterId: string;
}): P2PLobbySnapshot {
  return {
    roomCode: opts.roomCode,
    deckPlayMode: 'random_all', // Overwritten immediately by Host's authoritative lobby_state
    hostName: '...',
    hostCharacterId: opts.placeholderHostCharacterId,
    hostDeckName: '',
    hostReady: false,
    guestConnected: false,
    guestId: opts.guestId,
    guestName: opts.guestName.trim() || GAME_BALANCE.defaultSecondPlayerBadgeName,
    guestCharacterId: opts.guestCharacterId,
    guestDeckId: '',
    guestDeckName: '',
    guestReady: false,
  };
}

export function applyGuestHello(
  current: P2PLobbySnapshot,
  hostConfig: HostRoomConfig,
  hello: GuestHelloPayload,
  currentGuestDeckIds: string[],
  resolveDistinctChar: (hostCharId: string) => string,
): { lobby: P2PLobbySnapshot; guestDeckIds: string[]; isDuplicate: boolean } {
  // Idempotent guard: duplicate hello retry from the SAME already-connected guest
  // must NOT wipe their Ready status or chosen deck!
  if (current.guestConnected && current.guestId && current.guestId === hello.guestId) {
    return {
      lobby: current,
      guestDeckIds: currentGuestDeckIds,
      isDuplicate: true,
    };
  }

  const guestCharId =
    hello.guestCharacterId && hello.guestCharacterId !== hostConfig.hostCharacterId
      ? hello.guestCharacterId
      : resolveDistinctChar(hostConfig.hostCharacterId);

  const defaultDeck = getDefaultGuestDeck();
  const isDecksMode = hostConfig.deckPlayMode === 'decks';

  const nextLobby: P2PLobbySnapshot = {
    ...current,
    // Host rule is ALWAYS authoritative
    deckPlayMode: hostConfig.deckPlayMode,
    guestConnected: true,
    guestId: hello.guestId,
    guestName: hello.guestName.trim() || GAME_BALANCE.defaultSecondPlayerBadgeName,
    guestCharacterId: guestCharId,
    guestDeckId: isDecksMode ? defaultDeck.id : '',
    guestDeckName: isDecksMode ? defaultDeck.name : '',
    guestReady: false,
  };

  return {
    lobby: nextLobby,
    guestDeckIds: isDecksMode ? defaultDeck.cardIds : [...ALL_CARD_IDS],
    isDuplicate: false,
  };
}

export function applyGuestDeckChange(
  current: P2PLobbySnapshot,
  hostConfig: HostRoomConfig,
  change: GuestDeckChangePayload,
  currentGuestDeckIds: string[],
): { lobby: P2PLobbySnapshot; guestDeckIds: string[]; accepted: boolean } {
  // Guest CANNOT override deck rules when Host created a 'random_all' room
  if (hostConfig.deckPlayMode !== 'decks' || !current.guestConnected) {
    return { lobby: current, guestDeckIds: currentGuestDeckIds, accepted: false };
  }
  const validation = validateDeckCardIds(change.deckIds);
  if (!validation.valid) {
    return { lobby: current, guestDeckIds: currentGuestDeckIds, accepted: false };
  }

  return {
    lobby: {
      ...current,
      guestDeckId: change.deckId,
      guestDeckName: change.deckName,
      guestReady: false, // Un-ready guest so both confirm the updated deck
    },
    guestDeckIds: [...change.deckIds],
    accepted: true,
  };
}

export function applyHostDeckChange(
  current: P2PLobbySnapshot,
  hostConfig: HostRoomConfig,
  change: GuestDeckChangePayload,
): { lobby: P2PLobbySnapshot; hostConfig: HostRoomConfig; accepted: boolean } {
  if (hostConfig.deckPlayMode !== 'decks') {
    return { lobby: current, hostConfig, accepted: false };
  }
  const validation = validateDeckCardIds(change.deckIds);
  if (!validation.valid) {
    return { lobby: current, hostConfig, accepted: false };
  }
  return {
    lobby: {
      ...current,
      hostDeckName: change.deckName,
      hostReady: false,
    },
    hostConfig: {
      ...hostConfig,
      hostDeckName: change.deckName,
      hostDeckIds: [...change.deckIds],
    },
    accepted: true,
  };
}

export function applyLobbyReadyToggle(
  current: P2PLobbySnapshot,
  actor: 'host' | 'guest',
  nextReady: boolean,
): P2PLobbySnapshot {
  if (actor === 'host') {
    return { ...current, hostReady: nextReady };
  }
  if (!current.guestConnected) {
    return current;
  }
  return { ...current, guestReady: nextReady };
}

export function applyGuestDisconnect(current: P2PLobbySnapshot): P2PLobbySnapshot {
  return {
    ...current,
    guestConnected: false,
    guestId: '',
    guestName: '',
    guestDeckId: '',
    guestDeckName: '',
    guestReady: false,
  };
}

export function isLobbyReadyToLaunch(lobby: P2PLobbySnapshot): boolean {
  return lobby.guestConnected && lobby.hostReady && lobby.guestReady;
}

export function buildMatchInitPayload(
  lobby: P2PLobbySnapshot,
  hostConfig: HostRoomConfig,
  guestDeckIds: string[],
  seed: number,
): P2PMatchInitPayload {
  const defaultDeck = getDefaultGuestDeck();
  const validHostDeck = validateDeckCardIds(hostConfig.hostDeckIds).valid
    ? [...hostConfig.hostDeckIds]
    : [...defaultDeck.cardIds];
  const validGuestDeck = validateDeckCardIds(guestDeckIds).valid
    ? [...guestDeckIds]
    : [...defaultDeck.cardIds];

  return {
    seed,
    deckPlayMode: hostConfig.deckPlayMode,
    whiteName: lobby.hostName,
    blackName: lobby.guestName || GAME_BALANCE.defaultSecondPlayerBadgeName,
    whiteCharacterId: lobby.hostCharacterId,
    blackCharacterId: lobby.guestCharacterId,
    whiteDeckIds:
      hostConfig.deckPlayMode === 'random_all' ? [...ALL_CARD_IDS] : validHostDeck,
    blackDeckIds:
      hostConfig.deckPlayMode === 'random_all' ? [...ALL_CARD_IDS] : validGuestDeck,
  };
}

// ============================================================================
// MUTUAL REMATCH (2/2) STATE MACHINE
// ============================================================================

export interface RematchVoteState {
  hostAccepted: boolean;
  guestAccepted: boolean;
  declinedBy: 'host' | 'guest' | null;
}

export function createInitialRematchState(): RematchVoteState {
  return { hostAccepted: false, guestAccepted: false, declinedBy: null };
}

export function applyRematchAccept(
  current: RematchVoteState,
  actor: 'host' | 'guest',
): RematchVoteState {
  return {
    ...current,
    hostAccepted: actor === 'host' ? true : current.hostAccepted,
    guestAccepted: actor === 'guest' ? true : current.guestAccepted,
    declinedBy: null,
  };
}

export function applyRematchDecline(
  current: RematchVoteState,
  actor: 'host' | 'guest',
): RematchVoteState {
  return {
    ...current,
    hostAccepted: false,
    guestAccepted: false,
    declinedBy: actor,
  };
}

export function isRematchAgreed(state: RematchVoteState): boolean {
  return state.hostAccepted && state.guestAccepted && state.declinedBy === null;
}
