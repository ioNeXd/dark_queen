/**
 * Clean Top-Down 90° Equal-Square Chessboard for DARK QUEEN.
 * - Strict 8x8 mathematical uniformity (`grid-cols-8 grid-rows-8 aspect-square` +
 *   absolutely positioned pieces) so EVERY square — occupied or empty — has identical
 *   width and height.
 * - Viewport-fitted sizing so the entire game tabletop fits comfortably on one screen
 *   without requiring vertical scrolling.
 * - Clear visual markers for armed Vigils (3x3 sanctuaries, pawn march, center offering,
 *   anointed pieces, summon squares) and Omens (3x3 crimson zones).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { inspectPieceAt, type PieceInspectionData } from '../data/effectsRegistry';
import { coordToAlgebraic, isKingInCheck, posEquals } from '../game/engine';
import { getDict } from '../i18n';
import type {
  GameState,
  LegalMove,
  Locale,
  PlayerColor,
  Pos,
  VfxId,
} from '../game/types';
import { PieceInspectorTooltip } from './PieceInspectorTooltip';
import { WoodcutChessPiece } from './WoodcutArt';

export interface ActiveVfxBurst {
  id: string;
  vfxId: VfxId;
  pos: Pos;
}

interface ChessBoard45Props {
  state: GameState;
  perspectiveColor: PlayerColor;
  locale: Locale;
  selectedPos: Pos | null;
  legalMoves: LegalMove[];
  validCardTargets: Pos[];
  firstCardTarget: Pos | null;
  activeVfx: ActiveVfxBurst | null;
  shakeBoard: boolean;
  freeMoveMode?: boolean;
  sandboxSelectedSquare?: Pos | null;
  onSquareClick: (pos: Pos) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const HOVER_INSPECT_DELAY_MS = 500;

export const ChessBoard45: React.FC<ChessBoard45Props> = ({
  state,
  perspectiveColor,
  locale,
  selectedPos,
  legalMoves,
  validCardTargets,
  firstCardTarget,
  activeVfx,
  shakeBoard,
  freeMoveMode = false,
  sandboxSelectedSquare = null,
  onSquareClick,
}) => {
  const t = getDict(locale);
  const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Reusable 0.5s Piece Hover Inspector state
  const hoverTimerRef = useRef<number | null>(null);
  const [hoveredPiece, setHoveredPiece] = useState<{
    info: PieceInspectionData;
    x: number;
    y: number;
  } | null>(null);

  const clearPieceHover = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredPiece(null);
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  // Dismiss tooltip whenever board state changes (move, capture, effect)
  useEffect(() => {
    clearPieceHover();
  }, [state.board, state.turn, state.roundNumber]);

  const schedulePieceHover = (pos: Pos, e: React.MouseEvent<HTMLButtonElement>) => {
    clearPieceHover();
    const piece = state.board[pos.row][pos.col];
    if (!piece) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    hoverTimerRef.current = window.setTimeout(() => {
      const info = inspectPieceAt(state, pos, perspectiveColor, locale);
      if (info) {
        setHoveredPiece({ info, x: clientX, y: clientY });
      }
    }, HOVER_INSPECT_DELAY_MS);
  };

  const rows = useMemo(
    () => (perspectiveColor === 'white' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [perspectiveColor],
  );
  const cols = useMemo(
    () => (perspectiveColor === 'white' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0]),
    [perspectiveColor],
  );

  const moveMap = useMemo(() => {
    const map = new Map<string, LegalMove>();
    for (const m of legalMoves) {
      map.set(`${m.to.row},${m.to.col}`, m);
    }
    return map;
  }, [legalMoves]);

  const targetSet = useMemo(() => {
    const s = new Set<string>();
    for (const pos of validCardTargets) {
      s.add(`${pos.row},${pos.col}`);
    }
    return s;
  }, [validCardTargets]);

  const whiteKingInCheck = useMemo(() => isKingInCheck(state, 'white'), [state]);
  const blackKingInCheck = useMemo(() => isKingInCheck(state, 'black'), [state]);

  const handleKeyDown = (e: React.KeyboardEvent, row: number, col: number) => {
    const dir = perspectiveColor === 'white' ? 1 : -1;
    let nr = row;
    let nc = col;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') nr -= dir;
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') nr += dir;
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') nc -= dir;
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') nc += dir;
    else return;

    if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
      e.preventDefault();
      buttonRefs.current[`${nr},${nc}`]?.focus();
    }
  };

  return (
    <div
      className={`relative flex items-center justify-center w-full select-none ${
        shakeBoard ? 'animate-board-shake' : ''
      }`}
    >
      {/* Subtle warm candlelight pool beneath the stone altar */}
      <div
        className="pointer-events-none absolute w-[420px] h-[200px] rounded-full blur-3xl opacity-25"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(212,175,55,0.45) 0%, rgba(194,59,59,0.14) 48%, transparent 75%)',
        }}
        aria-hidden="true"
      />

      {/* Carved Obsidian & Engraved Brass Altar Frame (Clean Flat 90° Top-Down) */}
      <div
        className={`relative p-1.5 sm:p-2 rounded-[6px] border-2 bg-gradient-to-b from-[#17151C] via-[#0F0E13] to-[#0A090D] board-surface-90 ${
          freeMoveMode ? 'border-[#A78BFA]/90 shadow-[0_0_24px_rgba(167,139,250,0.35)]' : 'border-[#D4AF37]/65'
        }`}
      >
        {/* Inner engraved brass trim line */}
        <div className="pointer-events-none absolute inset-[4px] border border-[#D4AF37]/25 rounded-[3px]" />

        {/* Corner Ornamental Brass Brackets */}
        <span className="pointer-events-none absolute top-1 left-1 w-3 h-3 border-t-2 border-l-2 border-[#E8C96B]" />
        <span className="pointer-events-none absolute top-1 right-1 w-3 h-3 border-t-2 border-r-2 border-[#E8C96B]" />
        <span className="pointer-events-none absolute bottom-1 left-1 w-3 h-3 border-b-2 border-l-2 border-[#E8C96B]" />
        <span className="pointer-events-none absolute bottom-1 right-1 w-3 h-3 border-b-2 border-r-2 border-[#E8C96B]" />

        {/* Strict 8x8 Equal-Square Grid sized to fit entire match in 1 viewport without scrolling */}
        <div
          role="grid"
          aria-label="DARK QUEEN Chessboard"
          onMouseLeave={clearPieceHover}
          className="relative grid grid-cols-8 grid-rows-8 aspect-square w-[min(92vw,calc(100dvh-348px),340px)] h-[min(92vw,calc(100dvh-348px),340px)] sm:w-[min(68vw,calc(100dvh-368px),442px)] sm:h-[min(68vw,calc(100dvh-368px),442px)] lg:w-[min(54vw,calc(100dvh-372px),456px)] lg:h-[min(54vw,calc(100dvh-372px),456px)] border border-[#D4AF37]/50 bg-[#0B0A0F] shadow-[inset_0_0_24px_rgba(0,0,0,0.8)]"
        >
          {rows.map((r, rVisIdx) =>
            cols.map((c, cVisIdx) => {
              const key = `${r},${c}`;
              const isLight = (r + c) % 2 === 0;
              const piece = state.board[r][c];
              const isSelected = posEquals(selectedPos, { row: r, col: c });
              const isFirstCardTarget = posEquals(firstCardTarget, { row: r, col: c });
              const move = moveMap.get(key);
              const isCardTarget = targetSet.has(key);
              const isLastFrom = posEquals(state.lastMove?.from, { row: r, col: c });
              const isLastTo = posEquals(state.lastMove?.to, { row: r, col: c });

              const sealed = state.sealedSquares.find((sq) => sq.row === r && sq.col === c);
              // Ritual Traps: NEVER shown to opponent! (Visible only to owner or in Sandbox)
              const trap = state.ritualTraps.find(
                (tr) =>
                  tr.row === r &&
                  tr.col === c &&
                  (tr.owner === perspectiveColor || state.mode === 'sandbox'),
              );

              // Highlight EVERY square affected by an armed Vigil or Omen!
              const delayedOnSq = state.pendingDelayed.find((d) => {
                if (d.row !== undefined && d.col !== undefined) {
                  if (d.row === r && d.col === c) return true;
                  if (d.secondRow === r && d.secondCol === c) return true;
                  const rad =
                    d.effectKey === 'candle_sanctuary'
                      ? 1
                      : d.effectKey === 'midnight_shroud' || d.effectKey === 'crimson_harvest'
                        ? (d.radius ?? 1)
                        : 0;
                  if (rad > 0 && Math.abs(d.row - r) <= rad && Math.abs(d.col - c) <= rad) {
                    return true;
                  }
                  if (
                    d.effectKey === 'belfry_collapse' &&
                    Math.abs(d.row - r) + Math.abs(d.col - c) === 1
                  ) {
                    return true;
                  }
                }
                if (piece && d.targetPieceId && d.targetPieceId === piece.id) return true;
                if (
                  d.effectKey === 'pawn_march' &&
                  piece &&
                  piece.color === d.owner &&
                  piece.type === 'pawn'
                ) {
                  return true;
                }
                if (
                  d.effectKey === 'center_offering' &&
                  (r === 3 || r === 4) &&
                  piece &&
                  piece.color === d.owner
                ) {
                  return true;
                }
                return false;
              });
              const isDelayedCenter =
                delayedOnSq &&
                ((delayedOnSq.row === r && delayedOnSq.col === c) ||
                  (delayedOnSq.secondRow === r && delayedOnSq.secondCol === c) ||
                  (piece && delayedOnSq.targetPieceId === piece.id) ||
                  delayedOnSq.effectKey === 'pawn_march' ||
                  delayedOnSq.effectKey === 'center_offering');

              const isVfxHere = activeVfx && posEquals(activeVfx.pos, { row: r, col: c });
              const isCheckedKingSquare =
                piece?.type === 'king' &&
                ((piece.color === 'white' && whiteKingInCheck) ||
                  (piece.color === 'black' && blackKingInCheck));

              const algebraic = coordToAlgebraic({ row: r, col: c });
              const pieceLabel = piece
                ? `${t.colors[piece.color]} ${t.pieces[piece.type]}${
                    piece.shackledTurns > 0 ? ` (${t.hud.shackled})` : ''
                  }${piece.shieldCharges > 0 ? ` (${t.hud.shielded})` : ''}${
                    piece.queenModeTurns > 0 ? ` (${t.hud.queenMode})` : ''
                  }`
                : '';

              const moveHint = move
                ? move.isCastle
                  ? ` — ${locale === 'pt-BR' ? 'Roque' : 'Castling'}`
                  : move.kind.startsWith('enchanted')
                    ? ` — ${t.hud.enchantedMoveLegend}`
                    : ` — ${t.hud.classicMoveLegend}`
                : isCardTarget
                  ? ` — ${t.hud.targetingPrompt}`
                  : '';

              return (
                <button
                  key={key}
                  ref={(el) => {
                    buttonRefs.current[key] = el;
                  }}
                  type="button"
                  data-square={algebraic}
                  aria-label={`${algebraic}${pieceLabel ? `: ${pieceLabel}` : ''}${moveHint}`}
                  onMouseEnter={(e) => schedulePieceHover({ row: r, col: c }, e)}
                  onMouseLeave={clearPieceHover}
                  onClick={() => {
                    clearPieceHover();
                    onSquareClick({ row: r, col: c });
                  }}
                  onKeyDown={(e) => handleKeyDown(e, r, c)}
                  className={[
                    'relative w-full h-full min-w-0 min-h-0 p-0 border-0 focus:outline-none focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-[#E8C96B]',
                    isLight
                      ? 'bg-gradient-to-br from-[#3C362E] to-[#2F2A24]'
                      : 'bg-gradient-to-br from-[#191820] to-[#121117]',
                    (isLastFrom || isLastTo) && !isSelected
                      ? 'shadow-[inset_0_0_0_2px_rgba(212,175,55,0.5)]'
                      : '',
                    isSelected
                      ? 'bg-[#4C3F1E] ring-2 ring-inset ring-[#F6DE8D] z-20'
                      : sandboxSelectedSquare && posEquals(sandboxSelectedSquare, { row: r, col: c })
                        ? 'ring-2 ring-inset ring-[#C4B5FD] bg-[#2B1F42]/75 z-10'
                        : '',
                    isFirstCardTarget
                      ? 'bg-[#452B19] ring-2 ring-inset ring-[#F6DE8D] z-20'
                      : '',
                    isCheckedKingSquare && !isSelected
                      ? 'ring-2 ring-inset ring-[#FF4D4D] bg-[#4A1018]/85 shadow-[inset_0_0_18px_rgba(224,82,82,0.75)] z-10'
                      : '',
                    isCardTarget
                      ? 'ring-2 ring-inset ring-[#D4AF37] bg-[#302614]/95 cursor-crosshair hover:bg-[#44361A]'
                      : freeMoveMode
                        ? 'cursor-grab hover:brightness-125'
                        : move
                          ? 'cursor-pointer hover:brightness-125'
                          : piece && piece.color === state.turn
                            ? 'cursor-pointer hover:brightness-115'
                            : 'cursor-default',
                  ].join(' ')}
                >
                  {/* Fine etched woodcut cross-hatching on dark stone tiles */}
                  {!isLight && (
                    <span className="pointer-events-none absolute inset-0 bg-square-hatch opacity-75" />
                  )}

                  {/* Subtle carved stone inner bevel */}
                  <span
                    className="pointer-events-none absolute inset-0 border border-white/[0.03]"
                    aria-hidden="true"
                  />

                  {/* Engraved Rank / File Coordinates */}
                  {cVisIdx === 0 && (
                    <span className="pointer-events-none absolute top-0.5 left-1 text-[9px] font-mono font-semibold text-[#C8C0B0]/70 leading-none z-10">
                      {8 - r}
                    </span>
                  )}
                  {rVisIdx === 7 && (
                    <span className="pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-mono font-semibold text-[#C8C0B0]/70 leading-none z-10">
                      {FILES[c]}
                    </span>
                  )}

                  {/* Sealed Altar / Belfry Rubble Floor Mark */}
                  {sealed && (
                    <div
                      className="pointer-events-none absolute inset-1 border border-[#9CA3AF]/75 bg-[#09090D]/85 flex flex-col items-center justify-center text-[#C8C2B6] z-10"
                      aria-hidden="true"
                    >
                      <span className="text-xs leading-none">
                        {sealed.motif === 'rubble' ? '❖' : '✕'}
                      </span>
                      <span className="text-[8px] font-mono">{sealed.turnsRemaining}</span>
                    </div>
                  )}

                  {/* Floor Ritual Trap (Strictly Owner-visible or Sandbox) */}
                  {trap && !sealed && (
                    <div
                      data-testid="owner-ritual-trap"
                      className="pointer-events-none absolute inset-1 border border-dashed border-[#C23B3B]/85 flex items-end justify-start p-0.5 z-10"
                      aria-hidden="true"
                    >
                      <span className="text-[9px] text-[#E05252]">
                        {trap.trapType === 'shackle' ? '⛓' : '✦'}
                      </span>
                    </div>
                  )}

                  {/* Pending Vigil (Spectral Blue) or Omen (Dark Burnt-Orange Death) Floor Mark */}
                  {delayedOnSq && (
                    <div
                      className={`pointer-events-none absolute inset-0.5 rounded-[2px] z-10 ${
                        delayedOnSq.kind === 'vigil'
                          ? isDelayedCenter
                            ? 'border-2 border-[#56B4F5]/95 shadow-[inset_0_0_14px_rgba(78,168,222,0.48)]'
                            : 'border border-dashed border-[#4EA8DE]/75 bg-[#0E2233]/35'
                          : isDelayedCenter
                            ? 'border-2 border-[#D95D24]/95 shadow-[inset_0_0_16px_rgba(194,75,18,0.58)]'
                            : 'border border-dashed border-[#C9581A]/80 bg-[#230E07]/42'
                      }`}
                      aria-hidden="true"
                    >
                      {isDelayedCenter && (
                        <span
                          className={`absolute top-0.5 right-0.5 text-[10px] leading-none ${
                            delayedOnSq.kind === 'vigil' ? 'text-[#8AD1FF]' : 'text-[#FB923C]'
                          }`}
                        >
                          {delayedOnSq.kind === 'vigil' ? '✦' : '☠'}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Card Targeting Diamond Overlay */}
                  {isCardTarget && (
                    <span
                      className="pointer-events-none absolute inset-1.5 border border-[#F6DE8D]/85 rotate-45 scale-75 opacity-90 z-10"
                      aria-hidden="true"
                    />
                  )}

                  {/* Woodcut Chess Piece — ABSOLUTELY POSITIONED so it never distorts square dimensions! */}
                  {piece && (
                    <div
                      className={[
                        'pointer-events-none absolute inset-[5%] z-20 flex items-center justify-center transition-transform duration-150 piece-standee-90',
                        isSelected ? 'scale-110 -translate-y-0.5' : '',
                      ].join(' ')}
                    >
                      <WoodcutChessPiece type={piece.type} color={piece.color} piece={piece} />
                    </div>
                  )}

                  {/* King in Check Danger Indicator */}
                  {isCheckedKingSquare && (
                    <span
                      className="pointer-events-none absolute top-0.5 right-0.5 z-30 px-1 py-0.2 bg-[#7A1118]/95 border border-[#FF6B6B] text-[#FFE4E6] text-[8px] font-display font-bold uppercase tracking-wider rounded-[2px] animate-pulse shadow-[0_0_8px_rgba(224,82,82,0.9)]"
                      aria-hidden="true"
                    >
                      ⚠
                    </span>
                  )}

                  {/* Legal Move Indicators: Castling vs Classic vs Enchanted */}
                  {move && (
                    <div
                      className="pointer-events-none absolute inset-0 flex items-center justify-center z-30"
                      aria-hidden="true"
                    >
                      {move.isCastle ? (
                        <span
                          title={locale === 'pt-BR' ? 'Roque' : 'Castling'}
                          className="flex items-center justify-center w-6 h-6 rounded-[3px] border-2 border-[#FFE594] bg-[#241B0B]/90 text-[#F6DE8D] text-[11px] font-bold shadow-[0_0_14px_rgba(232,201,107,0.9)]"
                        >
                          ♖
                        </span>
                      ) : move.kind === 'classic_move' ? (
                        <span className="w-3 h-3 sm:w-3.5 sm:h-3.5 rotate-45 bg-[#F4EFE6]/95 border border-[#08080A] shadow-[0_0_10px_rgba(244,239,230,0.75)]" />
                      ) : move.kind === 'classic_capture' ? (
                        <span className="w-[84%] h-[84%] rounded-full border-[3px] border-[#E05252] shadow-[0_0_12px_rgba(194,59,59,0.9)]" />
                      ) : move.kind === 'enchanted_move' ? (
                        <span className="flex items-center justify-center w-6 h-6 rounded-full border-2 border-dashed border-[#E8C96B] bg-[#1D170B]/85 text-[#F6DE8D] text-xs font-bold shadow-[0_0_14px_rgba(232,201,107,0.95)]">
                          ✦
                        </span>
                      ) : (
                        <span className="flex items-center justify-center w-[88%] h-[88%] rounded-full border-[3px] border-[#E8C96B] shadow-[inset_0_0_0_2px_#C23B3B,0_0_16px_rgba(232,201,107,0.95)]">
                          <span className="text-xs text-[#F6DE8D] font-bold drop-shadow">★</span>
                        </span>
                      )}
                    </div>
                  )}

                  {/* Targeted VFX Burst Overlay */}
                  {isVfxHere && (
                    <div
                      key={activeVfx.id}
                      className="pointer-events-none absolute -inset-2 z-40 flex items-center justify-center animate-vfx-burst"
                      aria-hidden="true"
                    >
                      <div className="w-14 h-14 rounded-full border-2 border-[#E8C96B] bg-[#C23B3B]/35 flex items-center justify-center text-xl text-[#F6DE8D] shadow-[0_0_28px_rgba(232,201,107,0.9)]">
                        {activeVfx.vfxId === 'iron_maiden'
                          ? '⛓'
                          : activeVfx.vfxId === 'belfry_collapse'
                            ? '❖'
                            : activeVfx.vfxId === 'sovereign_crown'
                              ? '♛'
                              : activeVfx.vfxId === 'crypt_rise'
                                ? '☠'
                                : '✦'}
                      </div>
                    </div>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {/* Reusable 0.5s Piece Hover Inspector Tooltip */}
      {hoveredPiece && (
        <PieceInspectorTooltip
          inspection={hoveredPiece.info}
          anchorRect={{ x: hoveredPiece.x, y: hoveredPiece.y }}
          locale={locale}
        />
      )}
    </div>
  );
};
