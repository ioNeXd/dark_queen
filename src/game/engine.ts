import {
  GAME_BALANCE,
  getBloodSacrificeReviveCost,
  getManaReserveForRound,
} from '../config/balance';
import { ALL_CARD_IDS, getCardById } from '../data/cards';
import { OPPONENT_CHARACTERS } from '../data/scenes';
import type {
  ActiveTurnBuff,
  BloodSacrificeAction,
  BotDifficulty,
  CardDefinition,
  CardPlayPayload,
  DeckPlayMode,
  GameAction,
  GameEventLog,
  GameMode,
  GameState,
  LegalMove,
  MovePattern,
  Piece,
  PieceType,
  PlayerColor,
  PlayerState,
  Pos,
  PromotionChoice,
  SandboxMutation,
} from './types';

// ============================================================================
// REUSABLE PURE HELPERS (Deterministic PRNG, Coordinates, Cloning, Board Math)
// ============================================================================

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleDeterministic<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  const rand = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function oppositeColor(color: PlayerColor): PlayerColor {
  return color === 'white' ? 'black' : 'white';
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

export function posEquals(a: Pos | null | undefined, b: Pos | null | undefined): boolean {
  return Boolean(a && b && a.row === b.row && a.col === b.col);
}

export function coordToAlgebraic(pos: Pos): string {
  const file = String.fromCharCode(97 + pos.col);
  const rank = 8 - pos.row;
  return `${file}${rank}`;
}

export function homeRankToRow(color: PlayerColor, rankFromHome: number): number {
  // rankFromHome 1 = back rank (row 7 white, row 0 black)
  return color === 'white' ? 8 - rankFromHome : rankFromHome - 1;
}

export function getForwardDir(color: PlayerColor): number {
  return color === 'white' ? -1 : 1;
}

export function getPieceMaterialValue(type: PieceType): number {
  switch (type) {
    case 'pawn':
      return 100;
    case 'knight':
      return 320;
    case 'bishop':
      return 330;
    case 'rook':
      return 500;
    case 'queen':
      return 900;
    case 'king':
      return 10000;
  }
}

export function getAdjacentSquares(pos: Pos, radius = 1): Pos[] {
  const out: Pos[] = [];
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = pos.row + dr;
      const c = pos.col + dc;
      if (inBounds(r, c)) out.push({ row: r, col: c });
    }
  }
  return out;
}

export function getCrossNeighbors(pos: Pos): Pos[] {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  return dirs
    .map(([dr, dc]) => ({ row: pos.row + dr, col: pos.col + dc }))
    .filter((p) => inBounds(p.row, p.col));
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function isSquareSealed(state: GameState, row: number, col: number): boolean {
  return state.sealedSquares.some((s) => s.row === row && s.col === col);
}

export function findKingPos(board: (Piece | null)[][], color: PlayerColor): Pos | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'king') {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

let pieceSeqCounter = 1;
function makePiece(type: PieceType, color: PlayerColor, idSuffix?: string): Piece {
  return {
    id: `${color[0]}_${type}_${idSuffix ?? pieceSeqCounter++}`,
    type,
    color,
    hasMoved: false,
    shackledTurns: 0,
    shieldCharges: 0,
    shieldTurns: 0,
    counterShackleTurns: 0,
    counterShackleDuration: 0,
    thornTurns: 0,
    thornDamage: 0,
    queenModeTurns: 0,
    consecratedTurns: 0,
  };
}

export function createInitialBoard(): (Piece | null)[][] {
  const board: (Piece | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null),
  );
  const backRank: PieceType[] = [
    'rook',
    'knight',
    'bishop',
    'queen',
    'king',
    'bishop',
    'knight',
    'rook',
  ];
  for (let c = 0; c < 8; c++) {
    board[0][c] = makePiece(backRank[c], 'black', `0_${c}`);
    board[1][c] = makePiece('pawn', 'black', `1_${c}`);
    board[6][c] = makePiece('pawn', 'white', `6_${c}`);
    board[7][c] = makePiece(backRank[c], 'white', `7_${c}`);
  }
  return board;
}

export interface InitGameOptions {
  mode: GameMode;
  botDifficulty?: BotDifficulty;
  deckPlayMode?: DeckPlayMode;
  whiteDeckIds?: string[];
  blackDeckIds?: string[];
  whiteName?: string;
  blackName?: string;
  whiteCharacterId?: string;
  blackCharacterId?: string;
  seed?: number;
}

export function createInitialGameState(opts: InitGameOptions): GameState {
  const seed = opts.seed ?? Math.floor(Date.now() % 1_000_000) + 17;
  const rand = mulberry32(seed + 99);
  const pickChar = (excludeId?: string) => {
    const pool = OPPONENT_CHARACTERS.filter((c) => c.id !== excludeId);
    return pool[Math.floor(rand() * pool.length)] ?? OPPONENT_CHARACTERS[0];
  };

  const blackChar = opts.blackCharacterId
    ? OPPONENT_CHARACTERS.find((c) => c.id === opts.blackCharacterId) ?? pickChar()
    : pickChar();
  const whiteChar = opts.whiteCharacterId
    ? OPPONENT_CHARACTERS.find((c) => c.id === opts.whiteCharacterId) ?? pickChar(blackChar.id)
    : pickChar(blackChar.id);

  const deckPlayMode: DeckPlayMode = opts.deckPlayMode ?? 'random_all';
  const rawWhiteDeck =
    deckPlayMode === 'random_all' || !opts.whiteDeckIds?.length
      ? ALL_CARD_IDS
      : opts.whiteDeckIds;
  const rawBlackDeck =
    deckPlayMode === 'random_all' || !opts.blackDeckIds?.length
      ? ALL_CARD_IDS
      : opts.blackDeckIds;

  const whiteDeck = shuffleDeterministic(rawWhiteDeck, seed + 1);
  const blackDeck = shuffleDeterministic(rawBlackDeck, seed + 2);

  const isSandbox = opts.mode === 'sandbox';
  const initHandSize = isSandbox ? 4 : GAME_BALANCE.startingHandSize;
  const whiteHand = whiteDeck.splice(0, initHandSize);
  const blackHand = blackDeck.splice(0, initHandSize);
  const initRound = isSandbox ? GAME_BALANCE.checkmateEraRounds + 1 : 1;
  const initEra = isSandbox ? 'blood_decree' : 'crown_era';
  const initMana = isSandbox ? GAME_BALANCE.maxMana : GAME_BALANCE.startingMana;
  const initReserve = getManaReserveForRound(initRound);

  const defaultBotName = blackChar.defaultBotName['pt-BR'];

  return {
    seq: 1,
    seed,
    mode: opts.mode,
    botDifficulty: opts.botDifficulty ?? 'occultist',
    deckPlayMode,
    turn: 'white',
    turnPhase: 'pre_move',
    turnIndex: 1,
    roundNumber: initRound,
    era: initEra,
    board: createInitialBoard(),
    enPassantTarget: null,
    players: {
      white: {
        color: 'white',
        displayName: (opts.whiteName?.trim() || GAME_BALANCE.defaultPlayerBadgeName).toUpperCase(),
        characterId: whiteChar.id,
        hp: GAME_BALANCE.startingHp,
        maxHp: GAME_BALANCE.maxHp,
        mana: initMana,
        maxMana: GAME_BALANCE.maxMana,
        manaReserve: initReserve,
        pendingNextTurnMana: 0,
        hand: whiteHand,
        revealedHandIndices: [],
        deck: whiteDeck,
        discard: [],
        graveyard: [],
        instantPlayedThisTurn: false,
        postMoveCardPlayedThisTurn: false,
        bloodSacrificeUsedThisTurn: false,
        extraMovesRemaining: 0,
        cardsPlayedCount: 0,
        capturesCount: 0,
      },
      black: {
        color: 'black',
        displayName: (
          opts.blackName?.trim() ||
          (opts.mode === 'bot' ? defaultBotName : GAME_BALANCE.defaultSecondPlayerBadgeName)
        ).toUpperCase(),
        characterId: blackChar.id,
        hp: GAME_BALANCE.startingHp,
        maxHp: GAME_BALANCE.maxHp,
        mana: initMana,
        maxMana: GAME_BALANCE.maxMana,
        manaReserve: initReserve,
        pendingNextTurnMana: 0,
        hand: blackHand,
        revealedHandIndices: [],
        deck: blackDeck,
        discard: [],
        graveyard: [],
        instantPlayedThisTurn: false,
        postMoveCardPlayedThisTurn: false,
        bloodSacrificeUsedThisTurn: false,
        extraMovesRemaining: 0,
        cardsPlayedCount: 0,
        capturesCount: 0,
      },
    },
    activeBuff: null,
    sealedSquares: [],
    ritualTraps: [],
    pendingDelayed: [],
    activeScene: {
      sceneId: 'candle_hall',
      turnsRemaining: 0,
    },
    status: 'playing',
    winner: null,
    winReason: null,
    pendingPromotion: null,
    lastMove: null,
    lastBurnEvent: null,
    lastCardReveal: null,
    eraShiftBanner: false,
    history: [],
  };
}

// ============================================================================
// LOGGING, BLOOD-TO-MANA & OVERDRAW CANDLE BURN HELPERS
// ============================================================================

function pushLog(state: GameState, entry: Omit<GameEventLog, 'id' | 'seq' | 'round'>): void {
  state.seq += 1;
  state.history.push({
    turnIndex: state.turnIndex,
    turnOwner: state.turn,
    ...entry,
    id: `ev_${state.seq}_${Date.now()}`,
    seq: state.seq,
    round: state.roundNumber,
  });
  if (state.history.length > 240) {
    state.history = state.history.slice(-240);
  }
}

export function applyBloodDamageAndMana(
  state: GameState,
  victimColor: PlayerColor,
  rawDamage: number,
  conversionRatio: number,
  extraMana = 0,
): { bloodDamage: number; manaGained: number } {
  const victim = state.players[victimColor];
  const attacker = state.players[oppositeColor(victimColor)];
  const bloodDamage = Math.max(0, Math.round(rawDamage));
  victim.hp = Math.max(0, victim.hp - bloodDamage);

  const converted = bloodDamage > 0 ? Math.max(1, Math.floor(bloodDamage * conversionRatio)) : 0;
  const totalManaGain = converted + extraMana;
  const beforeMana = attacker.mana;
  attacker.mana = Math.min(attacker.maxMana, attacker.mana + totalManaGain);
  const manaGained = attacker.mana - beforeMana;

  if (victim.hp <= 0 && !state.winner) {
    state.winner = attacker.color;
    state.winReason = 'blood_zero';
    state.status = 'blood_victory';
    pushLog(state, {
      actor: attacker.color,
      type: 'game_over',
      sfxId: 'eclipse_chord',
      summaryPt: `${attacker.displayName} drenou todo o sangue de ${victim.displayName} (0 PV)!`,
      summaryEn: `${attacker.displayName} drained all Blood HP from ${victim.displayName} (0 HP)!`,
    });
  }

  return { bloodDamage, manaGained };
}

function spliceHandCard(player: PlayerState, removeIdx: number): string | undefined {
  if (removeIdx < 0 || removeIdx >= player.hand.length) return undefined;
  const [removed] = player.hand.splice(removeIdx, 1);
  player.revealedHandIndices = player.revealedHandIndices
    .filter((i) => i !== removeIdx)
    .map((i) => (i > removeIdx ? i - 1 : i));
  return removed;
}

function addCardToHandOrBurn(state: GameState, color: PlayerColor, cardId: string, burnSeq = 0): void {
  const player = state.players[color];
  if (player.hand.length >= GAME_BALANCE.maxHandSize) {
    player.discard.push(cardId);
    state.lastBurnEvent = {
      id: `burn_${state.seq}_${burnSeq}`,
      owner: color,
      cardId,
      timestamp: Date.now(),
    };
    const card = getCardById(cardId);
    pushLog(state, {
      actor: color,
      type: 'burn',
      cardId,
      vfxId: 'candle_burn',
      sfxId: 'card_burn',
      hiddenCardForOpponent: true,
      summaryPt: `${player.displayName} queimou ${card?.name['pt-BR'] ?? cardId} na vela (mão cheia).`,
      summaryEn: `${player.displayName} burned ${card?.name.en ?? cardId} in the candle (full hand).`,
    });
  } else {
    player.hand.push(cardId);
  }
}

export function drawCardsForPlayer(state: GameState, color: PlayerColor, count: number): void {
  const player = state.players[color];
  for (let i = 0; i < count; i++) {
    if (player.deck.length === 0) {
      if (player.discard.length === 0) return;
      player.deck = shuffleDeterministic(player.discard, state.seed + state.seq + i * 13);
      player.discard = [];
    }
    const cardId = player.deck.shift();
    if (!cardId) return;
    addCardToHandOrBurn(state, color, cardId, i);
  }
}

// ============================================================================
// ATTACK & LEGAL MOVE CALCULATION (Classic + Card-Enchanted Moves)
// ============================================================================

function collectRayMoves(
  state: GameState,
  from: Pos,
  piece: Piece,
  dirs: ReadonlyArray<[number, number]>,
  maxRange: number,
  canCapture: boolean,
  phaseCount: number,
  isEnchanted: boolean,
  enchantedByCardId?: string,
): LegalMove[] {
  const moves: LegalMove[] = [];
  for (const [dr, dc] of dirs) {
    let phasedUsed = 0;
    let phasedOver: Pos | undefined;
    for (let step = 1; step <= maxRange; step++) {
      const r = from.row + dr * step;
      const c = from.col + dc * step;
      if (!inBounds(r, c)) break;
      if (isSquareSealed(state, r, c)) break;

      const target = state.board[r][c];
      if (!target) {
        moves.push({
          from,
          to: { row: r, col: c },
          kind: isEnchanted || phasedUsed > 0 ? 'enchanted_move' : 'classic_move',
          phasedOver,
          enchantedByCardId: isEnchanted || phasedUsed > 0 ? enchantedByCardId : undefined,
        });
      } else {
        if (target.color !== piece.color && canCapture) {
          moves.push({
            from,
            to: { row: r, col: c },
            kind: isEnchanted || phasedUsed > 0 ? 'enchanted_capture' : 'classic_capture',
            phasedOver,
            enchantedByCardId: isEnchanted || phasedUsed > 0 ? enchantedByCardId : undefined,
          });
        }
        if (phasedUsed < phaseCount) {
          phasedUsed += 1;
          phasedOver = { row: r, col: c };
        } else {
          break;
        }
      }
    }
  }
  return moves;
}

const ORTHO_DIRS: ReadonlyArray<[number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
const DIAG_DIRS: ReadonlyArray<[number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const ALL_DIRS: ReadonlyArray<[number, number]> = [...ORTHO_DIRS, ...DIAG_DIRS];
const KNIGHT_OFFSETS: ReadonlyArray<[number, number]> = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

function generatePatternMoves(
  state: GameState,
  from: Pos,
  piece: Piece,
  pattern: MovePattern,
  maxRange: number,
  canCapture: boolean,
  enchantedByCardId?: string,
): LegalMove[] {
  const moves: LegalMove[] = [];
  if (pattern === 'orthogonal') {
    return collectRayMoves(state, from, piece, ORTHO_DIRS, maxRange, canCapture, 0, true, enchantedByCardId);
  }
  if (pattern === 'diagonal') {
    return collectRayMoves(state, from, piece, DIAG_DIRS, maxRange, canCapture, 0, true, enchantedByCardId);
  }
  if (pattern === 'queen') {
    return collectRayMoves(state, from, piece, ALL_DIRS, maxRange, canCapture, 0, true, enchantedByCardId);
  }
  if (pattern === 'king_step') {
    return collectRayMoves(state, from, piece, ALL_DIRS, maxRange, canCapture, 0, true, enchantedByCardId);
  }
  if (pattern === 'knight') {
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const r = from.row + dr;
      const c = from.col + dc;
      if (!inBounds(r, c) || isSquareSealed(state, r, c)) continue;
      const target = state.board[r][c];
      if (!target) {
        moves.push({ from, to: { row: r, col: c }, kind: 'enchanted_move', enchantedByCardId });
      } else if (target.color !== piece.color && canCapture) {
        moves.push({ from, to: { row: r, col: c }, kind: 'enchanted_capture', enchantedByCardId });
      }
    }
    return moves;
  }
  if (pattern === 'forward_2') {
    const dir = getForwardDir(piece.color);
    const r1 = from.row + dir;
    const r2 = from.row + dir * 2;
    if (
      inBounds(r1, from.col) &&
      inBounds(r2, from.col) &&
      !isSquareSealed(state, r1, from.col) &&
      !isSquareSealed(state, r2, from.col) &&
      !state.board[r1][from.col] &&
      !state.board[r2][from.col]
    ) {
      moves.push({ from, to: { row: r2, col: from.col }, kind: 'enchanted_move', enchantedByCardId });
    }
    return moves;
  }
  if (pattern === 'backward_pawn') {
    const backDir = -getForwardDir(piece.color);
    const br = from.row + backDir;
    if (inBounds(br, from.col) && !isSquareSealed(state, br, from.col) && !state.board[br][from.col]) {
      moves.push({ from, to: { row: br, col: from.col }, kind: 'enchanted_move', enchantedByCardId });
    }
    for (const dc of [-1, 1]) {
      const bc = from.col + dc;
      if (!inBounds(br, bc) || isSquareSealed(state, br, bc)) continue;
      const t = state.board[br][bc];
      if (!t) {
        moves.push({ from, to: { row: br, col: bc }, kind: 'enchanted_move', enchantedByCardId });
      } else if (t.color !== piece.color && canCapture) {
        moves.push({ from, to: { row: br, col: bc }, kind: 'enchanted_capture', enchantedByCardId });
      }
    }
    return moves;
  }
  return moves;
}

/** Checks if a given square is attacked by `attackerColor` (ignoring pinned self-check for attack map). */
export function isSquareAttackedBy(
  state: GameState,
  target: Pos,
  attackerColor: PlayerColor,
): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== attackerColor) continue;
      if (p.shackledTurns > 0) continue; // Shackled in Iron Maiden cannot threaten active squares

      const dr = target.row - r;
      const dc = target.col - c;

      if (p.type === 'pawn') {
        const dir = getForwardDir(attackerColor);
        if (dr === dir && Math.abs(dc) === 1) return true;
      } else if (p.type === 'knight') {
        if ((Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2)) {
          return true;
        }
      } else if (p.type === 'king' && p.queenModeTurns <= 0) {
        if (Math.abs(dr) <= 1 && Math.abs(dc) <= 1 && (dr !== 0 || dc !== 0)) return true;
      } else {
        // Sliding pieces (bishop, rook, queen, or War King in queenModeTurns)
        const canOrtho = p.type === 'rook' || p.type === 'queen' || (p.type === 'king' && p.queenModeTurns > 0);
        const canDiag = p.type === 'bishop' || p.type === 'queen' || (p.type === 'king' && p.queenModeTurns > 0);
        const isOrtho = dr === 0 || dc === 0;
        const isDiag = Math.abs(dr) === Math.abs(dc);
        if ((isOrtho && canOrtho) || (isDiag && canDiag)) {
          const stepR = Math.sign(dr);
          const stepC = Math.sign(dc);
          let curR = r + stepR;
          let curC = c + stepC;
          let clear = true;
          while (curR !== target.row || curC !== target.col) {
            if (isSquareSealed(state, curR, curC) || state.board[curR][curC]) {
              clear = false;
              break;
            }
            curR += stepR;
            curC += stepC;
          }
          if (clear) return true;
        }
      }
    }
  }
  return false;
}

export function isKingInCheck(state: GameState, color: PlayerColor): boolean {
  const kingPos = findKingPos(state.board, color);
  if (!kingPos) return false;
  return isSquareAttackedBy(state, kingPos, oppositeColor(color));
}

function getPseudoMovesForPiece(state: GameState, from: Pos, piece: Piece): LegalMove[] {
  if (piece.shackledTurns > 0) return [];

  const buff =
    state.activeBuff && (!state.activeBuff.pieceId || state.activeBuff.pieceId === piece.id)
      ? state.activeBuff
      : null;
  const phaseCount = buff?.phaseThroughCount ?? 0;
  const moves: LegalMove[] = [];

  if (piece.type === 'pawn') {
    const dir = getForwardDir(piece.color);
    const startRow = piece.color === 'white' ? 6 : 1;
    const promoRow = piece.color === 'white' ? 0 : 7;
    const r1 = from.row + dir;

    if (inBounds(r1, from.col) && !isSquareSealed(state, r1, from.col)) {
      if (!state.board[r1][from.col]) {
        moves.push({
          from,
          to: { row: r1, col: from.col },
          kind: 'classic_move',
          isPromotion: r1 === promoRow,
        });
        const r2 = from.row + dir * 2;
        if (
          from.row === startRow &&
          inBounds(r2, from.col) &&
          !isSquareSealed(state, r2, from.col) &&
          !state.board[r2][from.col]
        ) {
          moves.push({ from, to: { row: r2, col: from.col }, kind: 'classic_move' });
        }
      } else if (phaseCount > 0) {
        const r2 = from.row + dir * 2;
        if (inBounds(r2, from.col) && !isSquareSealed(state, r2, from.col) && !state.board[r2][from.col]) {
          moves.push({
            from,
            to: { row: r2, col: from.col },
            kind: 'enchanted_move',
            phasedOver: { row: r1, col: from.col },
            enchantedByCardId: buff?.cardId,
            isPromotion: r2 === promoRow,
          });
        }
      }
    }

    // Diagonal captures + En Passant
    for (const dc of [-1, 1]) {
      const nc = from.col + dc;
      if (!inBounds(r1, nc) || isSquareSealed(state, r1, nc)) continue;
      const target = state.board[r1][nc];
      if (target && target.color !== piece.color) {
        moves.push({
          from,
          to: { row: r1, col: nc },
          kind: 'classic_capture',
          isPromotion: r1 === promoRow,
        });
      } else if (state.enPassantTarget && state.enPassantTarget.row === r1 && state.enPassantTarget.col === nc) {
        moves.push({
          from,
          to: { row: r1, col: nc },
          kind: 'classic_capture',
          isEnPassant: true,
        });
      }
    }
  } else if (piece.type === 'knight') {
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const r = from.row + dr;
      const c = from.col + dc;
      if (!inBounds(r, c) || isSquareSealed(state, r, c)) continue;
      const target = state.board[r][c];
      if (!target) {
        moves.push({ from, to: { row: r, col: c }, kind: 'classic_move' });
      } else if (target.color !== piece.color) {
        moves.push({ from, to: { row: r, col: c }, kind: 'classic_capture' });
      }
    }
  } else if (piece.type === 'bishop') {
    moves.push(...collectRayMoves(state, from, piece, DIAG_DIRS, 7, true, phaseCount, false, buff?.cardId));
  } else if (piece.type === 'rook') {
    moves.push(...collectRayMoves(state, from, piece, ORTHO_DIRS, 7, true, phaseCount, false, buff?.cardId));
  } else if (piece.type === 'queen') {
    moves.push(...collectRayMoves(state, from, piece, ALL_DIRS, 7, true, phaseCount, false, buff?.cardId));
  } else if (piece.type === 'king') {
    // Classic 1-step king moves
    moves.push(...collectRayMoves(state, from, piece, ALL_DIRS, 1, true, 0, false));

    // Sovereign Crown of Blood (King acts like Queen!)
    if (piece.queenModeTurns > 0) {
      moves.push(
        ...collectRayMoves(
          state,
          from,
          piece,
          ALL_DIRS,
          7,
          true,
          phaseCount,
          true,
          'sovereign_crown_war',
        ),
      );
    }

    // Castling
    if (!piece.hasMoved && !isKingInCheck(state, piece.color)) {
      const row = piece.color === 'white' ? 7 : 0;
      const enemy = oppositeColor(piece.color);
      // Kingside
      const kRook = state.board[row][7];
      if (
        kRook &&
        kRook.type === 'rook' &&
        kRook.color === piece.color &&
        !kRook.hasMoved &&
        kRook.shackledTurns === 0 &&
        !state.board[row][5] &&
        !state.board[row][6] &&
        !isSquareSealed(state, row, 5) &&
        !isSquareSealed(state, row, 6) &&
        !isSquareAttackedBy(state, { row, col: 5 }, enemy) &&
        !isSquareAttackedBy(state, { row, col: 6 }, enemy)
      ) {
        moves.push({ from, to: { row, col: 6 }, kind: 'classic_move', isCastle: 'kingside' });
      }
      // Queenside
      const qRook = state.board[row][0];
      if (
        qRook &&
        qRook.type === 'rook' &&
        qRook.color === piece.color &&
        !qRook.hasMoved &&
        qRook.shackledTurns === 0 &&
        !state.board[row][1] &&
        !state.board[row][2] &&
        !state.board[row][3] &&
        !isSquareSealed(state, row, 1) &&
        !isSquareSealed(state, row, 2) &&
        !isSquareSealed(state, row, 3) &&
        !isSquareAttackedBy(state, { row, col: 3 }, enemy) &&
        !isSquareAttackedBy(state, { row, col: 2 }, enemy)
      ) {
        moves.push({ from, to: { row, col: 2 }, kind: 'classic_move', isCastle: 'queenside' });
      }
    }
  }

  // Extra enchanted patterns granted by Instant cards this turn
  if (buff && buff.extraPatterns.length > 0) {
    for (const ep of buff.extraPatterns) {
      moves.push(
        ...generatePatternMoves(
          state,
          from,
          piece,
          ep.pattern,
          ep.maxRange,
          ep.canCapture,
          buff.cardId,
        ),
      );
    }
  }

  // Deduplicate by destination square, preferring classic over enchanted if identical
  const map = new Map<string, LegalMove>();
  for (const m of moves) {
    const key = `${m.to.row}_${m.to.col}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, m);
    } else if (
      (existing.kind === 'enchanted_move' || existing.kind === 'enchanted_capture') &&
      (m.kind === 'classic_move' || m.kind === 'classic_capture')
    ) {
      map.set(key, m);
    }
  }

  return Array.from(map.values());
}

/**
 * Returns ALL legal moves for a piece at `from`, including both classic chess
 * moves and card-enchanted moves.
 * Note: Putting a King in Check triggers a warning and Blood damage, but does NOT
 * lock the checked player into only defending the King (free tactical movement).
 */
export function getLegalMovesForPiece(state: GameState, from: Pos): LegalMove[] {
  const piece = state.board[from.row]?.[from.col];
  if (!piece) return [];

  const pseudo = getPseudoMovesForPiece(state, from, piece);
  const legal: LegalMove[] = [];

  for (const move of pseudo) {
    const targetPiece = state.board[move.to.row][move.to.col];
    // Era da Coroa (Rounds 1–3): King is sacred and cannot be captured off the board.
    // O Decreto do Sangue (Round 4+): An unsaved King CAN be captured directly (-15 HP)!
    if (state.era === 'crown_era' && targetPiece && targetPiece.type === 'king') {
      continue;
    }
    legal.push(move);
  }

  return legal;
}

/**
 * Checks whether `color` has at least one move that leaves their King out of check.
 * Used strictly to detect Checkmate (Era of the Crown) / Royal Bleed (Blood Decree)
 * without restricting normal movement when in check.
 */
export function hasCheckEscapeMove(state: GameState, color: PlayerColor): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (!p || p.color !== color) continue;
      const from = { row: r, col: c };
      const moves = getLegalMovesForPiece(state, from);
      for (const move of moves) {
        const sim = cloneState(state);
        sim.board[move.to.row][move.to.col] = sim.board[from.row][from.col];
        sim.board[from.row][from.col] = null;
        if (move.isEnPassant) {
          sim.board[from.row][move.to.col] = null;
        }
        if (!isKingInCheck(sim, color)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function getAllLegalMovesForColor(state: GameState, color: PlayerColor): LegalMove[] {
  const all: LegalMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        all.push(...getLegalMovesForPiece(state, { row: r, col: c }));
      }
    }
  }
  return all;
}

// ============================================================================
// GENERIC CARD VALIDATOR & TARGET RESOLVER (Reads ALL 52 Cards)
// ============================================================================

export type CardUnplayableReason =
  | 'game_over'
  | 'crown_era'
  | 'not_your_turn'
  | 'insufficient_mana'
  | 'wrong_phase_need_pre'
  | 'wrong_phase_need_post'
  | 'already_played_phase'
  | 'no_valid_targets';

export function canPlayCardTiming(state: GameState, color: PlayerColor, card: CardDefinition): boolean {
  if (state.winner || state.pendingPromotion) return false;
  if (state.era === 'crown_era') return false; // Cards unlock on Round 4 (Blood Decree)
  if (state.turn !== color) return false;
  const player = state.players[color];
  if (player.mana < card.cost) return false;

  if (card.timing === 'instant') {
    return state.turnPhase === 'pre_move' && !player.instantPlayedThisTurn;
  }
  // ritual, vigil, omen are strictly POST-MOVE!
  return state.turnPhase === 'post_move' && !player.postMoveCardPlayedThisTurn;
}

export function getEligibleGraveyardTypes(
  state: GameState,
  color: PlayerColor,
  allowedTypes?: PieceType[],
): PieceType[] {
  const gy = state.players[color].graveyard;
  const unique = Array.from(new Set(gy));
  if (!allowedTypes || allowedTypes.length === 0) return unique;
  return unique.filter((t) => allowedTypes.includes(t));
}

export function getValidCardTargets(
  state: GameState,
  color: PlayerColor,
  card: CardDefinition,
  firstTarget?: Pos,
): Pos[] {
  const spec = card.targetSpec;
  const results: Pos[] = [];

  if (spec.scope === 'none' || spec.scope === 'hand_card_and_choice') {
    return [];
  }

  if (spec.scope === 'ally_and_king_adjacent') {
    const kp = findKingPos(state.board, color);
    if (!kp) return [];
    const openNearKing = getAdjacentSquares(kp, 1).filter(
      (sq) => !state.board[sq.row][sq.col] && !isSquareSealed(state, sq.row, sq.col),
    );
    if (openNearKing.length === 0) return [];

    if (!firstTarget) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = state.board[r][c];
          if (!p || p.color !== color) continue;
          if (spec.excludeKing && p.type === 'king') continue;
          if (spec.pieceTypes && !spec.pieceTypes.includes(p.type)) continue;
          results.push({ row: r, col: c });
        }
      }
      return results;
    }
    return openNearKing;
  }

  if (spec.scope === 'ally_piece' || spec.scope === 'two_ally_pieces') {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = state.board[r][c];
        if (!p || p.color !== color) continue;
        if (spec.excludeKing && p.type === 'king') continue;
        if (spec.pieceTypes && !spec.pieceTypes.includes(p.type)) continue;
        if (spec.scope === 'two_ally_pieces' && firstTarget && posEquals(firstTarget, { row: r, col: c })) {
          continue;
        }
        if (card.family === 'movement' && card.timing === 'instant' && p.shackledTurns > 0) {
          continue;
        }
        results.push({ row: r, col: c });
      }
    }
    return results;
  }

  if (spec.scope === 'enemy_piece') {
    const enemy = oppositeColor(color);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = state.board[r][c];
        if (!p || p.color !== enemy) continue;
        if (spec.excludeKing && p.type === 'king') continue;
        if (spec.pieceTypes && !spec.pieceTypes.includes(p.type)) continue;
        if (card.effects.some((e) => e.kind === 'push_enemy')) {
          const pushRow = r - getForwardDir(enemy);
          if (!inBounds(pushRow, c) || state.board[pushRow][c] || isSquareSealed(state, pushRow, c)) {
            continue;
          }
        }
        results.push({ row: r, col: c });
      }
    }
    return results;
  }

  if (
    spec.scope === 'empty_square' ||
    spec.scope === 'two_empty_squares' ||
    spec.scope === 'graveyard_and_square' ||
    spec.scope === 'graveyard_and_two_squares'
  ) {
    if (spec.scope === 'graveyard_and_square' || spec.scope === 'graveyard_and_two_squares') {
      const eligible = getEligibleGraveyardTypes(state, color, spec.pieceTypes);
      if (eligible.length === 0) return [];
    }
    const allowedRows = spec.spawnRanks
      ? spec.spawnRanks.map((rk) => homeRankToRow(color, rk))
      : [0, 1, 2, 3, 4, 5, 6, 7];

    for (const r of allowedRows) {
      for (let c = 0; c < 8; c++) {
        if (firstTarget && posEquals(firstTarget, { row: r, col: c })) continue;
        if (!state.board[r][c] && !isSquareSealed(state, r, c)) {
          results.push({ row: r, col: c });
        }
      }
    }
    return results;
  }

  if (spec.scope === 'enemy_half_square') {
    const rows = color === 'white' ? [0, 1, 2, 3] : [4, 5, 6, 7];
    for (const r of rows) {
      for (let c = 0; c < 8; c++) {
        results.push({ row: r, col: c });
      }
    }
    return results;
  }

  if (spec.scope === 'ally_area_square') {
    const rows = color === 'white' ? [4, 5, 6, 7] : [0, 1, 2, 3];
    for (const r of rows) {
      for (let c = 0; c < 8; c++) {
        results.push({ row: r, col: c });
      }
    }
    return results;
  }

  if (spec.scope === 'ranged_pair') {
    const enemy = oppositeColor(color);
    const maxR = spec.maxRange ?? 2;
    if (!firstTarget) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = state.board[r][c];
          if (!p || p.color !== color) continue;
          if (spec.pieceTypes && !spec.pieceTypes.includes(p.type)) continue;
          if (p.shackledTurns > 0) continue;
          const hasTarget = getAdjacentSquares({ row: r, col: c }, maxR).some((sq) => {
            const ep = state.board[sq.row][sq.col];
            return (
              ep &&
              ep.color === enemy &&
              ep.type !== 'king' &&
              (!spec.enemyTargetTypes || spec.enemyTargetTypes.includes(ep.type))
            );
          });
          if (hasTarget) results.push({ row: r, col: c });
        }
      }
      return results;
    } else {
      return getAdjacentSquares(firstTarget, maxR).filter((sq) => {
        const ep = state.board[sq.row][sq.col];
        return (
          ep &&
          ep.color === enemy &&
          ep.type !== 'king' &&
          (!spec.enemyTargetTypes || spec.enemyTargetTypes.includes(ep.type))
        );
      });
    }
  }

  return results;
}

export function getCardUnplayableReason(
  state: GameState,
  color: PlayerColor,
  cardIndex: number,
): CardUnplayableReason | null {
  if (state.winner || state.pendingPromotion) return 'game_over';
  const player = state.players[color];
  const cardId = player.hand[cardIndex];
  if (!cardId) return 'no_valid_targets';
  const card = getCardById(cardId);
  if (!card) return 'no_valid_targets';

  if (state.era === 'crown_era') return 'crown_era';
  if (state.turn !== color) return 'not_your_turn';

  if (card.timing === 'instant') {
    if (state.turnPhase !== 'pre_move') return 'wrong_phase_need_pre';
    if (player.instantPlayedThisTurn) return 'already_played_phase';
  } else {
    if (state.turnPhase !== 'post_move') return 'wrong_phase_need_post';
    if (player.postMoveCardPlayedThisTurn) return 'already_played_phase';
  }

  if (player.mana < card.cost) return 'insufficient_mana';

  if (card.targetSpec.scope === 'hand_card_and_choice') {
    return player.hand.length >= 2 ? null : 'no_valid_targets';
  }

  if (card.effects.some((e) => e.kind === 'reveal_opponent_card')) {
    const enemy = state.players[oppositeColor(color)];
    return enemy.hand.length > enemy.revealedHandIndices.length ? null : 'no_valid_targets';
  }

  if (card.targetSpec.scope === 'none') {
    return null;
  }

  const targets = getValidCardTargets(state, color, card);
  if (card.targetSpec.scope === 'two_ally_pieces' || card.targetSpec.scope === 'two_empty_squares') {
    return targets.length >= 2 ? null : 'no_valid_targets';
  }
  return targets.length > 0 ? null : 'no_valid_targets';
}

export function canPlayCard(state: GameState, color: PlayerColor, cardIndex: number): boolean {
  return getCardUnplayableReason(state, color, cardIndex) === null;
}

// ============================================================================
// GENERIC PIECE EXECUTION (Move, Capture, Aegis, Traps, Blood, Check/Era)
// ============================================================================

function applyKingCheckDrain(
  state: GameState,
  victimColor: PlayerColor,
  attackerColor: PlayerColor,
): { bloodDamage: number; manaGained: number } {
  const victim = state.players[victimColor];
  const attacker = state.players[attackerColor];
  const dmg = GAME_BALANCE.kingCheckBloodDamage;
  victim.hp = Math.max(0, victim.hp - dmg);
  const beforeMana = attacker.mana;
  attacker.mana = Math.min(attacker.maxMana, attacker.mana + GAME_BALANCE.kingCheckManaGain);
  const manaGained = attacker.mana - beforeMana;

  if (victim.hp <= 0 && !state.winner) {
    state.winner = attackerColor;
    state.winReason = 'blood_zero';
    state.status = 'blood_victory';
    pushLog(state, {
      actor: attackerColor,
      type: 'game_over',
      sfxId: 'eclipse_chord',
      summaryPt: `${attacker.displayName} drenou todo o sangue de ${victim.displayName} pelo Xeque (0 PV)!`,
      summaryEn: `${attacker.displayName} drained all Blood HP from ${victim.displayName} via Check (0 HP)!`,
    });
  }
  return { bloodDamage: dmg, manaGained };
}

function finalizePostMoveCheckState(state: GameState, moverColor: PlayerColor): void {
  if (state.winner) return;
  const enemy = oppositeColor(moverColor);
  const inCheck = isKingInCheck(state, enemy);

  if (inCheck) {
    if (state.era === 'crown_era') {
      const canEscape = hasCheckEscapeMove(state, enemy);
      if (!canEscape) {
        // Era da Coroa (Rounds 1..3): Checkmate wins immediately!
        state.players[enemy].hp = 0;
        state.winner = moverColor;
        state.winReason = 'checkmate';
        state.status = 'checkmate';
        pushLog(state, {
          actor: moverColor,
          type: 'game_over',
          sfxId: 'eclipse_chord',
          summaryPt: `XEQUE-MATE na Era da Coroa! ${state.players[moverColor].displayName} venceu!`,
          summaryEn: `CHECKMATE in the Era of the Crown! ${state.players[moverColor].displayName} wins!`,
        });
      } else {
        state.status = 'check';
        pushLog(state, {
          actor: moverColor,
          type: 'check',
          sfxId: 'check_bell',
          summaryPt: `XEQUE no Rei de ${state.players[enemy].displayName}! (Era da Coroa — cuidado com o Xeque-Mate!)`,
          summaryEn: `CHECK on ${state.players[enemy].displayName}'s King! (Era of the Crown — beware Checkmate!)`,
        });
      }
    } else {
      // O Decreto do Sangue (Round 4+): Check drains -2 PV & +1 Mana; movement stays FREE, King can be killed (-15 PV)!
      const res = applyKingCheckDrain(state, enemy, moverColor);
      if (!state.winner) state.status = 'check';
      pushLog(state, {
        actor: moverColor,
        type: 'check',
        sfxId: 'check_bell',
        bloodDamage: res.bloodDamage,
        manaGained: res.manaGained,
        summaryPt: `XEQUE SANGRENTO no Rei de ${state.players[enemy].displayName}! (-${res.bloodDamage} PV · +${res.manaGained} Mana — salve-o ou poderá ser capturado por -15 PV!)`,
        summaryEn: `BLOOD CHECK on ${state.players[enemy].displayName}'s King! (-${res.bloodDamage} HP · +${res.manaGained} Mana — save it or it can be captured for -15 HP!)`,
      });
    }
  } else {
    state.status = 'playing';
  }
}

const PIECE_LOG_NAME_PT: Record<PieceType, string> = {
  pawn: 'Peão',
  knight: 'Cavalo',
  bishop: 'Bispo',
  rook: 'Torre',
  queen: 'Dama',
  king: 'Rei',
};

const PIECE_LOG_NAME_EN: Record<PieceType, string> = {
  pawn: 'Pawn',
  knight: 'Knight',
  bishop: 'Bishop',
  rook: 'Rook',
  queen: 'Queen',
  king: 'King',
};

function executeMovePiece(
  state: GameState,
  from: Pos,
  to: Pos,
  promotion?: PromotionChoice,
): GameState {
  if (state.winner || state.pendingPromotion || state.turnPhase !== 'pre_move') return state;
  const piece = state.board[from.row]?.[from.col];
  if (!piece || piece.color !== state.turn) return state;

  const legalMoves = getLegalMovesForPiece(state, from);
  const chosen = legalMoves.find((m) => posEquals(m.to, to));
  if (!chosen) return state;

  const next = cloneState(state);
  next.eraShiftBanner = false;
  const moving = next.board[from.row][from.col]!;
  const moverOriginalType = moving.type;
  const enemyColor = oppositeColor(moving.color);
  const target = chosen.isEnPassant
    ? next.board[from.row][to.col]
    : next.board[to.row][to.col];

  // Check if target has Aegis shield!
  if (target && target.shieldCharges > 0) {
    target.shieldCharges -= 1;
    next.lastMove = { from, to };
    next.activeBuff = null;
    if (next.players[moving.color].extraMovesRemaining > 0) {
      next.players[moving.color].extraMovesRemaining -= 1;
      next.turnPhase = 'pre_move';
    } else {
      next.turnPhase = 'post_move';
    }
    pushLog(next, {
      actor: moving.color,
      type: 'aegis_block',
      pieceType: moverOriginalType,
      vfxId: 'aegis_dome',
      sfxId: 'aegis_chime',
      targetPos: to,
      fromPos: from,
      summaryPt: `Égide protegeu ${coordToAlgebraic(to)}! ${PIECE_LOG_NAME_PT[moverOriginalType]} recuou para ${coordToAlgebraic(from)}.`,
      summaryEn: `Aegis protected ${coordToAlgebraic(to)}! ${PIECE_LOG_NAME_EN[moverOriginalType]} repelled to ${coordToAlgebraic(from)}.`,
    });
    return next;
  }

  // Handle promotion request if not yet supplied
  if (chosen.isPromotion && !promotion) {
    next.pendingPromotion = { from, to, color: moving.color };
    return next;
  }

  const isSacrificePromotion = chosen.isPromotion && promotion === 'sacrifice_cards';

  // Execute board displacement
  next.board[from.row][from.col] = null;
  if (chosen.isEnPassant) {
    next.board[from.row][to.col] = null;
  }
  moving.hasMoved = true;

  if (isSacrificePromotion) {
    // Pawn is sacrificed on promotion rank -> goes to mover's graveyard and grants 4 random cards OUTSIDE deck!
    next.board[to.row][to.col] = null;
    next.players[moving.color].graveyard.push('pawn');
  } else {
    if (chosen.isPromotion && promotion && promotion !== 'sacrifice_cards') {
      moving.type = promotion;
    }
    next.board[to.row][to.col] = moving;
  }

  // Castling rook move (works in BOTH Era da Coroa and O Decreto do Sangue)
  if (chosen.isCastle === 'kingside') {
    const rook = next.board[from.row][7];
    if (rook) {
      rook.hasMoved = true;
      next.board[from.row][5] = rook;
      next.board[from.row][7] = null;
    }
  } else if (chosen.isCastle === 'queenside') {
    const rook = next.board[from.row][0];
    if (rook) {
      rook.hasMoved = true;
      next.board[from.row][3] = rook;
      next.board[from.row][0] = null;
    }
  }

  // Update En Passant square
  if (!isSacrificePromotion && moving.type === 'pawn' && Math.abs(to.row - from.row) === 2 && from.col === to.col) {
    next.enPassantTarget = { row: (from.row + to.row) / 2, col: from.col };
  } else {
    next.enPassantTarget = null;
  }

  next.lastMove = { from, to };
  const buff = next.activeBuff;

  // Capture handling: Blood -> Mana, King capture (-15 HP in Blood Decree), Cleave, Vampiric Heal, Counter-Shackle, Thorns
  if (target) {
    next.players[enemyColor].graveyard.push(target.type);
    next.players[moving.color].capturesCount += 1;

    const baseDamage = GAME_BALANCE.pieceBloodDamage[target.type];
    const consecratedBonus = moving.consecratedTurns > 0 ? 3 : 0;
    const buffBonusDamage = buff?.bonusBloodDamage ?? 0;
    const totalBloodDamage = baseDamage + consecratedBonus + buffBonusDamage;
    const ratio =
      moving.consecratedTurns > 0
        ? 1.0
        : buff?.overrideBloodRatio ?? GAME_BALANCE.defaultBloodToManaRatio;
    const extraMana = buff?.bonusManaOnCapture ?? 0;

    const { bloodDamage, manaGained } = applyBloodDamageAndMana(
      next,
      enemyColor,
      totalBloodDamage,
      ratio,
      extraMana,
    );

    if (buff?.healOnCapture && !next.winner) {
      const p = next.players[moving.color];
      p.hp = Math.min(p.maxHp, p.hp + buff.healOnCapture);
    }

    if (target.type === 'king') {
      pushLog(next, {
        actor: moving.color,
        type: 'king_captured',
        pieceType: moverOriginalType,
        vfxId: 'blood_harvest',
        sfxId: 'blood_decree_bell',
        fromPos: from,
        targetPos: to,
        bloodDamage,
        manaGained,
        summaryPt: `REI ABATIDO! ${PIECE_LOG_NAME_PT[moverOriginalType]} ${coordToAlgebraic(from)} × Rei ${coordToAlgebraic(to)} (-${bloodDamage} PV · +${manaGained} Mana)!`,
        summaryEn: `KING SLAIN! ${PIECE_LOG_NAME_EN[moverOriginalType]} ${coordToAlgebraic(from)} × King ${coordToAlgebraic(to)} (-${bloodDamage} HP · +${manaGained} Mana)!`,
      });
    } else {
      pushLog(next, {
        actor: moving.color,
        type: 'capture',
        pieceType: moverOriginalType,
        sfxId: 'piece_capture',
        fromPos: from,
        targetPos: to,
        bloodDamage,
        manaGained,
        summaryPt: `${PIECE_LOG_NAME_PT[moverOriginalType]} ${coordToAlgebraic(from)} × ${PIECE_LOG_NAME_PT[target.type]} ${coordToAlgebraic(to)} (-${bloodDamage} PV · +${manaGained} Mana)`,
        summaryEn: `${PIECE_LOG_NAME_EN[moverOriginalType]} ${coordToAlgebraic(from)} × ${PIECE_LOG_NAME_EN[target.type]} ${coordToAlgebraic(to)} (-${bloodDamage} HP · +${manaGained} Mana)`,
      });
    }

    // Counter-Shackle (Mirror Vow)
    if (!isSacrificePromotion && target.counterShackleTurns > 0 && moving.type !== 'king') {
      moving.shackledTurns = Math.max(moving.shackledTurns, target.counterShackleDuration || 2);
      pushLog(next, {
        actor: enemyColor,
        type: 'trap_trigger',
        vfxId: 'iron_maiden',
        sfxId: 'iron_maiden',
        targetPos: to,
        summaryPt: `Voto do Espelho! Peça em ${coordToAlgebraic(to)} trancada na Dama de Ferro.`,
        summaryEn: `Mirror Vow! Piece on ${coordToAlgebraic(to)} locked inside the Iron Maiden.`,
      });
    }

    // Iron Thorns reflection: reflects the exact Blood damage suffered by the captured piece!
    if (target.thornTurns > 0 && bloodDamage > 0 && !next.winner) {
      const ref = applyBloodDamageAndMana(
        next,
        moving.color,
        bloodDamage,
        GAME_BALANCE.defaultBloodToManaRatio,
      );
      pushLog(next, {
        actor: enemyColor,
        type: 'trap_trigger',
        vfxId: 'mirror_shatter',
        sfxId: 'mirror_curse',
        targetPos: to,
        bloodDamage: ref.bloodDamage,
        manaGained: ref.manaGained,
        summaryPt: `Espinhos de Ferro refletiu -${ref.bloodDamage} PV (+${ref.manaGained} Mana)!`,
        summaryEn: `Iron Thorns reflected -${ref.bloodDamage} HP (+${ref.manaGained} Mana)!`,
      });
    }

    // Arc Cleave (Strength card): destroy adjacent enemy pawn(s)
    if (buff?.cleaveTypes && buff.cleaveMax && !next.winner) {
      let cleaved = 0;
      for (const adj of getAdjacentSquares(to, 1)) {
        if (cleaved >= buff.cleaveMax) break;
        const ap = next.board[adj.row][adj.col];
        if (ap && ap.color === enemyColor && ap.type !== 'king' && buff.cleaveTypes.includes(ap.type)) {
          if (ap.shieldCharges > 0) {
            ap.shieldCharges -= 1;
          } else {
            next.board[adj.row][adj.col] = null;
            next.players[enemyColor].graveyard.push(ap.type);
            next.players[moving.color].capturesCount += 1;
            const cleaveRes = applyBloodDamageAndMana(
              next,
              enemyColor,
              GAME_BALANCE.pieceBloodDamage[ap.type],
              GAME_BALANCE.defaultBloodToManaRatio,
            );
            if (ap.thornTurns > 0 && cleaveRes.bloodDamage > 0 && !next.winner) {
              const ref = applyBloodDamageAndMana(
                next,
                moving.color,
                cleaveRes.bloodDamage,
                GAME_BALANCE.defaultBloodToManaRatio,
              );
              pushLog(next, {
                actor: enemyColor,
                type: 'trap_trigger',
                vfxId: 'mirror_shatter',
                sfxId: 'mirror_curse',
                targetPos: adj,
                bloodDamage: ref.bloodDamage,
                manaGained: ref.manaGained,
                summaryPt: `Espinhos de Ferro refletiu -${ref.bloodDamage} PV (+${ref.manaGained} Mana)!`,
                summaryEn: `Iron Thorns reflected -${ref.bloodDamage} HP (+${ref.manaGained} Mana)!`,
              });
            }
          }
          cleaved += 1;
        }
      }
    }
  } else if (chosen.isCastle) {
    const castlePt = chosen.isCastle === 'kingside' ? 'Roque Pequeno (O-O)' : 'Roque Grande (O-O-O)';
    const castleEn = chosen.isCastle === 'kingside' ? 'Kingside Castle (O-O)' : 'Queenside Castle (O-O-O)';
    pushLog(next, {
      actor: moving.color,
      type: 'move',
      pieceType: 'king',
      isCastle: chosen.isCastle,
      sfxId: 'castle_march',
      fromPos: from,
      targetPos: to,
      summaryPt: `${castlePt}: Rei ${coordToAlgebraic(from)} → ${coordToAlgebraic(to)}`,
      summaryEn: `${castleEn}: King ${coordToAlgebraic(from)} → ${coordToAlgebraic(to)}`,
    });
  } else if (!isSacrificePromotion) {
    pushLog(next, {
      actor: moving.color,
      type: 'move',
      pieceType: moverOriginalType,
      sfxId: 'piece_move',
      fromPos: from,
      targetPos: to,
      summaryPt: `${PIECE_LOG_NAME_PT[moverOriginalType]} ${coordToAlgebraic(from)} → ${coordToAlgebraic(to)}`,
      summaryEn: `${PIECE_LOG_NAME_EN[moverOriginalType]} ${coordToAlgebraic(from)} → ${coordToAlgebraic(to)}`,
    });
  }

  // Complete Pawn Sacrifice Promotion (+4 random cards from full catalog, NOT touching deck!)
  if (isSacrificePromotion && !next.winner) {
    const rand = mulberry32(next.seed + next.seq * 31 + 17);
    const count = GAME_BALANCE.pawnSacrificeRandomCards;
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(rand() * ALL_CARD_IDS.length);
      const cardId = ALL_CARD_IDS[idx] ?? ALL_CARD_IDS[0];
      addCardToHandOrBurn(next, moving.color, cardId, i + 10);
    }
    pushLog(next, {
      actor: moving.color,
      type: 'promotion_sacrifice',
      pieceType: 'pawn',
      vfxId: 'candle_vigil',
      sfxId: 'blood_sacrifice',
      fromPos: from,
      targetPos: to,
      summaryPt: `${next.players[moving.color].displayName} sacrificou o Peão em ${coordToAlgebraic(to)} por +${count} cartas aleatórias!`,
      summaryEn: `${next.players[moving.color].displayName} sacrificed the Pawn on ${coordToAlgebraic(to)} for +${count} random cards!`,
    });
  }

  // Trigger Ritual Floor Traps owned by enemy on landing square (if piece stayed on square)
  if (!isSacrificePromotion && !next.winner) {
    const trapIdx = next.ritualTraps.findIndex(
      (t) => t.row === to.row && t.col === to.col && t.owner === enemyColor,
    );
    if (trapIdx >= 0) {
      const trap = next.ritualTraps[trapIdx];
      next.ritualTraps.splice(trapIdx, 1);
      if (trap.trapType === 'shackle' && moving.type !== 'king') {
        moving.shackledTurns = Math.max(moving.shackledTurns, 2);
        pushLog(next, {
          actor: enemyColor,
          type: 'trap_trigger',
          vfxId: 'iron_maiden',
          sfxId: 'iron_maiden',
          targetPos: to,
          summaryPt: `Sigilo dos Grilhões ativou em ${coordToAlgebraic(to)}! Peça presa na Dama de Ferro.`,
          summaryEn: `Sigil of Shackles triggered on ${coordToAlgebraic(to)}! Piece locked in Iron Maiden.`,
        });
      } else if (trap.trapType === 'thorns') {
        const ref = applyBloodDamageAndMana(next, moving.color, 4, GAME_BALANCE.defaultBloodToManaRatio);
        pushLog(next, {
          actor: enemyColor,
          type: 'trap_trigger',
          vfxId: 'crimson_cleave',
          sfxId: 'reaper_slash',
          targetPos: to,
          bloodDamage: ref.bloodDamage,
          manaGained: ref.manaGained,
          summaryPt: `Sigilo de Espinhos drenou -${ref.bloodDamage} PV em ${coordToAlgebraic(to)}!`,
          summaryEn: `Sigil of Iron Thorns drained -${ref.bloodDamage} HP on ${coordToAlgebraic(to)}!`,
        });
      }
    }
  }

  // Clear single-turn buff & transition to post_move (or stay pre_move if player has an Extra Move!)
  next.activeBuff = null;
  moving.consecratedTurns = 0;
  if (next.players[moving.color].extraMovesRemaining > 0 && !next.winner) {
    next.players[moving.color].extraMovesRemaining -= 1;
    next.turnPhase = 'pre_move';
  } else {
    next.turnPhase = 'post_move';
  }

  finalizePostMoveCheckState(next, moving.color);
  return next;
}

// ============================================================================
// GENERIC CARD INTERPRETER (Reads & Executes All 52 Cards via 18 Primitives)
// ============================================================================

function executePlayCard(state: GameState, payload: CardPlayPayload): GameState {
  const color = state.turn;
  const player = state.players[color];
  const cardId = player.hand[payload.cardIndex];
  if (!cardId) return state;
  const card = getCardById(cardId);
  if (!card) return state;
  if (!canPlayCardTiming(state, color, card)) return state;

  const next = cloneState(state);
  next.eraShiftBanner = false;
  const actor = next.players[color];
  const enemyColor = oppositeColor(color);
  const enemy = next.players[enemyColor];

  // Validate special hand-discard card (Pacto das Cinzas)
  if (card.targetSpec.scope === 'hand_card_and_choice') {
    if (
      payload.discardCardIndex === undefined ||
      payload.discardCardIndex === payload.cardIndex ||
      payload.discardCardIndex < 0 ||
      payload.discardCardIndex >= actor.hand.length ||
      !payload.discardChoice
    ) {
      return state;
    }
  }

  // Validate reveal_opponent_card guard
  if (card.effects.some((e) => e.kind === 'reveal_opponent_card')) {
    if (enemy.hand.length <= enemy.revealedHandIndices.length) {
      return state;
    }
  }

  // Validate target when required
  const validTargets = getValidCardTargets(next, color, card);
  if (card.targetSpec.scope !== 'none' && card.targetSpec.scope !== 'hand_card_and_choice') {
    if (!payload.targetPos || !validTargets.some((t) => posEquals(t, payload.targetPos))) {
      return state;
    }
    if (
      card.targetSpec.scope === 'two_ally_pieces' ||
      card.targetSpec.scope === 'ranged_pair' ||
      card.targetSpec.scope === 'ally_and_king_adjacent' ||
      card.targetSpec.scope === 'two_empty_squares'
    ) {
      const secondValid = getValidCardTargets(next, color, card, payload.targetPos);
      if (!payload.secondTargetPos || !secondValid.some((t) => posEquals(t, payload.secondTargetPos))) {
        return state;
      }
    } else if (card.targetSpec.scope === 'graveyard_and_two_squares') {
      // If player provided a second square, verify it is valid and different from first
      if (payload.secondTargetPos) {
        const secondValid = getValidCardTargets(next, color, card, payload.targetPos);
        if (!secondValid.some((t) => posEquals(t, payload.secondTargetPos))) {
          return state;
        }
      }
    }
  }

  // Spend Mana & move card(s) from hand to discard (keeping revealedHandIndices synced!)
  actor.mana -= card.cost;
  if (card.targetSpec.scope === 'hand_card_and_choice' && payload.discardCardIndex !== undefined) {
    const hi = Math.max(payload.cardIndex, payload.discardCardIndex);
    const lo = Math.min(payload.cardIndex, payload.discardCardIndex);
    const removedHi = spliceHandCard(actor, hi);
    const removedLo = spliceHandCard(actor, lo);
    if (removedHi) actor.discard.push(removedHi);
    if (removedLo) actor.discard.push(removedLo);
  } else {
    spliceHandCard(actor, payload.cardIndex);
    actor.discard.push(card.id);
  }
  actor.cardsPlayedCount += 1;
  if (card.timing === 'instant') {
    actor.instantPlayedThisTurn = true;
  } else {
    actor.postMoveCardPlayedThisTurn = true;
  }

  const targetPos = payload.targetPos;
  const secondPos = payload.secondTargetPos;
  const targetPiece = targetPos ? next.board[targetPos.row][targetPos.col] : null;

  const ensureBuff = (pieceId?: string): ActiveTurnBuff => {
    if (!next.activeBuff) {
      next.activeBuff = {
        cardId: card.id,
        pieceId,
        phaseThroughCount: 0,
        extraPatterns: [],
      };
    }
    if (pieceId && !next.activeBuff.pieceId) {
      next.activeBuff.pieceId = pieceId;
    }
    return next.activeBuff;
  };

  // Execute every composable primitive on the card
  for (const eff of card.effects) {
    switch (eff.kind) {
      case 'phase_through': {
        const b = ensureBuff(targetPiece?.id);
        b.phaseThroughCount += eff.count;
        break;
      }
      case 'grant_pattern': {
        if (eff.pattern === 'queen' && targetPiece && targetPiece.type === 'king') {
          targetPiece.queenModeTurns = Math.max(targetPiece.queenModeTurns, eff.durationTurns ?? 2);
        } else {
          const b = ensureBuff(targetPiece?.id);
          b.extraPatterns.push({
            pattern: eff.pattern,
            maxRange: eff.maxRange,
            canCapture: eff.canCapture,
          });
        }
        break;
      }
      case 'swap_allies': {
        if (targetPos && secondPos) {
          const p1 = next.board[targetPos.row][targetPos.col];
          const p2 = next.board[secondPos.row][secondPos.col];
          next.board[targetPos.row][targetPos.col] = p2;
          next.board[secondPos.row][secondPos.col] = p1;
        }
        break;
      }
      case 'teleport_near_king': {
        if (targetPos && targetPiece) {
          const kp = findKingPos(next.board, color);
          if (kp) {
            const dest =
              secondPos && !next.board[secondPos.row][secondPos.col] && !isSquareSealed(next, secondPos.row, secondPos.col)
                ? secondPos
                : getAdjacentSquares(kp, 1).find(
                    (sq) => !next.board[sq.row][sq.col] && !isSquareSealed(next, sq.row, sq.col),
                  );
            if (dest) {
              next.board[targetPos.row][targetPos.col] = null;
              next.board[dest.row][dest.col] = targetPiece;
            }
          }
        }
        break;
      }
      case 'push_enemy': {
        if (targetPos && targetPiece) {
          const backRow = targetPos.row - getForwardDir(enemyColor) * eff.steps;
          if (
            inBounds(backRow, targetPos.col) &&
            !next.board[backRow][targetPos.col] &&
            !isSquareSealed(next, backRow, targetPos.col)
          ) {
            next.board[targetPos.row][targetPos.col] = null;
            next.board[backRow][targetPos.col] = targetPiece;
          }
        }
        break;
      }
      case 'revive_piece': {
        const eligible = getEligibleGraveyardTypes(next, color, eff.allowedTypes);
        const chosenType =
          payload.revivePieceType && eligible.includes(payload.revivePieceType)
            ? payload.revivePieceType
            : eligible[0];
        if (chosenType && targetPos) {
          const countToRevive = eff.count ?? 1;
          let placed = 0;
          const candidateSquares: Pos[] = [targetPos];
          if (countToRevive > 1) {
            if (secondPos && !posEquals(secondPos, targetPos)) {
              candidateSquares.push(secondPos);
            } else {
              for (let c = 0; c < 8; c++) {
                if (c !== targetPos.col && !next.board[targetPos.row][c] && !isSquareSealed(next, targetPos.row, c)) {
                  candidateSquares.push({ row: targetPos.row, col: c });
                }
              }
            }
          }
          for (const sq of candidateSquares) {
            if (placed >= countToRevive) break;
            const idx = actor.graveyard.indexOf(chosenType);
            if (idx < 0) break;
            actor.graveyard.splice(idx, 1);
            const revived = makePiece(chosenType, color, `rev_${next.seq}_${placed}`);
            if (eff.withShield) {
              revived.shieldCharges = 1;
              revived.shieldTurns = 2;
            }
            if (eff.shackledTurns) {
              revived.shackledTurns = eff.shackledTurns;
            }
            next.board[sq.row][sq.col] = revived;
            placed += 1;
          }
          if (eff.healHp) {
            actor.hp = Math.min(actor.maxHp, actor.hp + eff.healHp);
          }
        }
        break;
      }
      case 'summon_piece': {
        if (targetPos) {
          const summoned = makePiece(eff.pieceType, color, `sum_${next.seq}`);
          if (eff.withShield) {
            summoned.shieldCharges = 1;
            summoned.shieldTurns = 2;
          }
          if (eff.shackledTurns) {
            summoned.shackledTurns = eff.shackledTurns;
          }
          next.board[targetPos.row][targetPos.col] = summoned;
        }
        break;
      }
      case 'apply_shield': {
        if (eff.autoSelectBestAndPawn) {
          let bestPiece: Piece | null = null;
          let bestVal = -1;
          let leadPawn: Piece | null = null;
          let bestRankScore = -1;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const p = next.board[r][c];
              if (!p || p.color !== color) continue;
              if (p.type !== 'king') {
                const v = getPieceMaterialValue(p.type);
                if (v > bestVal) {
                  bestVal = v;
                  bestPiece = p;
                }
              }
              if (p.type === 'pawn') {
                const prog = color === 'white' ? 7 - r : r;
                if (prog > bestRankScore) {
                  bestRankScore = prog;
                  leadPawn = p;
                }
              }
            }
          }
          if (bestPiece) {
            bestPiece.shieldCharges = Math.max(bestPiece.shieldCharges, eff.charges);
            bestPiece.shieldTurns = Math.max(bestPiece.shieldTurns, eff.durationRounds);
          }
          if (leadPawn) {
            leadPawn.shieldCharges = Math.max(leadPawn.shieldCharges, eff.charges);
            leadPawn.shieldTurns = Math.max(leadPawn.shieldTurns, eff.durationRounds);
          }
        } else if (targetPiece) {
          targetPiece.shieldCharges = Math.max(targetPiece.shieldCharges, eff.charges);
          targetPiece.shieldTurns = Math.max(targetPiece.shieldTurns, eff.durationRounds);
          if (eff.includeAdjacentPawns && targetPos) {
            for (const adj of getAdjacentSquares(targetPos, 1)) {
              const ap = next.board[adj.row][adj.col];
              if (ap && ap.color === color && ap.type === 'pawn') {
                ap.shieldCharges = Math.max(ap.shieldCharges, eff.charges);
                ap.shieldTurns = Math.max(ap.shieldTurns, eff.durationRounds);
              }
            }
          }
        }
        break;
      }
      case 'apply_counter_shackle': {
        if (targetPiece) {
          targetPiece.counterShackleTurns = Math.max(targetPiece.counterShackleTurns, eff.shieldDuration);
          targetPiece.counterShackleDuration = eff.shackleDuration;
        }
        break;
      }
      case 'apply_thorns': {
        if (targetPiece) {
          targetPiece.thornTurns = Math.max(targetPiece.thornTurns, eff.durationRounds);
          targetPiece.thornDamage = GAME_BALANCE.pieceBloodDamage[targetPiece.type];
        }
        break;
      }
      case 'cleanse_shackles': {
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = next.board[r][c];
            if (p && p.color === color) p.shackledTurns = 0;
          }
        }
        break;
      }
      case 'heal_hp': {
        let heal = eff.amount;
        if (eff.perGraveyardNonPawn) {
          const nonPawns = actor.graveyard.filter((t) => t !== 'pawn').length;
          heal = Math.min(eff.maxAmount ?? 6, nonPawns * eff.amount);
        }
        actor.hp = Math.min(actor.maxHp, actor.hp + heal);
        break;
      }
      case 'direct_blood_damage': {
        applyBloodDamageAndMana(
          next,
          enemyColor,
          eff.damage,
          eff.bloodToManaRatio ?? GAME_BALANCE.defaultBloodToManaRatio,
        );
        if (eff.drainMana) {
          enemy.mana = Math.max(0, enemy.mana - eff.drainMana);
        }
        break;
      }
      case 'cleave_adjacent': {
        const b = ensureBuff(targetPiece?.id);
        b.cleaveTypes = eff.targetTypes;
        b.cleaveMax = eff.maxTargets;
        break;
      }
      case 'ranged_snipe': {
        if (secondPos) {
          const victim = next.board[secondPos.row][secondPos.col];
          if (victim && victim.color === enemyColor && victim.type !== 'king') {
            if (victim.shieldCharges > 0) {
              victim.shieldCharges -= 1;
            } else {
              next.board[secondPos.row][secondPos.col] = null;
              enemy.graveyard.push(victim.type);
              actor.capturesCount += 1;
              const snipeRes = applyBloodDamageAndMana(
                next,
                enemyColor,
                GAME_BALANCE.pieceBloodDamage[victim.type],
                GAME_BALANCE.defaultBloodToManaRatio,
              );
              if (victim.thornTurns > 0 && snipeRes.bloodDamage > 0 && !next.winner) {
                const ref = applyBloodDamageAndMana(
                  next,
                  color,
                  snipeRes.bloodDamage,
                  GAME_BALANCE.defaultBloodToManaRatio,
                );
                pushLog(next, {
                  actor: enemyColor,
                  type: 'trap_trigger',
                  vfxId: 'mirror_shatter',
                  sfxId: 'mirror_curse',
                  targetPos: secondPos,
                  bloodDamage: ref.bloodDamage,
                  manaGained: ref.manaGained,
                  summaryPt: `Espinhos de Ferro refletiu -${ref.bloodDamage} PV (+${ref.manaGained} Mana)!`,
                  summaryEn: `Iron Thorns reflected -${ref.bloodDamage} HP (+${ref.manaGained} Mana)!`,
                });
              }
            }
          }
        }
        break;
      }
      case 'capture_modifiers': {
        const b = ensureBuff(targetPiece?.id);
        if (eff.overrideBloodRatio !== undefined) b.overrideBloodRatio = eff.overrideBloodRatio;
        if (eff.bonusBloodDamage !== undefined) b.bonusBloodDamage = (b.bonusBloodDamage ?? 0) + eff.bonusBloodDamage;
        if (eff.bonusMana !== undefined) b.bonusManaOnCapture = (b.bonusManaOnCapture ?? 0) + eff.bonusMana;
        if (eff.healOnCapture !== undefined) b.healOnCapture = (b.healOnCapture ?? 0) + eff.healOnCapture;
        break;
      }
      case 'economy_shift': {
        if (eff.sacrificeTargetPawn && targetPos && targetPiece && targetPiece.type === 'pawn') {
          next.board[targetPos.row][targetPos.col] = null;
          actor.graveyard.push('pawn');
        }
        if (eff.drainEnemyMana) {
          enemy.mana = Math.max(0, enemy.mana - eff.drainEnemyMana);
        }
        if (eff.manaPerTwoGraveyard) {
          const gain = Math.min(eff.maxManaGain ?? 4, Math.floor(actor.graveyard.length / 2));
          actor.mana = Math.min(actor.maxMana, actor.mana + gain);
        }
        if (eff.gainMana) {
          actor.mana = Math.min(actor.maxMana, actor.mana + eff.gainMana);
        }
        if (eff.nextTurnMana) {
          actor.pendingNextTurnMana += eff.nextTurnMana;
        }
        if (eff.drawCards) {
          drawCardsForPlayer(next, color, eff.drawCards);
        }
        break;
      }
      case 'shackle_target': {
        if (eff.targetHighestValueEnemy) {
          let best: Piece | null = null;
          let bestV = -1;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const p = next.board[r][c];
              if (p && p.color === enemyColor && p.type !== 'king') {
                const v = getPieceMaterialValue(p.type);
                if (v > bestV) {
                  bestV = v;
                  best = p;
                }
              }
            }
          }
          if (best) best.shackledTurns = Math.max(best.shackledTurns, eff.turns);
        } else if (targetPiece && targetPiece.type !== 'king') {
          targetPiece.shackledTurns = Math.max(targetPiece.shackledTurns, eff.turns);
        }
        break;
      }
      case 'seal_square': {
        if (targetPos) {
          next.sealedSquares.push({
            row: targetPos.row,
            col: targetPos.col,
            owner: color,
            turnsRemaining: eff.durationRounds * 2,
            motif: 'ossuary',
          });
          if (eff.includeRightNeighbor && inBounds(targetPos.row, targetPos.col + 1)) {
            const rc = targetPos.col + 1;
            if (!next.board[targetPos.row][rc] && !isSquareSealed(next, targetPos.row, rc)) {
              next.sealedSquares.push({
                row: targetPos.row,
                col: rc,
                owner: color,
                turnsRemaining: eff.durationRounds * 2,
                motif: 'ossuary',
              });
            }
          }
        }
        break;
      }
      case 'plant_ritual_trap': {
        if (targetPos) {
          next.ritualTraps.push({
            id: `trap_${next.seq}_${targetPos.row}_${targetPos.col}`,
            row: targetPos.row,
            col: targetPos.col,
            owner: color,
            trapType: eff.trapType,
            turnsRemaining: eff.durationRounds * 2,
          });
        }
        break;
      }
      case 'schedule_vigil': {
        const eligibleRevive = eff.allowedReviveTypes
          ? getEligibleGraveyardTypes(next, color, eff.allowedReviveTypes)
          : [];
        const chosenRevive =
          payload.revivePieceType && eligibleRevive.includes(payload.revivePieceType)
            ? payload.revivePieceType
            : eligibleRevive[0];
        next.pendingDelayed.push({
          id: `vigil_${next.seq}`,
          kind: 'vigil',
          cardId: card.id,
          owner: color,
          row: targetPos?.row,
          col: targetPos?.col,
          secondRow: secondPos?.row,
          secondCol: secondPos?.col,
          targetPieceId: targetPiece?.id,
          revivePieceType: chosenRevive,
          effectKey: eff.vigilType,
          healHp: eff.healHp,
          bonusMana: eff.bonusMana,
          drawCards: eff.drawCards,
        });
        break;
      }
      case 'schedule_omen': {
        next.pendingDelayed.push({
          id: `omen_${next.seq}`,
          kind: 'omen',
          cardId: card.id,
          owner: color,
          row: targetPos?.row,
          col: targetPos?.col,
          effectKey: eff.omenType,
          radius: eff.radius,
        });
        break;
      }
      case 'discard_and_choose': {
        if (payload.discardChoice === 'heal_hp') {
          actor.hp = Math.min(actor.maxHp, actor.hp + eff.healHp);
        } else if (payload.discardChoice === 'gain_mana') {
          actor.mana = Math.min(actor.maxMana, actor.mana + eff.gainMana);
        } else if (payload.discardChoice === 'extra_move' && eff.extraMove) {
          actor.extraMovesRemaining += 1;
        }
        break;
      }
      case 'reveal_opponent_card': {
        const unrevealed: number[] = [];
        for (let idx = 0; idx < enemy.hand.length; idx++) {
          if (!enemy.revealedHandIndices.includes(idx)) {
            unrevealed.push(idx);
          }
        }
        const rand = mulberry32(next.seed + next.seq * 19 + 3);
        let toReveal = eff.count;
        while (toReveal > 0 && unrevealed.length > 0) {
          const pickIdx = Math.floor(rand() * unrevealed.length);
          const handIdx = unrevealed.splice(pickIdx, 1)[0];
          enemy.revealedHandIndices.push(handIdx);
          toReveal -= 1;
        }
        enemy.revealedHandIndices.sort((a, b) => a - b);
        break;
      }
    }
  }

  // Supreme ★ card global scenario transformation (synced for both players!)
  let sceneChangedTo = undefined;
  if (card.isSupreme && card.sceneId) {
    next.activeScene = {
      sceneId: card.sceneId,
      triggeredByCardId: card.id,
      triggeredBy: color,
      turnsRemaining: GAME_BALANCE.supremeSceneDurationTurns,
    };
    sceneChangedTo = card.sceneId;
  }

  // Ritual secrecy rule: ALL Ritual cards hide identity, artwork, VFX, and target square from opponent!
  const isHiddenRitual = card.timing === 'ritual';

  next.lastCardReveal = {
    id: `rev_${next.seq}`,
    cardId: card.id,
    actor: color,
    targetPos,
    isHiddenRitual,
    timestamp: Date.now(),
  };

  const targetSummaryPt = targetPos
    ? secondPos
      ? ` em ${coordToAlgebraic(targetPos)} → ${coordToAlgebraic(secondPos)}`
      : ` em ${coordToAlgebraic(targetPos)}`
    : '';
  const targetSummaryEn = targetPos
    ? secondPos
      ? ` on ${coordToAlgebraic(targetPos)} → ${coordToAlgebraic(secondPos)}`
      : ` on ${coordToAlgebraic(targetPos)}`
    : '';

  pushLog(next, {
    actor: color,
    type: 'card',
    cardId: card.id,
    vfxId: card.vfxId,
    sfxId: card.sfxId,
    targetPos,
    sceneChangedTo,
    hiddenRitualForOpponent: isHiddenRitual,
    summaryPt: `${actor.displayName} invocou ${card.name['pt-BR']}${targetSummaryPt}.`,
    summaryEn: `${actor.displayName} invoked ${card.name.en}${targetSummaryEn}.`,
  });

  return next;
}

// ============================================================================
// NEXT-TURN VIGIL & OMEN RESOLUTION + PASS TURN & ERA TRANSITION
// ============================================================================

function resolveStartOfTurnDelayedEffects(state: GameState, color: PlayerColor): void {
  const toResolve = state.pendingDelayed.filter((d) => d.owner === color);
  state.pendingDelayed = state.pendingDelayed.filter((d) => d.owner !== color);

  const actor = state.players[color];
  const enemyColor = oppositeColor(color);

  for (const item of toResolve) {
    if (state.winner) break;

    if (item.kind === 'vigil') {
      switch (item.effectKey) {
        case 'pawn_march': {
          const dir = getForwardDir(color);
          const promoRow = color === 'white' ? 0 : 7;
          const rows = color === 'white' ? [1, 2, 3, 4, 5, 6] : [6, 5, 4, 3, 2, 1];
          let marched = 0;
          let shielded = 0;
          for (const r of rows) {
            for (let c = 0; c < 8; c++) {
              const p = state.board[r][c];
              if (p && p.color === color && p.type === 'pawn' && p.shackledTurns === 0) {
                const nr = r + dir;
                const canStep =
                  inBounds(nr, c) && !state.board[nr][c] && !isSquareSealed(state, nr, c);
                let safeStep = false;
                if (canStep) {
                  // Verify moving this pawn won't expose own King to check
                  state.board[nr][c] = p;
                  state.board[r][c] = null;
                  safeStep = !isKingInCheck(state, color);
                  if (!safeStep) {
                    state.board[r][c] = p;
                    state.board[nr][c] = null;
                  }
                }
                if (safeStep) {
                  p.hasMoved = true;
                  if (nr === promoRow) {
                    p.type = 'queen';
                  }
                  marched += 1;
                } else {
                  p.shieldCharges = Math.max(p.shieldCharges, 1);
                  p.shieldTurns = Math.max(p.shieldTurns, 2);
                  shielded += 1;
                }
              }
            }
          }
          pushLog(state, {
            actor: color,
            type: 'vigil_trigger',
            cardId: item.cardId,
            vfxId: 'candle_vigil',
            sfxId: 'star_chime',
            summaryPt: `Vigília da Coroa despertou! ${marched} Peão(ões) avançaram${shielded > 0 ? ` e ${shielded} ganharam Égide` : ''}.`,
            summaryEn: `Vigil of the Crown awakened! ${marched} Pawn(s) marched${shielded > 0 ? ` and ${shielded} gained Aegis` : ''}.`,
          });
          break;
        }
        case 'consecrated_blade': {
          let found: Piece | null = null;
          let foundPos: Pos | undefined;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const p = state.board[r][c];
              if (p && p.id === item.targetPieceId) {
                found = p;
                foundPos = { row: r, col: c };
              }
            }
          }
          if (found) {
            found.shieldCharges = Math.max(found.shieldCharges, 1);
            found.shieldTurns = Math.max(found.shieldTurns, 2);
            found.consecratedTurns = 2;
            pushLog(state, {
              actor: color,
              type: 'vigil_trigger',
              cardId: item.cardId,
              vfxId: 'gold_charge',
              sfxId: 'sword_cleave',
              targetPos: foundPos,
              summaryPt: `Vigília do Carrasco despertou em ${foundPos ? coordToAlgebraic(foundPos) : ''}! Égide + Lâmina Consagrada (+3 PV e 100% Sangue→Mana).`,
              summaryEn: `Executioner Vigil awakened on ${foundPos ? coordToAlgebraic(foundPos) : ''}! Aegis + Consecrated Blade (+3 HP & 100% Blood→Mana).`,
            });
          } else {
            pushLog(state, {
              actor: color,
              type: 'vigil_trigger',
              cardId: item.cardId,
              sfxId: 'card_burn',
              summaryPt: 'Vigília do Carrasco se extinguiu — a peça ungida caiu antes do despertar.',
              summaryEn: 'Executioner Vigil faded — the anointed piece fell before awakening.',
            });
          }
          break;
        }
        case 'center_offering': {
          let holdsCenter = false;
          let centerPos: Pos | undefined;
          for (const r of [3, 4]) {
            for (let c = 0; c < 8; c++) {
              const p = state.board[r][c];
              if (p && p.color === color) {
                holdsCenter = true;
                if (!centerPos) centerPos = { row: r, col: c };
              }
            }
          }
          if (holdsCenter) {
            const gain = item.bonusMana ?? 3;
            actor.mana = Math.min(actor.maxMana, actor.mana + gain);
            drawCardsForPlayer(state, color, item.drawCards ?? 1);
            pushLog(state, {
              actor: color,
              type: 'vigil_trigger',
              cardId: item.cardId,
              vfxId: 'candle_vigil',
              sfxId: 'hourglass_siphon',
              targetPos: centerPos,
              summaryPt: `Vigília da Ampulheta cumprida! +${gain} Mana e +${item.drawCards ?? 1} carta.`,
              summaryEn: `Vigil of the Hourglass fulfilled! +${gain} Mana & +${item.drawCards ?? 1} card.`,
            });
          } else {
            pushLog(state, {
              actor: color,
              type: 'vigil_trigger',
              cardId: item.cardId,
              sfxId: 'card_burn',
              summaryPt: 'Vigília da Ampulheta não se cumpriu (nenhuma peça aliada nas fileiras 4 ou 5).',
              summaryEn: 'Vigil of the Hourglass did not trigger (no allied piece on ranks 4 or 5).',
            });
          }
          break;
        }
        case 'candle_sanctuary': {
          if (item.row !== undefined && item.col !== undefined) {
            const center = { row: item.row, col: item.col };
            let shieldedCount = 0;
            for (const sq of [center, ...getAdjacentSquares(center, 1)]) {
              const p = state.board[sq.row][sq.col];
              if (p && p.color === color) {
                p.shieldCharges = Math.max(p.shieldCharges, 1);
                p.shieldTurns = Math.max(p.shieldTurns, 2);
                shieldedCount += 1;
              }
            }
            const heal = item.healHp ?? 3;
            actor.hp = Math.min(actor.maxHp, actor.hp + heal);
            pushLog(state, {
              actor: color,
              type: 'vigil_trigger',
              cardId: item.cardId,
              vfxId: 'aegis_dome',
              sfxId: 'aegis_chime',
              targetPos: center,
              summaryPt: `O Hierofante despertou em ${coordToAlgebraic(center)}! +${heal} PV e Égide em ${shieldedCount} peça(s).`,
              summaryEn: `The Hierophant awakened on ${coordToAlgebraic(center)}! +${heal} HP & Aegis on ${shieldedCount} piece(s).`,
            });
          }
          break;
        }
        case 'royal_resurrection':
        case 'pale_queen_return': {
          if (item.row !== undefined && item.col !== undefined && item.revivePieceType) {
            // Prefer exact marked square; fall back to nearest empty square on same rank so Vigil still rewards the player
            let spawnPos: Pos | null = null;
            if (!state.board[item.row][item.col] && !isSquareSealed(state, item.row, item.col)) {
              spawnPos = { row: item.row, col: item.col };
            } else {
              for (let dist = 1; dist < 8 && !spawnPos; dist++) {
                for (const dc of [dist, -dist]) {
                  const nc = item.col + dc;
                  if (inBounds(item.row, nc) && !state.board[item.row][nc] && !isSquareSealed(state, item.row, nc)) {
                    spawnPos = { row: item.row, col: nc };
                    break;
                  }
                }
              }
            }
            const gyIdx = actor.graveyard.indexOf(item.revivePieceType);
            if (spawnPos && gyIdx >= 0) {
              actor.graveyard.splice(gyIdx, 1);
              const revived = makePiece(item.revivePieceType, color, `vrev_${state.seq}`);
              if (item.effectKey === 'pale_queen_return') {
                revived.shieldCharges = 1;
                revived.shieldTurns = 2;
              }
              state.board[spawnPos.row][spawnPos.col] = revived;
              if (item.healHp) {
                actor.hp = Math.min(actor.maxHp, actor.hp + item.healHp);
              }
              pushLog(state, {
                actor: color,
                type: 'vigil_trigger',
                cardId: item.cardId,
                vfxId: 'crypt_rise',
                sfxId: 'ossuary_rise',
                targetPos: spawnPos,
                summaryPt: `Vigília despertou! Peça ressuscitou em ${coordToAlgebraic(spawnPos)}${item.healHp ? ` (+${item.healHp} PV)` : ''}.`,
                summaryEn: `Vigil awakened! Piece revived on ${coordToAlgebraic(spawnPos)}${item.healHp ? ` (+${item.healHp} HP)` : ''}.`,
              });
            } else {
              pushLog(state, {
                actor: color,
                type: 'vigil_trigger',
                cardId: item.cardId,
                sfxId: 'card_burn',
                summaryPt: 'Vigília de ressurreição bloqueada — sem casa livre ou peça no ossuário.',
                summaryEn: 'Resurrection Vigil blocked — no open square or piece in graveyard.',
              });
            }
          }
          break;
        }
        case 'reliquary_sentinels': {
          if (item.row !== undefined && item.col !== undefined) {
            const spots: Pos[] = [];
            if (!state.board[item.row][item.col] && !isSquareSealed(state, item.row, item.col)) {
              spots.push({ row: item.row, col: item.col });
            }
            if (
              item.secondRow !== undefined &&
              item.secondCol !== undefined &&
              !(item.secondRow === item.row && item.secondCol === item.col) &&
              !state.board[item.secondRow][item.secondCol] &&
              !isSquareSealed(state, item.secondRow, item.secondCol)
            ) {
              spots.push({ row: item.secondRow, col: item.secondCol });
            }
            // Fallback to adjacent open square if a chosen spot became occupied before waking
            if (spots.length < 2) {
              for (const adj of getAdjacentSquares({ row: item.row, col: item.col }, 1)) {
                if (spots.length >= 2) break;
                if (
                  !state.board[adj.row][adj.col] &&
                  !isSquareSealed(state, adj.row, adj.col) &&
                  !spots.some((s) => s.row === adj.row && s.col === adj.col)
                ) {
                  spots.push(adj);
                }
              }
            }
            let spawned = 0;
            for (const sq of spots) {
              state.board[sq.row][sq.col] = makePiece('pawn', color, `vsum_${state.seq}_${spawned}`);
              spawned += 1;
            }
            pushLog(state, {
              actor: color,
              type: 'vigil_trigger',
              cardId: item.cardId,
              vfxId: 'ink_summon',
              sfxId: 'ossuary_rise',
              targetPos: spots[0] ?? { row: item.row, col: item.col },
              summaryPt: `Sentinelas do Relicário despertaram! ${spawned} novo(s) Peão(ões) invocado(s).`,
              summaryEn: `Reliquary Sentinels awakened! ${spawned} new Pawn(s) summoned.`,
            });
          }
          break;
        }
      }
    } else if (item.kind === 'omen' && item.row !== undefined && item.col !== undefined) {
      const center = { row: item.row, col: item.col };
      if (item.effectKey === 'belfry_collapse') {
        const centerPiece = state.board[center.row][center.col];
        if (centerPiece && centerPiece.color === enemyColor && centerPiece.type !== 'king') {
          if (centerPiece.shieldCharges > 0) {
            centerPiece.shieldCharges -= 1;
          } else {
            state.board[center.row][center.col] = null;
            state.players[enemyColor].graveyard.push(centerPiece.type);
            actor.capturesCount += 1;
            applyBloodDamageAndMana(
              state,
              enemyColor,
              GAME_BALANCE.pieceBloodDamage[centerPiece.type],
              GAME_BALANCE.defaultBloodToManaRatio,
            );
          }
        }
        for (const nb of getCrossNeighbors(center)) {
          const np = state.board[nb.row][nb.col];
          if (np && np.color === enemyColor && np.type !== 'king') {
            np.shackledTurns = Math.max(np.shackledTurns, 1);
          }
        }
        if (!state.board[center.row][center.col]) {
          state.sealedSquares.push({
            row: center.row,
            col: center.col,
            owner: color,
            turnsRemaining: 2,
            motif: 'rubble',
          });
        }
        pushLog(state, {
          actor: color,
          type: 'omen_trigger',
          cardId: item.cardId,
          vfxId: 'belfry_collapse',
          sfxId: 'belfry_crash',
          targetPos: center,
          summaryPt: `Desabamento do Campanário caiu em ${coordToAlgebraic(center)}!`,
          summaryEn: `Belfry Collapse struck ${coordToAlgebraic(center)}!`,
        });
      } else if (item.effectKey === 'midnight_shroud') {
        let shackled = 0;
        for (const sq of [center, ...getAdjacentSquares(center, item.radius ?? 1)]) {
          const ep = state.board[sq.row][sq.col];
          if (ep && ep.color === enemyColor && ep.type !== 'king') {
            ep.shackledTurns = Math.max(ep.shackledTurns, 1);
            shackled += 1;
          }
        }
        pushLog(state, {
          actor: color,
          type: 'omen_trigger',
          cardId: item.cardId,
          vfxId: 'midnight_shroud',
          sfxId: 'iron_maiden',
          targetPos: center,
          summaryPt: `Mortalha da Meia-Noite prendeu ${shackled} peça(s) em grilhões!`,
          summaryEn: `Midnight Shroud shackled ${shackled} enemy piece(s)!`,
        });
      } else if (item.effectKey === 'crimson_harvest') {
        let enemyCount = 0;
        for (const sq of [center, ...getAdjacentSquares(center, item.radius ?? 1)]) {
          const ep = state.board[sq.row][sq.col];
          if (ep && ep.color === enemyColor) enemyCount += 1;
        }
        const dmg = Math.min(8, enemyCount * 2);
        const res = dmg > 0 ? applyBloodDamageAndMana(state, enemyColor, dmg, 0.75) : { bloodDamage: 0, manaGained: 0 };
        pushLog(state, {
          actor: color,
          type: 'omen_trigger',
          cardId: item.cardId,
          vfxId: 'blood_harvest',
          sfxId: 'eclipse_chord',
          targetPos: center,
          bloodDamage: res.bloodDamage,
          manaGained: res.manaGained,
          summaryPt: `Colheita Carmesim drenou -${res.bloodDamage} PV (+${res.manaGained} Mana)!`,
          summaryEn: `Crimson Harvest drained -${res.bloodDamage} HP (+${res.manaGained} Mana)!`,
        });
      }
    }
  }
}

function executeBloodSacrifice(state: GameState, action: BloodSacrificeAction): GameState {
  if (state.winner || state.pendingPromotion) return state;
  const color = state.turn;
  const currentActor = state.players[color];
  if (currentActor.bloodSacrificeUsedThisTurn) return state;

  if (action.kind === 'draw_card') {
    const cost = GAME_BALANCE.bloodSacrificeDrawCost;
    if (currentActor.hp <= cost) return state;
    const next = cloneState(state);
    const actor = next.players[color];
    actor.hp -= cost;
    actor.bloodSacrificeUsedThisTurn = true;
    drawCardsForPlayer(next, color, 1);
    pushLog(next, {
      actor: color,
      type: 'blood_sacrifice',
      vfxId: 'blood_chalice',
      sfxId: 'blood_sacrifice',
      bloodDamage: cost,
      summaryPt: `${actor.displayName} realizou Sacrifício de Sangue (-${cost} PV) e comprou +1 carta.`,
      summaryEn: `${actor.displayName} performed Blood Sacrifice (-${cost} HP) and drew +1 card.`,
    });
    return next;
  }

  // Revive piece from graveyard at 2x Blood cost (King strictly forbidden!)
  if ((action.pieceType as PieceType) === 'king') return state;
  const cost = getBloodSacrificeReviveCost(action.pieceType);
  if (cost === null || currentActor.hp <= cost) return state;
  if (!currentActor.graveyard.includes(action.pieceType)) return state;
  const { row, col } = action.targetPos;
  if (!inBounds(row, col) || state.board[row][col] || isSquareSealed(state, row, col)) {
    return state;
  }

  const next = cloneState(state);
  const actor = next.players[color];
  const gyIdx = actor.graveyard.indexOf(action.pieceType);
  if (gyIdx < 0) return state;
  actor.graveyard.splice(gyIdx, 1);
  actor.hp -= cost;
  actor.bloodSacrificeUsedThisTurn = true;
  next.board[row][col] = makePiece(action.pieceType, color, `bsac_${next.seq}`);

  pushLog(next, {
    actor: color,
    type: 'blood_sacrifice',
    pieceType: action.pieceType,
    targetPos: action.targetPos,
    vfxId: 'crypt_rise',
    sfxId: 'blood_sacrifice',
    bloodDamage: cost,
    summaryPt: `${actor.displayName} sacrificou -${cost} PV e reviveu ${PIECE_LOG_NAME_PT[action.pieceType]} em ${coordToAlgebraic(action.targetPos)}!`,
    summaryEn: `${actor.displayName} sacrificed -${cost} HP and revived ${PIECE_LOG_NAME_EN[action.pieceType]} on ${coordToAlgebraic(action.targetPos)}!`,
  });
  return next;
}

function executePassTurn(state: GameState, reason: 'manual' | 'timeout' = 'manual'): GameState {
  if (state.winner || state.pendingPromotion) return state;

  // Player must move first UNLESS timeout expired OR literally zero legal moves on board (e.g. all shackled)
  if (reason !== 'timeout' && state.turnPhase === 'pre_move') {
    const anyMoves = getAllLegalMovesForColor(state, state.turn);
    if (anyMoves.length > 0) return state;
  }

  const next = cloneState(state);
  const endingColor = next.turn;
  const startingColor = oppositeColor(endingColor);

  if (reason === 'timeout') {
    pushLog(next, {
      actor: endingColor,
      type: 'timeout',
      sfxId: 'check_bell',
      summaryPt: `Tempo esgotado! Turno de ${next.players[endingColor].displayName} encerrado automaticamente.`,
      summaryEn: `Time expired! ${next.players[endingColor].displayName}'s turn ended automatically.`,
    });
  }

  // Blood Decree continuous check bleed: if ending player left their King in check for the turn, drain -2 PV / +1 Mana!
  if (next.era === 'blood_decree' && isKingInCheck(next, endingColor)) {
    const bleed = applyKingCheckDrain(next, endingColor, startingColor);
    pushLog(next, {
      actor: startingColor,
      type: 'royal_bleed',
      vfxId: 'blood_harvest',
      sfxId: 'blood_decree_bell',
      bloodDamage: bleed.bloodDamage,
      manaGained: bleed.manaGained,
      summaryPt: `Sangria do Xeque! Rei de ${next.players[endingColor].displayName} seguiu em xeque (-${bleed.bloodDamage} PV · +${bleed.manaGained} Mana).`,
      summaryEn: `Check Bleed! ${next.players[endingColor].displayName}'s King remained in check (-${bleed.bloodDamage} HP · +${bleed.manaGained} Mana).`,
    });
    if (next.winner) return next;
  }

  // Decrement shackles & queen-mode on the player whose turn just ended
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = next.board[r][c];
      if (!p) continue;
      if (p.color === endingColor) {
        if (p.shackledTurns > 0) p.shackledTurns -= 1;
        if (p.queenModeTurns > 0) p.queenModeTurns -= 1;
        if (p.consecratedTurns > 0) p.consecratedTurns -= 1;
      }
      if (p.color === startingColor) {
        if (p.shieldTurns > 0) {
          p.shieldTurns -= 1;
          if (p.shieldTurns === 0) p.shieldCharges = 0;
        }
        if (p.counterShackleTurns > 0) p.counterShackleTurns -= 1;
        if (p.thornTurns > 0) {
          p.thornTurns -= 1;
          if (p.thornTurns <= 0) p.thornDamage = 0;
        }
      }
    }
  }

  // Tick sealed squares, ritual traps, and Supreme ★ scenario duration
  next.sealedSquares = next.sealedSquares
    .map((s) => ({ ...s, turnsRemaining: s.turnsRemaining - 1 }))
    .filter((s) => s.turnsRemaining > 0);

  next.ritualTraps = next.ritualTraps
    .map((t) => ({ ...t, turnsRemaining: t.turnsRemaining - 1 }))
    .filter((t) => t.turnsRemaining > 0);

  if (next.activeScene.sceneId !== 'candle_hall' && next.activeScene.turnsRemaining > 0) {
    next.activeScene.turnsRemaining -= 1;
    if (next.activeScene.turnsRemaining <= 0) {
      next.activeScene = { sceneId: 'candle_hall', turnsRemaining: 0 };
    }
  }

  // Advance round counter when Black passes to White and switch active turn
  next.eraShiftBanner = false;
  let justEnteredBloodDecree = false;
  if (endingColor === 'black') {
    next.roundNumber += 1;
  }

  // Switch turn BEFORE pushing new-turn events (era_shift, vigil/omen triggers, overdraw burn)
  next.turn = startingColor;
  next.turnIndex = (next.turnIndex ?? 1) + 1;
  next.turnPhase = 'pre_move';
  next.activeBuff = null;
  next.lastBurnEvent = null;

  if (
    endingColor === 'black' &&
    next.era === 'crown_era' &&
    next.roundNumber > GAME_BALANCE.checkmateEraRounds
  ) {
    next.era = 'blood_decree';
    next.eraShiftBanner = true;
    justEnteredBloodDecree = true;
    const openingReserve = getManaReserveForRound(next.roundNumber);
    for (const col of ['white', 'black'] as const) {
      next.players[col].mana = Math.min(
        next.players[col].maxMana,
        GAME_BALANCE.bloodDecreeOpeningMana,
      );
      next.players[col].manaReserve = openingReserve;
    }
    pushLog(next, {
      actor: startingColor,
      type: 'era_shift',
      sfxId: 'blood_decree_bell',
      summaryPt: `O DECRETO DO SANGUE começou (Rodada ${next.roundNumber})! Cartas liberadas com 6 de Mana · Rei vulnerável (-15 PV) · vença zerando 45 PV!`,
      summaryEn: `THE BLOOD DECREE has begun (Round ${next.roundNumber})! Cards unlocked with 6 Mana · King vulnerable (-15 HP) · win by draining 45 HP!`,
    });
  }

  const incoming = next.players[startingColor];
  incoming.instantPlayedThisTurn = false;
  incoming.postMoveCardPlayedThisTurn = false;
  incoming.bloodSacrificeUsedThisTurn = false;
  incoming.extraMovesRemaining = 0;

  // 1) Resolve pending Vigils (ally) & Omens (enemy) owned by starting player
  resolveStartOfTurnDelayedEffects(next, startingColor);
  if (next.winner) return next;

  // 2) Hearthstone-style Mana Reserve delivery (R1–3 = 0, R4 opening = 6 already granted, R5+ = manaReserve)
  const reserve = getManaReserveForRound(next.roundNumber);
  incoming.manaReserve = reserve;
  if (next.era === 'blood_decree') {
    const isRound4OpeningTurn =
      next.roundNumber === GAME_BALANCE.checkmateEraRounds + 1;
    if (justEnteredBloodDecree || isRound4OpeningTurn) {
      // Round 4 opening turn already granted 6 opening Mana; only apply any bonus nextTurnMana
      incoming.mana = Math.min(incoming.maxMana, incoming.mana + incoming.pendingNextTurnMana);
    } else {
      incoming.mana = Math.min(
        incoming.maxMana,
        incoming.mana + reserve + incoming.pendingNextTurnMana,
      );
    }
  }
  incoming.pendingNextTurnMana = 0;

  // 3) Draw 1 card (symmetric: R1=1 card each, R2=2, R3=3, R4=4, R5+=+1/turn)
  const isBlackRound1Opening = next.roundNumber === 1 && startingColor === 'black';
  if (!isBlackRound1Opening) {
    drawCardsForPlayer(next, startingColor, GAME_BALANCE.drawCardsPerTurn);
  }

  // Update check status for the incoming player (warning only — never locks movement!)
  if (!next.winner) {
    next.status = isKingInCheck(next, startingColor) ? 'check' : 'playing';
  }

  // If incoming player has zero legal moves (e.g. every piece shackled), allow post_move / pass
  const incomingMoves = getAllLegalMovesForColor(next, startingColor);
  if (incomingMoves.length === 0) {
    next.turnPhase = 'post_move';
  }

  return next;
}

function executeSandboxMutate(state: GameState, mutation: SandboxMutation): GameState {
  if (state.mode !== 'sandbox') return state;
  const next = cloneState(state);

  switch (mutation.kind) {
    case 'set_era': {
      next.era = mutation.era;
      next.roundNumber =
        mutation.roundNumber ??
        (mutation.era === 'crown_era' ? 1 : GAME_BALANCE.checkmateEraRounds + 1);
      const res = getManaReserveForRound(next.roundNumber);
      next.players.white.manaReserve = res;
      next.players.black.manaReserve = res;
      if (mutation.era === 'blood_decree') {
        next.players.white.mana = Math.max(next.players.white.mana, GAME_BALANCE.bloodDecreeOpeningMana);
        next.players.black.mana = Math.max(next.players.black.mana, GAME_BALANCE.bloodDecreeOpeningMana);
      } else {
        next.players.white.mana = 0;
        next.players.black.mana = 0;
      }
      next.winner = null;
      next.winReason = null;
      next.status = isKingInCheck(next, next.turn) ? 'check' : 'playing';
      break;
    }
    case 'set_hp': {
      const p = next.players[mutation.color];
      p.hp = Math.max(1, Math.min(p.maxHp, Math.round(mutation.hp)));
      next.winner = null;
      next.winReason = null;
      next.status = isKingInCheck(next, next.turn) ? 'check' : 'playing';
      break;
    }
    case 'set_mana': {
      const p = next.players[mutation.color];
      if (mutation.maxMana !== undefined) {
        p.maxMana = Math.max(1, Math.min(10, Math.round(mutation.maxMana)));
      }
      p.mana = Math.max(0, Math.min(p.maxMana, Math.round(mutation.mana)));
      break;
    }
    case 'add_card': {
      if (getCardById(mutation.cardId)) {
        const p = next.players[mutation.color];
        if (p.hand.length >= GAME_BALANCE.maxHandSize) {
          spliceHandCard(p, 0);
        }
        p.hand.push(mutation.cardId);
      }
      break;
    }
    case 'clear_hand': {
      next.players[mutation.color].hand = [];
      next.players[mutation.color].revealedHandIndices = [];
      break;
    }
    case 'place_piece': {
      if (inBounds(mutation.pos.row, mutation.pos.col)) {
        next.board[mutation.pos.row][mutation.pos.col] = makePiece(
          mutation.pieceType,
          mutation.color,
          `sb_${next.seq}`,
        );
        next.status = isKingInCheck(next, next.turn) ? 'check' : 'playing';
      }
      break;
    }
    case 'remove_piece': {
      if (inBounds(mutation.pos.row, mutation.pos.col)) {
        const existing = next.board[mutation.pos.row][mutation.pos.col];
        if (existing) {
          next.players[existing.color].graveyard.push(existing.type);
          next.board[mutation.pos.row][mutation.pos.col] = null;
          next.status = isKingInCheck(next, next.turn) ? 'check' : 'playing';
        }
      }
      break;
    }
    case 'teleport_piece': {
      if (
        inBounds(mutation.from.row, mutation.from.col) &&
        inBounds(mutation.to.row, mutation.to.col) &&
        !posEquals(mutation.from, mutation.to)
      ) {
        const moving = next.board[mutation.from.row][mutation.from.col];
        if (moving) {
          const captured = next.board[mutation.to.row][mutation.to.col];
          if (captured) {
            next.players[captured.color].graveyard.push(captured.type);
          }
          next.board[mutation.from.row][mutation.from.col] = null;
          next.board[mutation.to.row][mutation.to.col] = moving;
          next.lastMove = { from: mutation.from, to: mutation.to };
          next.status = isKingInCheck(next, next.turn) ? 'check' : 'playing';
        }
      }
      break;
    }
    case 'add_graveyard': {
      next.players[mutation.color].graveyard.push(mutation.pieceType);
      break;
    }
    case 'apply_piece_effect': {
      if (inBounds(mutation.pos.row, mutation.pos.col)) {
        const p = next.board[mutation.pos.row][mutation.pos.col];
        if (p) {
          if (mutation.effect === 'aegis') {
            p.shieldCharges = Math.max(1, p.shieldCharges + 1);
            p.shieldTurns = Math.max(2, p.shieldTurns);
          } else if (mutation.effect === 'iron_maiden') {
            p.shackledTurns = Math.max(2, p.shackledTurns);
          } else if (mutation.effect === 'thorns') {
            p.thornTurns = Math.max(2, p.thornTurns);
            p.thornDamage = GAME_BALANCE.pieceBloodDamage[p.type];
          } else if (mutation.effect === 'clear') {
            p.shieldCharges = 0;
            p.shieldTurns = 0;
            p.shackledTurns = 0;
            p.thornTurns = 0;
            p.thornDamage = 0;
            p.counterShackleTurns = 0;
            p.queenModeTurns = 0;
            p.consecratedTurns = 0;
          }
        }
      }
      break;
    }
    case 'force_turn': {
      if (mutation.color !== next.turn) {
        next.turnIndex = (next.turnIndex ?? 1) + 1;
      }
      next.turn = mutation.color;
      next.turnPhase = mutation.phase ?? 'pre_move';
      next.players[mutation.color].instantPlayedThisTurn = false;
      next.players[mutation.color].postMoveCardPlayedThisTurn = false;
      next.players[mutation.color].bloodSacrificeUsedThisTurn = false;
      break;
    }
    case 'skip_turn': {
      return executePassTurn(next, 'timeout');
    }
    case 'reset_board': {
      return createInitialGameState({
        mode: 'sandbox',
        whiteName: next.players.white.displayName,
        blackName: next.players.black.displayName,
        seed: next.seed + 11,
      });
    }
  }

  next.seq += 1;
  return next;
}

// ============================================================================
// SINGLE UNIFIED DISPATCHER (Used by UI, Tactical AI, Local, Sandbox & P2P!)
// ============================================================================

export function dispatchGameAction(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'MOVE_PIECE':
      return executeMovePiece(state, action.from, action.to, action.promotion);
    case 'PROMOTE_PAWN': {
      if (!state.pendingPromotion) return state;
      const { from, to } = state.pendingPromotion;
      const cleared = cloneState(state);
      cleared.pendingPromotion = null;
      return executeMovePiece(cleared, from, to, action.pieceType);
    }
    case 'PLAY_CARD':
      return executePlayCard(state, action.payload);
    case 'BLOOD_SACRIFICE':
      return executeBloodSacrifice(state, action);
    case 'PASS_TURN':
      return executePassTurn(state, action.reason);
    case 'SANDBOX_MUTATE':
      return executeSandboxMutate(state, action.mutation);
  }
}
