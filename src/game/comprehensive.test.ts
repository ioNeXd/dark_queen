/**
 * Comprehensive Unit Test Suite for DARK QUEEN.
 * Covers EVERY function, validation, balance formula, official chess castling,
 * Era da Coroa R1–3 -> Round 4 Blood Decree transition, Hearthstone Mana Reserve,
 * King in Check (-2 PV / +1 Mana) & King capture (-15 PV), Pawn Promotion 5th choice,
 * Blood Sacrifice 1x/turn, Deck Validator & Anti-Spoiler Deck Viewer, Reusable Piece Inspector,
 * ALL 54 CARDS end-to-end execution, Ritual Secrecy, Timeout, Sandbox God-Mode, and AI/Bot Takeover.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOOD_SACRIFICE_DRAW_HP_COST,
  GAME_BALANCE,
  getBloodSacrificeReviveCost,
  getManaReserveForRound,
  getPieceKillReward,
  TURN_TIMER_SECONDS,
} from '../config/balance';
import { ALL_CARD_IDS, CARD_CATALOG, getCardById } from '../data/cards';
import {
  CARD_CATEGORY_DEFINITIONS,
  CORE_EFFECT_LIST,
  extractMentionedEffectIds,
  inspectPieceAt,
} from '../data/effectsRegistry';
import { chooseBotAction } from './ai';
import { getSortedDeckPreview, validateDeckCardIds } from './deckValidation';
import { groupHistoryByTurn } from './history';
import {
  canPlayCard,
  coordToAlgebraic,
  createInitialGameState,
  dispatchGameAction,
  findKingPos,
  getAllLegalMovesForColor,
  getCardUnplayableReason,
  getEligibleGraveyardTypes,
  getLegalMovesForPiece,
  getValidCardTargets,
  isKingInCheck,
  oppositeColor,
} from './engine';
import type { GameState, Piece, PieceType, PlayerColor } from './types';

function makePiece(type: PieceType, color: PlayerColor, id: string, hasMoved = false): Piece {
  return {
    id,
    type,
    color,
    hasMoved,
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

function emptyBoard(): (Piece | null)[][] {
  return Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => null));
}

function makeBloodDecree(seed = 1): GameState {
  const s = createInitialGameState({ mode: 'local', seed });
  s.era = 'blood_decree';
  s.roundNumber = 4;
  s.players.white.mana = 10;
  s.players.black.mana = 10;
  s.players.white.manaReserve = getManaReserveForRound(4);
  s.players.black.manaReserve = getManaReserveForRound(4);
  return s;
}

// ============================================================================
// 1. BALANCE, PIECE VALUES, MANA RESERVE & VALIDATIONS
// ============================================================================

test('Balance config: Queen=8 (+4), King=15 (+7), Blood Sacrifice 2x (King forbidden), Turn Timer 200s', () => {
  assert.deepEqual(getPieceKillReward('pawn'), { bloodDamage: 2, manaGain: 1 });
  assert.deepEqual(getPieceKillReward('knight'), { bloodDamage: 4, manaGain: 2 });
  assert.deepEqual(getPieceKillReward('bishop'), { bloodDamage: 4, manaGain: 2 });
  assert.deepEqual(getPieceKillReward('rook'), { bloodDamage: 6, manaGain: 3 });
  assert.deepEqual(getPieceKillReward('queen'), { bloodDamage: 8, manaGain: 4 });
  assert.deepEqual(getPieceKillReward('king'), { bloodDamage: 15, manaGain: 7 });

  assert.equal(BLOOD_SACRIFICE_DRAW_HP_COST, 2);
  assert.equal(TURN_TIMER_SECONDS, 200);
  assert.equal(getBloodSacrificeReviveCost('pawn'), 4);
  assert.equal(getBloodSacrificeReviveCost('knight'), 8);
  assert.equal(getBloodSacrificeReviveCost('bishop'), 8);
  assert.equal(getBloodSacrificeReviveCost('rook'), 12);
  assert.equal(getBloodSacrificeReviveCost('queen'), 16);
  assert.equal(getBloodSacrificeReviveCost('king'), null);
});

test('Hearthstone Mana Reserve scaling: R1-3=0, R4-5=2, R6-7=3, R8-9=4, ..., max 10', () => {
  assert.equal(getManaReserveForRound(1), 0);
  assert.equal(getManaReserveForRound(2), 0);
  assert.equal(getManaReserveForRound(3), 0);
  assert.equal(getManaReserveForRound(4), 2);
  assert.equal(getManaReserveForRound(5), 2);
  assert.equal(getManaReserveForRound(6), 3);
  assert.equal(getManaReserveForRound(7), 3);
  assert.equal(getManaReserveForRound(8), 4);
  assert.equal(getManaReserveForRound(9), 4);
  assert.equal(getManaReserveForRound(10), 5);
  assert.equal(getManaReserveForRound(20), 10);
  assert.equal(getManaReserveForRound(30), 10);
});

test('Deck validation rules: 30-54 cards, max 2 standard, max 1 Supreme ★, rejects invalid IDs', () => {
  // Valid full 54-card deck
  assert.equal(validateDeckCardIds(ALL_CARD_IDS).valid, true);

  // Too small (< 30)
  const tooSmall = validateDeckCardIds(ALL_CARD_IDS.slice(0, 29));
  assert.equal(tooSmall.valid, false);
  assert.equal(tooSmall.reason, 'too_few');

  // Too large (> 54)
  const standardCard = CARD_CATALOG.find((c) => !c.isSupreme)!;
  const tooLarge = validateDeckCardIds([...ALL_CARD_IDS, standardCard.id]);
  assert.equal(tooLarge.valid, false);
  assert.equal(tooLarge.reason, 'too_many');

  // > 2 copies of standard card
  const dupStandard = [...ALL_CARD_IDS.slice(0, 28), standardCard.id, standardCard.id, standardCard.id];
  const dupStdRes = validateDeckCardIds(dupStandard);
  assert.equal(dupStdRes.valid, false);
  assert.equal(dupStdRes.reason, 'too_many_copies');

  // > 1 copy of Supreme ★ card
  const supremeCard = CARD_CATALOG.find((c) => c.isSupreme)!;
  const dupSupreme = [...ALL_CARD_IDS.slice(0, 29), supremeCard.id, supremeCard.id];
  const dupSupRes = validateDeckCardIds(dupSupreme);
  assert.equal(dupSupRes.valid, false);
  assert.equal(dupSupRes.reason, 'too_many_supreme');

  // Unknown ID
  const unknownRes = validateDeckCardIds([...ALL_CARD_IDS.slice(0, 29), 'not_a_real_card']);
  assert.equal(unknownRes.valid, false);
  assert.equal(unknownRes.reason, 'unknown_card');
});

test('Anti-spoiler Deck Viewer sorting: sorts strictly by Cost -> Name regardless of draw order', () => {
  const highCost = CARD_CATALOG.find((c) => c.cost >= 6)!;
  const lowCost = CARD_CATALOG.find((c) => c.cost <= 1)!;
  const midCost = CARD_CATALOG.find((c) => c.cost === 3)!;
  const preview = getSortedDeckPreview([highCost.id, midCost.id, lowCost.id, lowCost.id], 'pt-BR');
  assert.equal(preview[0].card.id, lowCost.id);
  assert.equal(preview[0].count, 2);
  assert.equal(preview[preview.length - 1].card.id, highCost.id);
});

test('Glossary & Reusable Piece Inspector: shows kill rewards & active effects while hiding enemy secret Rituals', () => {
  assert.equal(Object.keys(CARD_CATEGORY_DEFINITIONS).length, 4);
  assert.ok(CORE_EFFECT_LIST.some((e) => e.id === 'iron_maiden'));
  assert.ok(CORE_EFFECT_LIST.some((e) => e.id === 'aegis'));
  assert.ok(CORE_EFFECT_LIST.some((e) => e.id === 'candle'));

  const mentioned = extractMentionedEffectIds('Aplica Égide e Dama de Ferro na peça alvo.');
  assert.ok(mentioned.includes('aegis'));
  assert.ok(mentioned.includes('iron_maiden'));

  const state = makeBloodDecree(5);
  const wQueen = state.board[7][3]!;
  wQueen.shieldCharges = 1;
  wQueen.shieldTurns = 2;
  wQueen.shackledTurns = 2;
  // Place a hidden BLACK ritual trap on White's queen square (enemy trap!) and a pending WHITE Candle vigil
  state.ritualTraps.push({
    id: 'trap_1',
    row: 7,
    col: 3,
    owner: 'black',
    trapType: 'thorns',
    turnsRemaining: 3,
  });
  state.pendingDelayed.push({
    id: 'vigil_candle_1',
    owner: 'white',
    kind: 'vigil',
    effectKey: 'pawn_march',
    cardId: 'vigil_crown_march',
  });

  const whiteView = inspectPieceAt(state, { row: 7, col: 3 }, 'white', 'pt-BR');
  assert.ok(whiteView);
  assert.equal(whiteView.bloodReward, 8);
  assert.equal(whiteView.manaReward, 4);
  assert.ok(whiteView.activeEffects.some((e) => e.id === 'aegis'));
  assert.ok(whiteView.activeEffects.some((e) => e.id === 'iron_maiden'));
  assert.equal(
    whiteView.activeEffects.length,
    2,
    'Hidden enemy floor trap MUST NOT leak into piece inspection effects',
  );

  // Inspect White pawn on a2 (6,0): owner White sees Candle vigil, opponent Black MUST NOT see hidden vigil
  const whitePawnOwnerView = inspectPieceAt(state, { row: 6, col: 0 }, 'white', 'pt-BR');
  assert.ok(whitePawnOwnerView?.activeEffects.some((e) => e.id === 'candle'));
  const whitePawnEnemyView = inspectPieceAt(state, { row: 6, col: 0 }, 'black', 'pt-BR');
  assert.ok(
    !whitePawnEnemyView?.activeEffects.some((e) => e.id === 'candle'),
    'Opponent MUST NOT see White pending Candle vigil',
  );
});

// ============================================================================
// 2. ERA DA COROA (R1-R3) -> O DECRETO DE SANGUE (R4+) PROGRESSION
// ============================================================================

test('Era da Coroa R1-R3 accumulates 1, 2, 3 locked/dimmed cards (0 Mana) then R4 unlocks 4 cards + 6 Mana', () => {
  let s = createInitialGameState({ mode: 'local', seed: 123 });
  assert.equal(s.era, 'crown_era');
  assert.equal(s.roundNumber, 1);
  assert.equal(s.players.white.hand.length, 1);
  assert.equal(s.players.black.hand.length, 1);
  assert.equal(s.players.white.mana, 0);
  assert.equal(getCardUnplayableReason(s, 'white', 0), 'crown_era');
  assert.equal(canPlayCard(s, 'white', 0), false);

  const stepRound = (wFrom: [number, number], wTo: [number, number], bFrom: [number, number], bTo: [number, number]) => {
    s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: wFrom[0], col: wFrom[1] }, to: { row: wTo[0], col: wTo[1] } });
    s = dispatchGameAction(s, { type: 'PASS_TURN' });
    s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: bFrom[0], col: bFrom[1] }, to: { row: bTo[0], col: bTo[1] } });
    s = dispatchGameAction(s, { type: 'PASS_TURN' });
  };

  // Finish Round 1 -> enter Round 2
  stepRound([6, 0], [5, 0], [1, 0], [2, 0]);
  assert.equal(s.roundNumber, 2);
  assert.equal(s.era, 'crown_era');
  assert.equal(s.players.white.hand.length, 2);
  assert.equal(s.players.white.mana, 0);
  assert.equal(getCardUnplayableReason(s, 'white', 0), 'crown_era');

  // Finish Round 2 -> enter Round 3
  stepRound([6, 1], [5, 1], [1, 1], [2, 1]);
  assert.equal(s.roundNumber, 3);
  assert.equal(s.era, 'crown_era');
  assert.equal(s.players.white.hand.length, 3);
  assert.equal(s.players.black.hand.length, 2); // Black draws 3rd on Black R3 start

  // Finish Round 3 -> enter Round 4 (BLOOD DECREE!)
  stepRound([6, 2], [5, 2], [1, 2], [2, 2]);
  assert.equal(s.roundNumber, 4);
  assert.equal(s.era, 'blood_decree');
  assert.equal(s.players.white.hand.length, 4, 'White starts Round 4 with 4 cards');
  assert.equal(s.players.white.mana, 6, 'White enters Blood Decree with 6 opening Mana');
  assert.equal(s.players.black.mana, 6, 'Black enters Blood Decree with 6 opening Mana');
  assert.equal(s.players.white.manaReserve, 2);

  // Move White & pass -> Black Round 4 gets 4th card and keeps 6 opening Mana (not double-granted)
  s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 6, col: 3 }, to: { row: 5, col: 3 } });
  s = dispatchGameAction(s, { type: 'PASS_TURN' });
  assert.equal(s.players.black.hand.length, 4, 'Black starts Round 4 with 4 cards');
  assert.equal(s.players.black.mana, 6);

  // Black finishes Round 4 -> Round 5 delivers +2 Mana Reserve to White (capped at 10)
  s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 1, col: 3 }, to: { row: 2, col: 3 } });
  s = dispatchGameAction(s, { type: 'PASS_TURN' });
  assert.equal(s.roundNumber, 5);
  assert.equal(s.players.white.mana, 8);
});

// ============================================================================
// 3. OFFICIAL CASTLING (O-O & O-O-O) IN BOTH ERAS
// ============================================================================

test('Official Castling (O-O & O-O-O) works in BOTH Era da Coroa and Blood Decree, and respects chess legality', () => {
  for (const era of ['crown_era', 'blood_decree'] as const) {
    let s = createInitialGameState({ mode: 'local', seed: 11 });
    s.era = era;
    s.roundNumber = era === 'crown_era' ? 1 : 4;
    // Clear f1, g1 (kingside) and b1, c1, d1 (queenside)
    s.board[7][5] = null;
    s.board[7][6] = null;
    s.board[7][1] = null;
    s.board[7][2] = null;
    s.board[7][3] = null;

    const moves = getLegalMovesForPiece(s, { row: 7, col: 4 });
    const ks = moves.find((m) => m.to.row === 7 && m.to.col === 6);
    const qs = moves.find((m) => m.to.row === 7 && m.to.col === 2);
    assert.equal(ks?.isCastle, 'kingside', `Kingside castling must be legal in ${era}`);
    assert.equal(qs?.isCastle, 'queenside', `Queenside castling must be legal in ${era}`);

    // Execute kingside castle O-O
    const afterKS = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 7, col: 4 }, to: { row: 7, col: 6 } });
    assert.equal(afterKS.board[7][6]?.type, 'king');
    assert.equal(afterKS.board[7][5]?.type, 'rook');
    assert.equal(afterKS.board[7][4], null);
    assert.equal(afterKS.board[7][7], null);

    // Execute queenside castle O-O-O
    const afterQS = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 7, col: 4 }, to: { row: 7, col: 2 } });
    assert.equal(afterQS.board[7][2]?.type, 'king');
    assert.equal(afterQS.board[7][3]?.type, 'rook');
    assert.equal(afterQS.board[7][4], null);
    assert.equal(afterQS.board[7][0], null);
  }

  // Illegal castling cases: passing through attacked square OR King in check OR King moved
  const blocked = createInitialGameState({ mode: 'local', seed: 12 });
  blocked.board = emptyBoard();
  blocked.board[7][4] = makePiece('king', 'white', 'wk', false);
  blocked.board[7][7] = makePiece('rook', 'white', 'wr', false);
  blocked.board[0][4] = makePiece('king', 'black', 'bk', false);
  // Black rook attacking f1 (7,5)
  blocked.board[2][5] = makePiece('rook', 'black', 'br', true);
  assert.ok(
    !getLegalMovesForPiece(blocked, { row: 7, col: 4 }).some((m) => m.isCastle === 'kingside'),
    'Cannot castle through an attacked square',
  );
  // Move black rook to attack e1 (King in check)
  blocked.board[2][5] = null;
  blocked.board[2][4] = makePiece('rook', 'black', 'br', true);
  assert.ok(
    !getLegalMovesForPiece(blocked, { row: 7, col: 4 }).some((m) => m.isCastle === 'kingside'),
    'Cannot castle while in check',
  );
  // Remove attacker but mark King hasMoved=true
  blocked.board[2][4] = null;
  blocked.board[7][4]!.hasMoved = true;
  assert.ok(
    !getLegalMovesForPiece(blocked, { row: 7, col: 4 }).some((m) => m.isCastle === 'kingside'),
    'Cannot castle after King has moved',
  );
});

// ============================================================================
// 4. KING IN CHECK DRAIN (-2 PV / +1 MANA) & KING CAPTURE (-15 PV) IN BLOOD DECREE
// ============================================================================

test('Blood Decree: King in Check drains -2 PV / +1 Mana on check & each unsaved turn; capturing King deals -15 PV & continues match', () => {
  let s = makeBloodDecree(77);
  s.board = emptyBoard();
  s.board[7][4] = makePiece('king', 'white', 'wk', true);
  s.board[4][3] = makePiece('rook', 'white', 'wr', true);
  s.board[0][4] = makePiece('king', 'black', 'bk', true);
  s.board[1][0] = makePiece('pawn', 'black', 'bp', false);
  s.players.white.mana = 2;
  s.players.black.hp = 45;

  // White rook d4 -> e4 gives check to Black King on e8!
  s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 4, col: 3 }, to: { row: 4, col: 4 } });
  assert.equal(isKingInCheck(s, 'black'), true);
  assert.equal(s.players.black.hp, 43, 'Checking King immediately drains -2 PV');
  assert.equal(s.players.white.mana, 3, 'Checking King immediately grants +1 Mana');

  // White passes -> Black ignores check and moves pawn a7 -> a6 (free movement!) -> passes turn
  s = dispatchGameAction(s, { type: 'PASS_TURN' });
  s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 1, col: 0 }, to: { row: 2, col: 0 } });
  s = dispatchGameAction(s, { type: 'PASS_TURN' });
  assert.equal(s.players.black.hp, 41, 'Leaving King in check drains another -2 PV on turn end');

  // Now White Rook e4 captures the unsaved Black King on e8!
  const rookMoves = getLegalMovesForPiece(s, { row: 4, col: 4 });
  assert.ok(rookMoves.some((m) => m.to.row === 0 && m.to.col === 4), 'Capturing exposed King must be legal in Blood Decree');

  const hpBeforeKingKill = s.players.black.hp;
  s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 4, col: 4 }, to: { row: 0, col: 4 } });
  assert.equal(s.players.black.hp, hpBeforeKingKill - 15, 'Capturing King deals -15 PV');
  assert.equal(findKingPos(s.board, 'black'), null, 'Slain King is removed from board');
  assert.ok(s.players.black.graveyard.includes('king'), 'Slain King enters graveyard');
  assert.equal(s.winner, null, 'Match continues as long as Black still has HP > 0');
});

// ============================================================================
// 5. PAWN PROMOTION 5TH OPTION (+4 RANDOM CARDS OUTSIDE DECK)
// ============================================================================

test('Pawn Promotion 5th choice: sacrifice promoted Pawn for +4 random cards WITHOUT consuming deck', () => {
  let s = makeBloodDecree(44);
  s.board = emptyBoard();
  s.board[7][4] = makePiece('king', 'white', 'wk', true);
  s.board[0][4] = makePiece('king', 'black', 'bk', true);
  s.board[1][0] = makePiece('pawn', 'white', 'wp', true);
  s.players.white.hand = ['ash_pact_discard'];
  const deckBefore = s.players.white.deck.length;

  // Move pawn a7 -> a8 triggers pendingPromotion
  s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 1, col: 0 }, to: { row: 0, col: 0 } });
  assert.ok(s.pendingPromotion);

  // Choose 5th option: sacrifice_cards
  s = dispatchGameAction(s, { type: 'PROMOTE_PAWN', pieceType: 'sacrifice_cards' });
  assert.equal(s.pendingPromotion, null);
  assert.equal(s.board[0][0], null, 'Sacrificed Pawn does not remain on board');
  assert.ok(s.players.white.graveyard.includes('pawn'), 'Sacrificed Pawn goes to graveyard');
  assert.equal(s.players.white.hand.length, 5, 'Gained +4 random cards in hand');
  assert.equal(s.players.white.deck.length, deckBefore, 'Deck was NOT consumed by the +4 random cards');
});

// ============================================================================
// 6. BLOOD SACRIFICE FIXED ALTAR ACTION (1x/TURN)
// ============================================================================

test('Blood Sacrifice (1x/turn): -2 PV draw, 2x PV revive anywhere, King forbidden, fatal HP blocked', () => {
  let s = makeBloodDecree(55);
  s.players.white.hp = 20;
  s.players.white.hand = [];
  s.players.white.graveyard = ['king', 'rook', 'pawn'];

  // King revive is strictly forbidden
  const tryKing = dispatchGameAction(s, {
    type: 'BLOOD_SACRIFICE',
    kind: 'revive_piece',
    // @ts-expect-error testing runtime guard against King revive
    pieceType: 'king',
    targetPos: { row: 4, col: 4 },
  });
  assert.equal(tryKing, s, 'Reviving King via Blood Sacrifice MUST be blocked');

  // Revive Rook costs 12 PV (2x6) onto any empty square (e.g. e4 = row 4, col 4)
  s = dispatchGameAction(s, {
    type: 'BLOOD_SACRIFICE',
    kind: 'revive_piece',
    pieceType: 'rook',
    targetPos: { row: 4, col: 4 },
  });
  assert.equal(s.players.white.hp, 8);
  assert.equal(s.board[4][4]?.type, 'rook');
  assert.equal(s.players.white.bloodSacrificeUsedThisTurn, true);

  // 2nd Blood Sacrifice in same turn must be rejected
  const secondSameTurn = dispatchGameAction(s, { type: 'BLOOD_SACRIFICE', kind: 'draw_card' });
  assert.equal(secondSameTurn, s, 'Blood Sacrifice is strictly 1x per turn');

  // Next turn resets the 1x limit; test fatal HP block (hp <= 2 cannot pay 2 PV)
  s.players.white.bloodSacrificeUsedThisTurn = false;
  s.players.white.hp = 2;
  const fatalDraw = dispatchGameAction(s, { type: 'BLOOD_SACRIFICE', kind: 'draw_card' });
  assert.equal(fatalDraw, s, 'Cannot suicide with Blood Sacrifice when HP <= cost');

  // With 3 PV, drawing 1 card costs 2 PV and leaves 1 PV
  s.players.white.hp = 3;
  const okDraw = dispatchGameAction(s, { type: 'BLOOD_SACRIFICE', kind: 'draw_card' });
  assert.equal(okDraw.players.white.hp, 1);
  assert.equal(okDraw.players.white.hand.length, 1);
});

// ============================================================================
// 7. NEW & FIXED CARDS DEEP VERIFICATION + ALL 54 CARDS EXECUTION SWEEP
// ============================================================================

test('Squire Summons (Chamado do Escudeiro): player picks exact ally & exact open square adjacent to King', () => {
  let s = makeBloodDecree(61);
  // Open d2 (6,3) and f2 (6,5) next to White King on e1 (7,4); White Knight is on b1 (7,1)
  s.board[6][3] = null;
  s.board[6][5] = null;
  s.players.white.hand = ['squire_summons'];
  s.turnPhase = 'post_move';

  const card = getCardById('squire_summons')!;
  const allies = getValidCardTargets(s, 'white', card);
  assert.ok(allies.some((p) => p.row === 7 && p.col === 1));

  const adjToKing = getValidCardTargets(s, 'white', card, { row: 7, col: 1 });
  assert.ok(adjToKing.some((p) => p.row === 6 && p.col === 3));
  assert.ok(adjToKing.some((p) => p.row === 6 && p.col === 5));

  // Teleport b1 Knight specifically to f2 (6,5)
  s = dispatchGameAction(s, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 0, targetPos: { row: 7, col: 1 }, secondTargetPos: { row: 6, col: 5 } },
  });
  assert.equal(s.board[7][1], null);
  assert.equal(s.board[6][5]?.type, 'knight');
});

test('Card #53 Ash Pact (Pacto das Cinzas): discard 1 card -> +6 PV, +4 Mana, or +1 Extra Move', () => {
  // Option A: +6 PV
  {
    let s = makeBloodDecree(70);
    s.players.white.hp = 20;
    s.players.white.mana = 5;
    s.players.white.hand = ['ash_pact_discard', 'folio_of_whispers'];
    s = dispatchGameAction(s, {
      type: 'PLAY_CARD',
      payload: { cardIndex: 0, discardCardIndex: 1, discardChoice: 'heal_hp' },
    });
    assert.equal(s.players.white.hp, 26);
    assert.equal(s.players.white.hand.length, 0);
  }

  // Option B: +4 Mana
  {
    let s = makeBloodDecree(71);
    s.players.white.mana = 3;
    s.players.white.hand = ['ash_pact_discard', 'folio_of_whispers'];
    s = dispatchGameAction(s, {
      type: 'PLAY_CARD',
      payload: { cardIndex: 0, discardCardIndex: 1, discardChoice: 'gain_mana' },
    });
    // 3 - 1 cost + 4 reward = 6
    assert.equal(s.players.white.mana, 6);
  }

  // Option C: +1 Extra Move lets player move TWO pieces in the same turn!
  {
    let s = makeBloodDecree(72);
    s.players.white.mana = 5;
    s.players.white.hand = ['ash_pact_discard', 'folio_of_whispers'];
    s = dispatchGameAction(s, {
      type: 'PLAY_CARD',
      payload: { cardIndex: 0, discardCardIndex: 1, discardChoice: 'extra_move' },
    });
    assert.equal(s.players.white.extraMovesRemaining, 1);

    // 1st move -> stays in pre_move!
    s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 6, col: 4 }, to: { row: 4, col: 4 } });
    assert.equal(s.turnPhase, 'pre_move');
    assert.equal(s.players.white.extraMovesRemaining, 0);

    // 2nd move -> now transitions to post_move!
    s = dispatchGameAction(s, { type: 'MOVE_PIECE', from: { row: 6, col: 3 }, to: { row: 4, col: 3 } });
    assert.equal(s.turnPhase, 'post_move');
  }
});

test('Card #54 Clairvoyant Eye (Olho da Clarividente): reveals hidden enemy hand card & maintains index on play', () => {
  let s = makeBloodDecree(73);
  s.players.white.hand = ['clairvoyant_eye'];
  s.players.black.hand = ['folio_of_whispers', 'hanged_iron_maiden'];
  s.players.black.revealedHandIndices = [];

  s = dispatchGameAction(s, { type: 'PLAY_CARD', payload: { cardIndex: 0 } });
  assert.equal(s.players.black.revealedHandIndices.length, 1);
  const revealedIdx = s.players.black.revealedHandIndices[0];
  assert.ok(revealedIdx === 0 || revealedIdx === 1);
});

test('Ritual Secrecy vs Omen Visibility + Vela blocked pawn gains Aegis', () => {
  // 1) Ritual sets hiddenRitualForOpponent=true while Omen does NOT
  let s = makeBloodDecree(80);
  s.turnPhase = 'post_move';
  s.players.white.hand = ['hanged_iron_maiden'];
  s = dispatchGameAction(s, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 0, targetPos: { row: 1, col: 4 } },
  });
  const ritualLog = s.history[s.history.length - 1];
  assert.equal(ritualLog.hiddenRitualForOpponent, true, 'Rituals MUST be marked hidden for opponent');

  const omenCard = CARD_CATALOG.find((c) => c.timing === 'omen')!;
  let s2 = makeBloodDecree(81);
  s2.turnPhase = 'post_move';
  s2.players.white.hand = [omenCard.id];
  const omenTargets = getValidCardTargets(s2, 'white', omenCard);
  s2 = dispatchGameAction(s2, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 0, targetPos: omenTargets[0] },
  });
  const omenLog = s2.history[s2.history.length - 1];
  assert.ok(omenLog, 'Omen cast must append a history entry');
  assert.ok(!omenLog.hiddenRitualForOpponent, 'Omens MUST openly warn opponent');

  // 2) Vela (vigil_crown_march): blocked pawn gains Aegis instead of marching
  let s3 = makeBloodDecree(82);
  // Block White pawn a2 (6,0) by putting a Black pawn directly in front on a3 (5,0)
  s3.board[5][0] = makePiece('pawn', 'black', 'blk_blocker', true);
  s3.players.white.hand = ['vigil_crown_march'];
  s3 = dispatchGameAction(s3, { type: 'MOVE_PIECE', from: { row: 7, col: 1 }, to: { row: 5, col: 2 } });
  s3 = dispatchGameAction(s3, { type: 'PLAY_CARD', payload: { cardIndex: 0 } });
  s3 = dispatchGameAction(s3, { type: 'PASS_TURN' });
  s3 = dispatchGameAction(s3, { type: 'MOVE_PIECE', from: { row: 1, col: 7 }, to: { row: 2, col: 7 } });
  s3 = dispatchGameAction(s3, { type: 'PASS_TURN' });
  assert.equal(s3.board[6][0]?.type, 'pawn', 'Blocked pawn stays on a2');
  assert.ok((s3.board[6][0]?.shieldCharges ?? 0) >= 1, 'Blocked Vela pawn MUST gain Aegis!');
});

test('Iron Thorns (Espinhos de Ferro): reflects exact Blood damage of captured piece (Pawn -2, Rook -6, Queen -8)', () => {
  const s = makeBloodDecree(444);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      s.board[r][c] = null;
    }
  }
  s.board[7][0] = makePiece('king', 'white', 'w_king', true);
  s.board[0][7] = makePiece('king', 'black', 'b_king', true);

  // Place White pieces with Iron Thorns via Armadura de Espinhos & direct setup, and Black attackers
  s.board[4][3] = makePiece('pawn', 'white', 'w_p_thorn', true);
  s.board[4][4] = makePiece('rook', 'white', 'w_r_thorn', true);
  s.board[4][5] = makePiece('queen', 'white', 'w_q_thorn', true);
  s.board[3][3] = makePiece('rook', 'black', 'b_att_1', true);
  s.board[3][4] = makePiece('rook', 'black', 'b_att_2', true);
  s.board[3][5] = makePiece('rook', 'black', 'b_att_3', true);

  // White plays Armadura de Espinhos (thorn_armor) on its Pawn at d4 (row 4, col 3)
  s.turn = 'white';
  s.turnPhase = 'pre_move';
  s.players.white.mana = 10;
  s.players.white.hand = ['thorn_armor'];
  let next = dispatchGameAction(s, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 0, targetPos: { row: 4, col: 3 } },
  });
  assert.ok((next.board[4][3]?.thornTurns ?? 0) > 0, 'Armadura de Espinhos must work on Pawns too');

  // Inspect Pawn with Iron Thorns -> must show Reflete -2 PV
  const pawnInsp = inspectPieceAt(next, { row: 4, col: 3 }, 'white', 'pt-BR');
  assert.ok(pawnInsp?.activeEffects.some((e) => e.id === 'thorns' && e.turnsLabel === 'Reflete -2 PV'));

  // Give Rook & Queen Iron Thorns too
  next.board[4][4]!.thornTurns = 2;
  next.board[4][5]!.thornTurns = 2;

  // Move White King a1 -> b1 and pass to Black
  next = dispatchGameAction(next, { type: 'MOVE_PIECE', from: { row: 7, col: 0 }, to: { row: 7, col: 1 } });
  next = dispatchGameAction(next, { type: 'PASS_TURN' });
  assert.equal(next.turn, 'black');

  // 1) Black captures White Pawn (worth 2 PV) -> White loses -2 PV AND Black takes -2 PV reflected!
  const wHpBefore1 = next.players.white.hp;
  const bHpBefore1 = next.players.black.hp;
  next = dispatchGameAction(next, { type: 'MOVE_PIECE', from: { row: 3, col: 3 }, to: { row: 4, col: 3 } });
  assert.equal(next.players.white.hp, wHpBefore1 - 2, 'White loses 2 PV for captured Pawn');
  assert.equal(next.players.black.hp, bHpBefore1 - 2, 'Black takes exact 2 PV reflected by Iron Thorns on Pawn');

  // Pass back to Black for Rook capture test
  next = dispatchGameAction(next, { type: 'PASS_TURN' });
  next = dispatchGameAction(next, { type: 'MOVE_PIECE', from: { row: 7, col: 1 }, to: { row: 7, col: 0 } });
  next = dispatchGameAction(next, { type: 'PASS_TURN' });
  next.board[4][4]!.thornTurns = 2;
  next.board[4][5]!.thornTurns = 2;

  // 2) Black captures White Rook (worth 6 PV) -> White loses -6 PV AND Black takes -6 PV reflected!
  const wHpBefore2 = next.players.white.hp;
  const bHpBefore2 = next.players.black.hp;
  next = dispatchGameAction(next, { type: 'MOVE_PIECE', from: { row: 3, col: 4 }, to: { row: 4, col: 4 } });
  assert.equal(next.players.white.hp, wHpBefore2 - 6, 'White loses 6 PV for captured Rook');
  assert.equal(next.players.black.hp, bHpBefore2 - 6, 'Black takes exact 6 PV reflected by Iron Thorns on Rook');

  // 3) Black captures White Queen (worth 8 PV) -> White loses -8 PV AND Black takes -8 PV reflected!
  next = dispatchGameAction(next, { type: 'PASS_TURN' });
  next = dispatchGameAction(next, { type: 'MOVE_PIECE', from: { row: 7, col: 0 }, to: { row: 7, col: 1 } });
  next = dispatchGameAction(next, { type: 'PASS_TURN' });
  next.board[4][5]!.thornTurns = 2;
  const wHpBefore3 = next.players.white.hp;
  const bHpBefore3 = next.players.black.hp;
  next = dispatchGameAction(next, { type: 'MOVE_PIECE', from: { row: 3, col: 5 }, to: { row: 4, col: 5 } });
  assert.equal(next.players.white.hp, wHpBefore3 - 8, 'White loses 8 PV for captured Queen');
  assert.equal(next.players.black.hp, bHpBefore3 - 8, 'Black takes exact 8 PV reflected by Iron Thorns on Queen');
});

test('Unified Round/Turn History Log: card + move + capture/thorns + check + checkmate all stay in ONE turn log block', () => {
  // 1) Blood Decree single turn with card + capture + thorns reflection + check -> 1 block!
  const s = makeBloodDecree(455);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      s.board[r][c] = null;
    }
  }
  s.board[7][0] = makePiece('king', 'white', 'w_k', true);
  s.board[0][4] = makePiece('king', 'black', 'b_k', true);
  s.board[4][4] = makePiece('pawn', 'black', 'b_p_thorn', true);
  s.board[4][4]!.thornTurns = 2;
  s.board[6][4] = makePiece('rook', 'white', 'w_r', true);
  s.board[6][0] = makePiece('pawn', 'white', 'w_p', true);
  s.turn = 'white';
  s.turnPhase = 'pre_move';
  s.players.white.mana = 10;
  s.players.white.hand = ['thorn_armor'];

  // White plays a card on a2 pawn, then Rook captures Thorn pawn on e4 AND puts Black King e8 in Check!
  let next = dispatchGameAction(s, {
    type: 'PLAY_CARD',
    payload: { cardIndex: 0, targetPos: { row: 6, col: 0 } },
  });
  next = dispatchGameAction(next, {
    type: 'MOVE_PIECE',
    from: { row: 6, col: 4 },
    to: { row: 4, col: 4 },
  });

  const blocks = groupHistoryByTurn(next.history, 10);
  assert.equal(blocks.length, 1, 'Card + Capture + Thorns + Check in same turn must produce 1 unified log block');
  assert.equal(blocks[0].turnOwner, 'white');
  assert.equal(blocks[0].round, 4);
  const types = blocks[0].events.map((e) => e.type);
  assert.deepEqual(
    types,
    ['card', 'capture', 'trap_trigger', 'check'],
    'All events from the turn must appear chronologically inside the single unified log block',
  );

  // 2) Crown Era Fool's Mate: move + checkmate stay together in Black's single turn log block
  let fm = createInitialGameState({ mode: 'local', seed: 456 });
  fm = dispatchGameAction(fm, { type: 'MOVE_PIECE', from: { row: 6, col: 5 }, to: { row: 5, col: 5 } }); // f2->f3
  fm = dispatchGameAction(fm, { type: 'PASS_TURN' });
  fm = dispatchGameAction(fm, { type: 'MOVE_PIECE', from: { row: 1, col: 4 }, to: { row: 3, col: 4 } }); // e7->e5
  fm = dispatchGameAction(fm, { type: 'PASS_TURN' });
  fm = dispatchGameAction(fm, { type: 'MOVE_PIECE', from: { row: 6, col: 6 }, to: { row: 4, col: 6 } }); // g2->g4
  fm = dispatchGameAction(fm, { type: 'PASS_TURN' });
  fm = dispatchGameAction(fm, { type: 'MOVE_PIECE', from: { row: 0, col: 3 }, to: { row: 4, col: 7 } }); // Qd8->h4#
  assert.equal(fm.winReason, 'checkmate');

  const fmBlocks = groupHistoryByTurn(fm.history, 10);
  assert.equal(fmBlocks.length, 4, '4 half-turns = 4 unified turn log blocks');
  assert.equal(fmBlocks[0].turnOwner, 'black', 'Newest block is Black Round 2');
  assert.equal(fmBlocks[0].round, 2);
  assert.deepEqual(
    fmBlocks[0].events.map((e) => e.type),
    ['move', 'game_over'],
    'Checkmate must be grouped inside the same turn block as the winning Queen move',
  );
});

test('ALL 54 CARDS execute cleanly end-to-end through dispatchGameAction without throwing or stalling', () => {
  for (const card of CARD_CATALOG) {
    const s = makeBloodDecree(500 + card.number);
    // Prepare a rich tactical board so EVERY card (ranged, ally, enemy, revive, king-adjacent, discard, reveal) has valid targets!
    s.board[6][4] = null; // e2 open (adjacent to White King e1)
    s.board[5][4] = makePiece('pawn', 'black', 'e_target_p', true); // close enemy pawn for ranged attacks
    s.board[4][4] = makePiece('knight', 'white', 'w_mid_n', true);
    s.board[4][3] = makePiece('bishop', 'white', 'w_mid_b', true);
    s.board[4][5] = makePiece('rook', 'white', 'w_mid_r', true);
    s.board[3][4] = makePiece('rook', 'black', 'b_mid_r', true);
    s.players.white.graveyard = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
    s.players.black.hand = ['folio_of_whispers', 'hanged_iron_maiden'];
    s.players.black.revealedHandIndices = [];
    s.players.white.mana = 10;
    s.players.white.hand = [card.id, 'folio_of_whispers'];
    s.turnPhase = card.timing === 'instant' ? 'pre_move' : 'post_move';

    assert.equal(
      canPlayCard(s, 'white', 0),
      true,
      `Card #${card.number} (${card.id}) should be playable in rich test board (reason=${getCardUnplayableReason(s, 'white', 0)})`,
    );

    const scope = card.targetSpec.scope;
    let payload: Parameters<typeof dispatchGameAction>[1] & { type: 'PLAY_CARD' } = {
      type: 'PLAY_CARD',
      payload: { cardIndex: 0 },
    };

    if (scope === 'hand_card_and_choice') {
      payload.payload.discardCardIndex = 1;
      payload.payload.discardChoice = 'heal_hp';
    } else if (scope !== 'none') {
      const firstTargets = getValidCardTargets(s, 'white', card);
      assert.ok(firstTargets.length > 0, `Card ${card.id} had zero first targets`);
      payload.payload.targetPos = firstTargets[0];

      if (scope === 'graveyard_and_square' || scope === 'graveyard_and_two_squares') {
        const eligible = getEligibleGraveyardTypes(s, 'white', card.targetSpec.pieceTypes);
        assert.ok(eligible.length > 0, `Card ${card.id} had no eligible graveyard piece`);
        payload.payload.revivePieceType = eligible[0];
      }

      if (
        scope === 'two_ally_pieces' ||
        scope === 'ranged_pair' ||
        scope === 'ally_and_king_adjacent' ||
        scope === 'two_empty_squares' ||
        scope === 'graveyard_and_two_squares'
      ) {
        const secondTargets = getValidCardTargets(s, 'white', card, firstTargets[0]);
        assert.ok(secondTargets.length > 0, `Card ${card.id} had zero second targets`);
        payload.payload.secondTargetPos = secondTargets[0];
      }
    }

    const after = dispatchGameAction(s, payload);
    assert.notEqual(after, s, `Card #${card.number} (${card.id}) failed to execute`);
    assert.equal(after.players.white.mana, Math.min(10, Math.max(0, after.players.white.mana)));
    assert.ok(after.players.white.cardsPlayedCount >= 1, `Card ${card.id} did not increment cardsPlayedCount`);
  }
});

// ============================================================================
// 8. TIMEOUT, SANDBOX GOD-MODE, ALL 4 MODES & BOT TAKEOVER
// ============================================================================

test('Turn timeout PASS_TURN (reason=timeout) ends turn even in pre_move and logs timeout event', () => {
  let s = createInitialGameState({ mode: 'local', seed: 901 });
  assert.equal(s.turn, 'white');
  assert.equal(s.turnPhase, 'pre_move');

  // Manual pass is blocked in pre_move when legal moves exist
  assert.equal(dispatchGameAction(s, { type: 'PASS_TURN', reason: 'manual' }), s);

  // Timeout pass succeeds and switches to Black
  s = dispatchGameAction(s, { type: 'PASS_TURN', reason: 'timeout' });
  assert.equal(s.turn, 'black');
  assert.ok(s.history.some((e) => e.type === 'timeout'));
});

test('Sandbox God-Mode mutations work cleanly & are strictly blocked outside sandbox mode', () => {
  const normal = createInitialGameState({ mode: 'bot', seed: 10 });
  assert.equal(
    dispatchGameAction(normal, { type: 'SANDBOX_MUTATE', mutation: { kind: 'set_mana', color: 'white', mana: 10 } }),
    normal,
    'Sandbox mutations MUST be ignored in non-sandbox matches',
  );

  let sb = createInitialGameState({ mode: 'sandbox', seed: 10 });
  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'set_era', era: 'blood_decree', roundNumber: 4 } });
  assert.equal(sb.era, 'blood_decree');
  assert.ok(sb.players.white.mana >= 6);

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'set_hp', color: 'black', hp: 12 } });
  assert.equal(sb.players.black.hp, 12);

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'add_card', color: 'white', cardId: 'ash_pact_discard' } });
  assert.ok(sb.players.white.hand.includes('ash_pact_discard'));

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'place_piece', pos: { row: 4, col: 4 }, pieceType: 'queen', color: 'white' } });
  assert.equal(sb.board[4][4]?.type, 'queen');

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'apply_piece_effect', pos: { row: 4, col: 4 }, effect: 'aegis' } });
  assert.equal(sb.board[4][4]?.shieldCharges, 1);

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'teleport_piece', from: { row: 4, col: 4 }, to: { row: 3, col: 3 } } });
  assert.equal(sb.board[4][4], null);
  assert.equal(sb.board[3][3]?.type, 'queen');

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'add_graveyard', color: 'white', pieceType: 'rook' } });
  assert.ok(sb.players.white.graveyard.includes('rook'));

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'skip_turn' } });
  assert.equal(sb.turn, 'black');

  sb = dispatchGameAction(sb, { type: 'SANDBOX_MUTATE', mutation: { kind: 'reset_board' } });
  assert.equal(sb.roundNumber, 4);
  assert.equal(sb.era, 'blood_decree');
  assert.equal(sb.board[3][3], null);
});

test('All 4 Game Modes initialize cleanly & Tactical Bot AI works for both Black and White (P2P->Bot takeover)', () => {
  for (const mode of ['bot', 'local', 'p2p', 'sandbox'] as const) {
    const s = createInitialGameState({ mode, seed: 300 });
    assert.equal(s.mode, mode);
    assert.equal(s.players.white.hp, 45);
    assert.equal(s.players.black.hp, 45);
    assert.ok(getAllLegalMovesForColor(s, 'white').length > 0);
    assert.equal(coordToAlgebraic({ row: 7, col: 4 }), 'e1');
    assert.equal(oppositeColor('white'), 'black');
  }

  // Simulate P2P match converted mid-game to Bot takeover while it's White's turn (Guest kept Black)
  let p2pState = createInitialGameState({ mode: 'p2p', seed: 404 });
  p2pState = { ...p2pState, mode: 'bot', botDifficulty: 'occultist' };
  const botAct = chooseBotAction(p2pState, 'occultist');
  assert.ok(botAct, 'Bot must produce a legal action even when taking over White');
  const next = dispatchGameAction(p2pState, botAct!);
  assert.notEqual(next, p2pState);
});
