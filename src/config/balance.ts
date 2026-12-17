import type { PieceType } from '../game/types';

/**
 * Central Balance Configuration (Single Source of Truth).
 * Adjust any economy, Blood-to-Mana, hand size, deck limit, or Era threshold here
 * and the engine, AI, UI, and unit tests update automatically.
 */
export const GAME_BALANCE = {
  /** Player starting and maximum Blood HP */
  startingHp: 30,
  maxHp: 30,

  /** Mana economy */
  startingMana: 2,
  maxMana: 10,
  passiveManaPerTurn: 1,

  /** Hand & overdraw burn rules */
  startingHandSize: 4,
  maxHandSize: 8,
  drawCardsPerTurn: 1,

  /**
   * Era Transition Threshold:
   * - Rounds 1..checkmateEraRounds: "A Era da Coroa" (Checkmate wins immediately)
   * - Round > checkmateEraRounds: "O Decreto do Sangue" (Checkmate dies; win by draining enemy HP to 0)
   */
  checkmateEraRounds: 5,

  /** Blood HP lost when a piece is captured/destroyed */
  pieceBloodDamage: {
    pawn: 2,
    knight: 4,
    bishop: 4,
    rook: 6,
    queen: 9,
    king: 10,
  } as Record<PieceType, number>,

  /** Percentage of Blood damage converted into Mana for the attacker */
  defaultBloodToManaRatio: 0.5,

  /** Placing the enemy King in Check drains Blood HP with higher Mana conversion */
  kingCheckBloodDamage: 5,
  kingCheckBloodToManaRatio: 0.8,

  /** In O Decreto do Sangue (Round 6+), cornering/checkmating the King deals Royal Bleed & escapes to throne */
  royalBleedDamage: 10,
  royalBleedManaRatio: 0.8,

  /** Supreme ★ card scenario transformation duration (in player turns) */
  supremeSceneDurationTurns: 4,

  /** Deckbuilder rules */
  minCustomDeckSize: 30,
  maxCustomDeckSize: 52,
  maxCopiesStandardCard: 2,
  maxCopiesSupremeCard: 1,

  /** Tarot-universe placeholder / default names for name badges */
  defaultPlayerBadgeName: 'NOCTIS',
  defaultSecondPlayerBadgeName: 'SELENE',
} as const;
