/**
 * Tactical Bot AI for DARK QUEEN (3 difficulties: apprentice, occultist, grandmaster).
 * Operates strictly on the pure deterministic engine + 52-card catalog:
 * - Phase 1 (pre_move): Evaluates playable Instant cards (prefers high-impact War King,
 *   mobility buffs, or capture boosters), then picks a legal chess move using material +
 *   Blood HP + Mana + Check + center control evaluation (with 1-ply opponent reply lookahead
 *   for grandmaster).
 * - Phase 2 (post_move): Evaluates playable Ritual, Vigil, and Omen cards before returning
 *   PASS_TURN so the bot mirrors the exact human two-phase turn rhythm.
 */

import { getCardById } from '../data/cards';
import {
  canPlayCard,
  dispatchGameAction,
  getAllLegalMovesForColor,
  getEligibleGraveyardTypes,
  getPieceMaterialValue,
  getValidCardTargets,
  isKingInCheck,
  oppositeColor,
} from './engine';
import type {
  BotDifficulty,
  CardDefinition,
  CardPlayPayload,
  GameAction,
  GameState,
  LegalMove,
  PieceType,
  PlayerColor,
  Pos,
} from './types';

function evaluateBoard(state: GameState, perspective: PlayerColor): number {
  const enemy = oppositeColor(perspective);
  if (state.winner === perspective) return 100_000;
  if (state.winner === enemy) return -100_000;

  let score = 0;

  // Blood HP & Mana difference
  const me = state.players[perspective];
  const opp = state.players[enemy];
  score += (me.hp - opp.hp) * 18;
  score += (me.mana - opp.mana) * 7;
  score += (me.hand.length - opp.hand.length) * 3;

  // Material, positioning, and status effects
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = state.board[r][c];
      if (!p) continue;
      const sign = p.color === perspective ? 1 : -1;
      const base = p.type === 'king' ? 0 : getPieceMaterialValue(p.type) * 15;
      const centerBonus = (3.5 - Math.abs(r - 3.5)) * 1.4 + (3.5 - Math.abs(c - 3.5)) * 1.4;
      const advanceBonus =
        p.type === 'pawn' ? (p.color === 'white' ? 6 - r : r - 1) * 2.2 : 0;
      const shacklePenalty = p.shackledTurns > 0 ? -18 : 0;
      const shieldBonus = p.shieldCharges > 0 ? 12 : 0;
      const queenKingBonus = p.queenModeTurns > 0 ? 55 : 0;
      score += sign * (base + centerBonus + advanceBonus + shacklePenalty + shieldBonus + queenKingBonus);
    }
  }

  // Pending Vigils & Omens value
  for (const d of state.pendingDelayed) {
    score += d.owner === perspective ? 16 : -16;
  }

  if (isKingInCheck(state, enemy)) score += 32;
  if (isKingInCheck(state, perspective)) score -= 36;

  return score;
}

function buildBestPayloadForCard(
  state: GameState,
  color: PlayerColor,
  cardIndex: number,
  card: CardDefinition,
): CardPlayPayload | null {
  const scope = card.targetSpec.scope;
  if (scope === 'none') {
    return { cardIndex };
  }

  if (scope === 'hand_card_and_choice') {
    const me = state.players[color];
    if (me.hand.length < 2) return null;
    // Discard the highest-cost other card (or index 0/1)
    let discardIdx = -1;
    let worstCost = -1;
    for (let i = 0; i < me.hand.length; i++) {
      if (i === cardIndex) continue;
      const c = getCardById(me.hand[i]);
      const cost = c?.cost ?? 0;
      if (cost > worstCost) {
        worstCost = cost;
        discardIdx = i;
      }
    }
    if (discardIdx < 0) return null;
    const choice =
      me.hp <= me.maxHp - 8 ? 'heal_hp' : me.mana <= 4 ? 'gain_mana' : 'extra_move';
    return { cardIndex, discardCardIndex: discardIdx, discardChoice: choice };
  }

  const targets = getValidCardTargets(state, color, card);
  if (targets.length === 0) return null;

  if (scope === 'ally_and_king_adjacent') {
    const piecePos = targets[0];
    const kingAdj = getValidCardTargets(state, color, card, piecePos);
    if (kingAdj.length === 0) return null;
    return { cardIndex, targetPos: piecePos, secondTargetPos: kingAdj[0] };
  }

  if (scope === 'two_ally_pieces') {
    if (targets.length < 2) return null;
    const sorted = [...targets].sort((a, b) => {
      const pa = state.board[a.row][a.col];
      const pb = state.board[b.row][b.col];
      return (pb ? getPieceMaterialValue(pb.type) : 0) - (pa ? getPieceMaterialValue(pa.type) : 0);
    });
    return { cardIndex, targetPos: sorted[0], secondTargetPos: sorted[sorted.length - 1] };
  }

  if (scope === 'two_empty_squares') {
    if (targets.length < 2) return null;
    const sorted = [...targets].sort((a, b) => {
      const da = Math.abs(a.row - 3.5) + Math.abs(a.col - 3.5);
      const db = Math.abs(b.row - 3.5) + Math.abs(b.col - 3.5);
      return da - db;
    });
    return { cardIndex, targetPos: sorted[0], secondTargetPos: sorted[1] };
  }

  if (scope === 'ranged_pair') {
    let bestPair: { shooter: Pos; enemy: Pos; val: number } | null = null;
    for (const shooter of targets) {
      const enemies = getValidCardTargets(state, color, card, shooter);
      for (const ePos of enemies) {
        const ep = state.board[ePos.row][ePos.col];
        const val = ep ? getPieceMaterialValue(ep.type) : 1;
        if (!bestPair || val > bestPair.val) {
          bestPair = { shooter, enemy: ePos, val };
        }
      }
    }
    if (!bestPair) return null;
    return { cardIndex, targetPos: bestPair.shooter, secondTargetPos: bestPair.enemy };
  }

  if (scope === 'graveyard_and_square' || scope === 'graveyard_and_two_squares') {
    const eligible = getEligibleGraveyardTypes(state, color, card.targetSpec.pieceTypes);
    if (eligible.length === 0) return null;
    const bestType = [...eligible].sort(
      (a, b) => getPieceMaterialValue(b) - getPieceMaterialValue(a),
    )[0];
    const sortedSq = [...targets].sort((a, b) => {
      const da = Math.abs(a.row - 3.5) + Math.abs(a.col - 3.5);
      const db = Math.abs(b.row - 3.5) + Math.abs(b.col - 3.5);
      return da - db;
    });
    return {
      cardIndex,
      targetPos: sortedSq[0],
      secondTargetPos: scope === 'graveyard_and_two_squares' ? sortedSq[1] : undefined,
      revivePieceType: bestType,
    };
  }

  if (scope === 'enemy_piece') {
    const best = [...targets].sort((a, b) => {
      const pa = state.board[a.row][a.col];
      const pb = state.board[b.row][b.col];
      return (pb ? getPieceMaterialValue(pb.type) : 0) - (pa ? getPieceMaterialValue(pa.type) : 0);
    })[0];
    return { cardIndex, targetPos: best };
  }

  if (scope === 'ally_piece') {
    const best = [...targets].sort((a, b) => {
      const pa = state.board[a.row][a.col];
      const pb = state.board[b.row][b.col];
      const va = pa ? getPieceMaterialValue(pa.type) + (pa.shackledTurns > 0 ? 10 : 0) : 0;
      const vb = pb ? getPieceMaterialValue(pb.type) + (pb.shackledTurns > 0 ? 10 : 0) : 0;
      return vb - va;
    })[0];
    return { cardIndex, targetPos: best };
  }

  if (scope === 'enemy_half_square') {
    const enemy = oppositeColor(color);
    let bestSq = targets[0];
    let bestScore = -1;
    for (const sq of targets) {
      let score = 0;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const r = sq.row + dr;
          const c = sq.col + dc;
          if (r < 0 || r > 7 || c < 0 || c > 7) continue;
          const p = state.board[r][c];
          if (p && p.color === enemy && p.type !== 'king') {
            score += getPieceMaterialValue(p.type);
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestSq = sq;
      }
    }
    return { cardIndex, targetPos: bestSq };
  }

  // empty_square or ally_area_square: prefer central squares
  const bestSq = [...targets].sort((a, b) => {
    const da = Math.abs(a.row - 3.5) + Math.abs(a.col - 3.5);
    const db = Math.abs(b.row - 3.5) + Math.abs(b.col - 3.5);
    return da - db;
  })[0];
  return { cardIndex, targetPos: bestSq };
}

function pickCardAction(
  state: GameState,
  color: PlayerColor,
  difficulty: BotDifficulty,
): GameAction | null {
  const player = state.players[color];
  // Apprentice plays cards less frequently so new players have breathing room
  const playChance =
    difficulty === 'apprentice' ? 0.55 : difficulty === 'occultist' ? 0.85 : 0.96;

  // Deterministic pseudo-roll from seq + roundNumber so bot is predictable in tests
  const roll = ((state.seq * 37 + state.roundNumber * 13 + player.mana * 7) % 100) / 100;
  if (roll > playChance && player.hand.length < 7) return null;

  const baseEval = evaluateBoard(state, color);
  let bestAction: GameAction | null = null;
  let bestGain = difficulty === 'apprentice' ? -5 : 4;

  for (let i = 0; i < player.hand.length; i += 1) {
    if (!canPlayCard(state, color, i)) continue;
    const card = getCardById(player.hand[i]);
    if (!card) continue;

    // Don't waste heal card at full HP
    if (
      card.effects.every((e) => e.kind === 'heal_hp') &&
      player.hp >= player.maxHp - 1
    ) {
      continue;
    }

    const payload = buildBestPayloadForCard(state, color, i, card);
    if (!payload) continue;

    const action: GameAction = { type: 'PLAY_CARD', payload };
    const next = dispatchGameAction(state, action);
    if (next === state) continue;

    let gain = evaluateBoard(next, color) - baseEval;
    if (card.isSupreme) gain += 35; // Bots love dramatic Gothic Rock scene shifts!
    if (card.timing === 'vigil' || card.timing === 'omen') gain += 14;
    if (player.hand.length >= 7) gain += 12; // Avoid burning next turn

    if (gain > bestGain) {
      bestGain = gain;
      bestAction = action;
    }
  }

  return bestAction;
}

function chooseBestMove(
  state: GameState,
  color: PlayerColor,
  difficulty: BotDifficulty,
): LegalMove | null {
  const moves = getAllLegalMovesForColor(state, color);
  if (moves.length === 0) return null;

  const candidates: Array<{ move: LegalMove; afterMove: GameState; score: number }> = [];

  for (const move of moves) {
    const promo: PieceType | undefined = move.isPromotion ? 'queen' : undefined;
    const afterMove = dispatchGameAction(state, {
      type: 'MOVE_PIECE',
      from: move.from,
      to: move.to,
      promotion: promo,
    });
    if (afterMove === state) continue;

    let score = evaluateBoard(afterMove, color);
    if (move.kind === 'enchanted_capture' || move.kind === 'enchanted_move') {
      score += 12;
    }
    if (move.kind === 'classic_capture' || move.kind === 'enchanted_capture') {
      score += 8;
    }

    // Immediate mate or blood victory short-circuits search instantly
    if (afterMove.winner === color) {
      return move;
    }

    candidates.push({ move, afterMove, score });
  }

  if (candidates.length === 0) return moves[0];
  candidates.sort((a, b) => b.score - a.score);

  if (difficulty === 'apprentice' && candidates.length > 2) {
    const idx = (state.seq + state.roundNumber) % Math.min(3, candidates.length);
    return candidates[idx].move;
  }

  // Grandmaster performs 1-ply opponent tactical reply check ONLY on top 8 candidates (~5x faster!)
  if (difficulty === 'grandmaster') {
    const topK = candidates.slice(0, 8);
    const oppColor = oppositeColor(color);
    let bestMove = topK[0].move;
    let bestScore = -Infinity;

    for (const cand of topK) {
      let finalScore = cand.score;
      if (cand.afterMove.status !== 'checkmate' && cand.afterMove.status !== 'blood_victory') {
        const afterPass = dispatchGameAction(cand.afterMove, { type: 'PASS_TURN' });
        const oppMoves = getAllLegalMovesForColor(afterPass, oppColor);
        let worstReply = cand.score;
        const tacticalReplies = oppMoves
          .filter((m) => m.kind === 'classic_capture' || m.kind === 'enchanted_capture')
          .slice(0, 10);
        for (const reply of tacticalReplies) {
          const afterReply = dispatchGameAction(afterPass, {
            type: 'MOVE_PIECE',
            from: reply.from,
            to: reply.to,
            promotion: reply.isPromotion ? 'queen' : undefined,
          });
          const replyScore = evaluateBoard(afterReply, color);
          if (replyScore < worstReply) {
            worstReply = replyScore;
          }
        }
        finalScore = cand.score * 0.45 + worstReply * 0.55;
      }
      if (finalScore > bestScore) {
        bestScore = finalScore;
        bestMove = cand.move;
      }
    }
    return bestMove;
  }

  return candidates[0].move;
}

/**
 * Returns the single next action the Bot should take on its turn.
 * Call repeatedly on a ~650ms interval while it is the Bot's turn so the player
 * clearly sees: (optional Instant) -> Move Piece -> (optional Ritual/Vigil/Omen) -> Pass Turn.
 */
export function chooseBotAction(state: GameState, difficulty: BotDifficulty): GameAction | null {
  if (
    state.status === 'checkmate' ||
    state.status === 'blood_victory' ||
    state.status === 'stalemate'
  ) {
    return null;
  }

  const color = state.turn;

  if (state.pendingPromotion && state.pendingPromotion.color === color) {
    return { type: 'PROMOTE_PAWN', pieceType: 'queen' };
  }

  if (state.turnPhase === 'pre_move') {
    // 1) Try a high-value pre-move Instant card if we haven't played one yet
    if (!state.players[color].instantPlayedThisTurn) {
      const cardAct = pickCardAction(state, color, difficulty);
      if (cardAct) return cardAct;
    }

    // 2) Pick the best legal chess move
    const move = chooseBestMove(state, color, difficulty);
    if (move) {
      return {
        type: 'MOVE_PIECE',
        from: move.from,
        to: move.to,
        promotion: move.isPromotion ? 'queen' : undefined,
      };
    }

    return { type: 'PASS_TURN' };
  }

  // Phase 2: post_move — try a Ritual, Vigil, or Omen before passing
  if (!state.players[color].postMoveCardPlayedThisTurn) {
    const postCard = pickCardAction(state, color, difficulty);
    if (postCard) return postCard;
  }

  return { type: 'PASS_TURN' };
}
