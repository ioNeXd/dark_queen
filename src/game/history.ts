/**
 * Pure turn/round history grouping helpers for DARK QUEEN.
 * Groups all events occurring during a player's turn (cards played, piece moves,
 * captures, traps/thorns, checks, checkmate/blood victory, era shift, timeouts)
 * into a single unified TurnHistoryBlock so the History Rail never splits one
 * turn across multiple separate log rows.
 */

import type { GameEventLog, PlayerColor } from './types';

export const MAX_HISTORY_TURNS = 10;

export const VISIBLE_HISTORY_EVENT_TYPES = new Set<GameEventLog['type']>([
  'move',
  'capture',
  'king_captured',
  'promotion_sacrifice',
  'blood_sacrifice',
  'card',
  'burn',
  'vigil_trigger',
  'omen_trigger',
  'trap_trigger',
  'aegis_block',
  'check',
  'royal_bleed',
  'era_shift',
  'timeout',
  'game_over',
]);

export interface TurnHistoryBlock {
  key: string;
  turnIndex: number;
  round: number;
  turnOwner: PlayerColor;
  /** Events within this turn in chronological order (first action -> last action / checkmate) */
  events: GameEventLog[];
}

/**
 * Groups flat GameEventLog entries into unified per-turn/round blocks.
 * - Keeps events inside each block in chronological order.
 * - Returns up to `maxTurns` most recent blocks, newest turn first.
 */
export function groupHistoryByTurn(
  history: GameEventLog[],
  maxTurns: number = MAX_HISTORY_TURNS,
): TurnHistoryBlock[] {
  const blocks: TurnHistoryBlock[] = [];

  for (const ev of history) {
    if (!VISIBLE_HISTORY_EVENT_TYPES.has(ev.type)) continue;

    const owner: PlayerColor = ev.turnOwner ?? ev.actor;
    const hasExplicitTurn = typeof ev.turnIndex === 'number' && ev.turnIndex > 0;
    const prev = blocks[blocks.length - 1];

    const belongsToPrev =
      prev !== undefined &&
      (hasExplicitTurn
        ? prev.turnIndex === ev.turnIndex
        : prev.round === ev.round && prev.turnOwner === owner);

    if (belongsToPrev) {
      prev.events.push(ev);
    } else {
      const turnIdx = hasExplicitTurn ? (ev.turnIndex as number) : blocks.length + 1;
      blocks.push({
        key: hasExplicitTurn
          ? `turn_${turnIdx}`
          : `turn_fallback_${ev.round}_${owner}_${blocks.length + 1}`,
        turnIndex: turnIdx,
        round: ev.round,
        turnOwner: owner,
        events: [ev],
      });
    }
  }

  return blocks.slice(-maxTurns).reverse();
}
