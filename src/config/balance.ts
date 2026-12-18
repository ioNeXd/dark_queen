import type { PieceType } from '../game/types';

/**
 * Central Balance Configuration (Single Source of Truth).
 * Adjust any economy, Blood-to-Mana, hand size, deck limit, or Era threshold here
 * and the engine, AI, UI, piece inspector, and unit tests update automatically.
 */
export const GAME_BALANCE = {
  /** Player starting and maximum Blood HP */
  startingHp: 45,
  maxHp: 45,

  /**
   * Mana economy:
   * - Era da Coroa (Rounds 1–3): 0 Mana while players accumulate 1/2/3 strategy cards.
   * - O Decreto de Sangue (Round 4+): both players receive 6 opening Mana + 4th card.
   *   Hearthstone-style Mana Reserve starts at 2 on Round 4 and grows +1 every 2 rounds
   *   (R4–5 = 2, R6–7 = 3, R8–9 = 4, R10–11 = 5 ... up to 10).
   */
  startingMana: 0,
  maxMana: 10,
  bloodDecreeOpeningMana: 6,
  bloodDecreeBaseManaReserve: 2,

  /** Hand & overdraw burn rules */
  startingHandSize: 1, // Round 1 = 1 card, Round 2 = 2, Round 3 = 3, Round 4 = 4 (unlocked!)
  maxHandSize: 8,
  drawCardsPerTurn: 1,

  /**
   * Era Transition Threshold:
   * - Rounds 1..3: "Era da Coroa" (Checkmate wins immediately; cards accumulate locked/dimmed)
   * - Round 4+: "O Decreto do Sangue" (Cards unlock with 6 Mana; Checkmate dies; King capture -15 HP; win at 0 HP)
   */
  checkmateEraRounds: 3,

  /** Blood HP lost when a piece is captured/destroyed (Queen = 8, King = 15) */
  pieceBloodDamage: {
    pawn: 2,
    knight: 4,
    bishop: 4,
    rook: 6,
    queen: 8,
    king: 15,
  } as Record<PieceType, number>,

  /** Percentage of Blood damage converted into Mana for the attacker */
  defaultBloodToManaRatio: 0.5,

  /**
   * King in Check drain:
   * - In O Decreto de Sangue (Round 4+): -2 Blood HP & +1 Mana to attacker on check and every round King stays in check.
   */
  kingCheckBloodDamage: 2,
  kingCheckManaGain: 1,

  /** Blood Sacrifice altar action (1x per turn, NOT a card) */
  bloodSacrificeDrawCost: 2,
  bloodSacrificeReviveMultiplier: 2, // Revive cost = 2x piece blood value (Pawn 4, Knight/Bishop 8, Rook 12, Queen 16; King forbidden)

  /** Pawn Promotion 5th choice: sacrifice promoted Pawn for +4 random cards outside your deck */
  pawnSacrificeRandomCards: 4,

  /** Turn countdown timer (200 seconds = 03:20) */
  turnTimerSeconds: 200,

  /** Supreme ★ card scenario transformation duration (in player turns) */
  supremeSceneDurationTurns: 4,

  /** Deckbuilder rules (54 total cards in catalog) */
  minCustomDeckSize: 30,
  maxCustomDeckSize: 54,
  maxCopiesStandardCard: 2,
  maxCopiesSupremeCard: 1,

  /** Tarot-universe placeholder / default names for name badges */
  defaultPlayerBadgeName: 'NOCTIS',
  defaultSecondPlayerBadgeName: 'SELENE',
} as const;

/**
 * Pure Hearthstone-style Mana Reserve calculator:
 * - Rounds 1–3 (Era da Coroa): 0
 * - Round 4–5: 2
 * - Round 6–7: 3
 * - Round 8–9: 4
 * - ... capped at GAME_BALANCE.maxMana (10)
 */
export function getManaReserveForRound(roundNumber: number): number {
  if (roundNumber <= GAME_BALANCE.checkmateEraRounds) return 0;
  const steps = Math.floor((roundNumber - (GAME_BALANCE.checkmateEraRounds + 1)) / 2);
  return Math.min(GAME_BALANCE.maxMana, GAME_BALANCE.bloodDecreeBaseManaReserve + steps);
}

/**
 * Pure Blood Sacrifice revive HP cost calculator:
 * Returns null for King (forbidden to revive via Blood Sacrifice).
 */
export function getBloodSacrificeReviveCost(pieceType: PieceType): number | null {
  if (pieceType === 'king') return null;
  return GAME_BALANCE.pieceBloodDamage[pieceType] * GAME_BALANCE.bloodSacrificeReviveMultiplier;
}

/**
 * Pure capture reward calculator (used by Engine, AI, and Reusable Piece Inspector).
 */
export function getPieceKillReward(pieceType: PieceType): { bloodDamage: number; manaGain: number } {
  const bloodDamage = GAME_BALANCE.pieceBloodDamage[pieceType];
  const manaGain = Math.floor(bloodDamage * GAME_BALANCE.defaultBloodToManaRatio);
  return { bloodDamage, manaGain };
}

export const BLOOD_SACRIFICE_DRAW_HP_COST = GAME_BALANCE.bloodSacrificeDrawCost;
export const TURN_TIMER_SECONDS = GAME_BALANCE.turnTimerSeconds;
