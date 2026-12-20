/**
 * Clean Top-Down 90° Equal-Square Chessboard for DARK QUEEN.
 * - Strict 8x8 mathematical uniformity (`grid-cols-8 grid-rows-8 aspect-square` +
 *   absolutely positioned pieces) so EVERY square — occupied or empty — has identical
 *   width and height.
 * - O(1) pre-indexed Maps for sealed squares, hidden owner traps, and Vigil/Omen zones,
 *   plus React.memo per-square isolation so selecting a piece only re-renders affected squares.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { inspectPieceAt, type PieceInspectionData } from '../data/effectsRegistry';
import { coordToAlgebraic, isKingInCheck } from '../game/engine';
import { getDict } from '../i18n';
import type {
  GameState,
  LegalMove,
  Locale,
  PendingDelayedEffect,
  Piece,
  PlayerColor,
  Pos,
  RitualTrap,
  SealedSquare,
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

interface DelayedCellInfo {
  item: PendingDelayedEffect;
  isCenter: boolean;
}

interface BoardSquareProps {
  row: number;
  col: number;
  rVisIdx: number;
  cVisIdx: number;
  piece: Piece | null;
  isSelected: boolean;
  isSandboxSelected: boolean;
  isFirstCardTarget: boolean;
  isLastFrom: boolean;
  isLastTo: boolean;
  isCardTarget: boolean;
  isCheckedKingSquare: boolean;
  isOwnTurnPiece: boolean;
  freeMoveMode: boolean;
  move?: LegalMove;
  sealed?: SealedSquare;
  trap?: RitualTrap;
  delayed?: DelayedCellInfo;
  vfx?: ActiveVfxBurst | null;
  locale: Locale;
  registerButtonRef: (key: string, el: HTMLButtonElement | null) => void;
  onHoverEnter: (row: number, col: number, e: React.MouseEvent<HTMLButtonElement>) => void;
  onHoverLeave: () => void;
  onClickSquare: (row: number, col: number) => void;
  onKeyDownSquare: (e: React.KeyboardEvent, row: number, col: number) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const HOVER_INSPECT_DELAY_MS = 500;
const WHITE_AXIS = [0, 1, 2, 3, 4, 5, 6, 7];
const BLACK_AXIS = [7, 6, 5, 4, 3, 2, 1, 0];

const BoardSquare: React.FC<BoardSquareProps> = React.memo(
  ({
    row,
    col,
    rVisIdx,
    cVisIdx,
    piece,
    isSelected,
    isSandboxSelected,
    isFirstCardTarget,
    isLastFrom,
    isLastTo,
    isCardTarget,
    isCheckedKingSquare,
    isOwnTurnPiece,
    freeMoveMode,
    move,
    sealed,
    trap,
    delayed,
    vfx,
    locale,
    registerButtonRef,
    onHoverEnter,
    onHoverLeave,
    onClickSquare,
    onKeyDownSquare,
  }) => {
    const t = getDict(locale);
    const key = `${row},${col}`;
    const isLight = (row + col) % 2 === 0;
    const algebraic = coordToAlgebraic({ row, col });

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

    const delayedOnSq = delayed?.item;
    const isDelayedCenter = delayed?.isCenter ?? false;

    return (
      <button
        ref={(el) => registerButtonRef(key, el)}
        type="button"
        data-square={algebraic}
        aria-label={`${algebraic}${pieceLabel ? `: ${pieceLabel}` : ''}${moveHint}`}
        onMouseEnter={(e) => onHoverEnter(row, col, e)}
        onMouseLeave={onHoverLeave}
        onClick={() => onClickSquare(row, col)}
        onKeyDown={(e) => onKeyDownSquare(e, row, col)}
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
            : isSandboxSelected
              ? 'ring-2 ring-inset ring-[#C4B5FD] bg-[#2B1F42]/75 z-10'
              : '',
          isFirstCardTarget ? 'bg-[#452B19] ring-2 ring-inset ring-[#F6DE8D] z-20' : '',
          isCheckedKingSquare && !isSelected
            ? 'ring-2 ring-inset ring-[#FF4D4D] bg-[#4A1018]/85 shadow-[inset_0_0_18px_rgba(224,82,82,0.75)] animate-check-pulse z-10'
            : '',
          isCardTarget
            ? 'ring-2 ring-inset ring-[#D4AF37] bg-[#302614]/95 cursor-crosshair hover:bg-[#44361A]'
            : freeMoveMode
              ? 'cursor-grab hover:brightness-125'
              : move
                ? 'cursor-pointer hover:brightness-125'
                : isOwnTurnPiece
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
            {8 - row}
          </span>
        )}
        {rVisIdx === 7 && (
          <span className="pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-mono font-semibold text-[#C8C0B0]/70 leading-none z-10">
            {FILES[col]}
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
            key={isLastTo ? `${piece.id}-${row}-${col}` : piece.id}
            className={[
              'pointer-events-none absolute inset-[5%] z-20 flex items-center justify-center transition-transform duration-150 piece-standee-90',
              isSelected ? 'scale-110 -translate-y-0.5' : '',
              isLastTo && !isSelected ? 'animate-piece-land' : '',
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
        {vfx && (
          <div
            key={vfx.id}
            className="pointer-events-none absolute -inset-2 z-40 flex items-center justify-center animate-vfx-burst"
            aria-hidden="true"
          >
            <div className="w-14 h-14 rounded-full border-2 border-[#E8C96B] bg-[#C23B3B]/35 flex items-center justify-center text-xl text-[#F6DE8D] shadow-[0_0_28px_rgba(232,201,107,0.9)]">
              {vfx.vfxId === 'iron_maiden'
                ? '⛓'
                : vfx.vfxId === 'belfry_collapse'
                  ? '❖'
                  : vfx.vfxId === 'sovereign_crown'
                    ? '♛'
                    : vfx.vfxId === 'crypt_rise'
                      ? '☠'
                      : '✦'}
            </div>
          </div>
        )}
      </button>
    );
  },
);
BoardSquare.displayName = 'BoardSquare';

export const ChessBoard45: React.FC<ChessBoard45Props> = React.memo(
  ({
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
    const buttonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
    const stateRef = useRef(state);
    stateRef.current = state;

    // Reusable 0.5s Piece Hover Inspector state
    const hoverTimerRef = useRef<number | null>(null);
    const [hoveredPiece, setHoveredPiece] = useState<{
      info: PieceInspectionData;
      x: number;
      y: number;
    } | null>(null);

    const clearPieceHover = useCallback(() => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
      setHoveredPiece((prev) => (prev === null ? null : null));
    }, []);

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
    }, [state.board, state.turn, state.roundNumber, clearPieceHover]);

    const schedulePieceHover = useCallback(
      (row: number, col: number, e: React.MouseEvent<HTMLButtonElement>) => {
        clearPieceHover();
        const curState = stateRef.current;
        const piece = curState.board[row][col];
        if (!piece) return;
        const clientX = e.clientX;
        const clientY = e.clientY;
        hoverTimerRef.current = window.setTimeout(() => {
          const info = inspectPieceAt(stateRef.current, { row, col }, perspectiveColor, locale);
          if (info) {
            setHoveredPiece({ info, x: clientX, y: clientY });
          }
        }, HOVER_INSPECT_DELAY_MS);
      },
      [clearPieceHover, perspectiveColor, locale],
    );

    const registerButtonRef = useCallback((key: string, el: HTMLButtonElement | null) => {
      buttonRefs.current[key] = el;
    }, []);

    const handleSquarePress = useCallback(
      (row: number, col: number) => {
        clearPieceHover();
        onSquareClick({ row, col });
      },
      [clearPieceHover, onSquareClick],
    );

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent, row: number, col: number) => {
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
      },
      [perspectiveColor],
    );

    const rows = perspectiveColor === 'white' ? WHITE_AXIS : BLACK_AXIS;
    const cols = perspectiveColor === 'white' ? WHITE_AXIS : BLACK_AXIS;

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

    // O(1) Pre-indexed Sealed Squares Map
    const sealedMap = useMemo(() => {
      const map = new Map<string, SealedSquare>();
      for (const sq of state.sealedSquares) {
        map.set(`${sq.row},${sq.col}`, sq);
      }
      return map;
    }, [state.sealedSquares]);

    // O(1) Pre-indexed Owner-Visible Ritual Traps Map (NEVER shown to opponent!)
    const trapMap = useMemo(() => {
      const map = new Map<string, RitualTrap>();
      for (const tr of state.ritualTraps) {
        if (tr.owner === perspectiveColor || state.mode === 'sandbox') {
          map.set(`${tr.row},${tr.col}`, tr);
        }
      }
      return map;
    }, [state.ritualTraps, perspectiveColor, state.mode]);

    // O(1) Pre-indexed Vigil & Omen Delayed Effect Overlay Map
    const delayedMap = useMemo(() => {
      const map = new Map<string, DelayedCellInfo>();
      if (state.pendingDelayed.length === 0) return map;

      const mark = (r: number, c: number, item: PendingDelayedEffect, isCenter: boolean) => {
        if (r < 0 || r > 7 || c < 0 || c > 7) return;
        const k = `${r},${c}`;
        if (!map.has(k)) {
          map.set(k, { item, isCenter });
        }
      };

      for (const d of state.pendingDelayed) {
        if (d.row !== undefined && d.col !== undefined) {
          mark(d.row, d.col, d, true);
          if (d.secondRow !== undefined && d.secondCol !== undefined) {
            mark(d.secondRow, d.secondCol, d, true);
          }
          const rad =
            d.effectKey === 'candle_sanctuary'
              ? 1
              : d.effectKey === 'midnight_shroud' || d.effectKey === 'crimson_harvest'
                ? (d.radius ?? 1)
                : 0;
          if (rad > 0) {
            for (let dr = -rad; dr <= rad; dr++) {
              for (let dc = -rad; dc <= rad; dc++) {
                if (dr === 0 && dc === 0) continue;
                mark(d.row + dr, d.col + dc, d, false);
              }
            }
          }
          if (d.effectKey === 'belfry_collapse') {
            mark(d.row - 1, d.col, d, false);
            mark(d.row + 1, d.col, d, false);
            mark(d.row, d.col - 1, d, false);
            mark(d.row, d.col + 1, d, false);
          }
        }
        if (d.targetPieceId || d.effectKey === 'pawn_march' || d.effectKey === 'center_offering') {
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              const p = state.board[r][c];
              if (!p) continue;
              if (d.targetPieceId && p.id === d.targetPieceId) {
                mark(r, c, d, true);
              } else if (d.effectKey === 'pawn_march' && p.color === d.owner && p.type === 'pawn') {
                mark(r, c, d, true);
              } else if (
                d.effectKey === 'center_offering' &&
                (r === 3 || r === 4) &&
                p.color === d.owner
              ) {
                mark(r, c, d, true);
              }
            }
          }
        }
      }
      return map;
    }, [state.pendingDelayed, state.board]);

    const whiteKingInCheck = useMemo(() => isKingInCheck(state, 'white'), [state]);
    const blackKingInCheck = useMemo(() => isKingInCheck(state, 'black'), [state]);

    const selectedKey = selectedPos ? `${selectedPos.row},${selectedPos.col}` : '';
    const sandboxKey = sandboxSelectedSquare
      ? `${sandboxSelectedSquare.row},${sandboxSelectedSquare.col}`
      : '';
    const firstTargetKey = firstCardTarget
      ? `${firstCardTarget.row},${firstCardTarget.col}`
      : '';
    const lastFromKey = state.lastMove?.from
      ? `${state.lastMove.from.row},${state.lastMove.from.col}`
      : '';
    const lastToKey = state.lastMove?.to
      ? `${state.lastMove.to.row},${state.lastMove.to.col}`
      : '';
    const vfxKey = activeVfx ? `${activeVfx.pos.row},${activeVfx.pos.col}` : '';

    return (
      <div
        className={`relative flex items-center justify-center w-full select-none ${
          shakeBoard ? 'animate-board-shake' : ''
        }`}
      >
        {/* Pure radial candlelight pool beneath the stone altar (zero GPU blur filter pass) */}
        <div
          className="pointer-events-none absolute w-[520px] h-[280px] rounded-full opacity-30"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(212,175,55,0.34) 0%, rgba(194,59,59,0.12) 42%, transparent 72%)',
          }}
          aria-hidden="true"
        />

        {/* Carved Obsidian & Engraved Brass Altar Frame (Clean Flat 90° Top-Down) */}
        <div
          className={`relative p-1.5 sm:p-2 rounded-[6px] border-2 bg-gradient-to-b from-[#17151C] via-[#0F0E13] to-[#0A090D] board-surface-90 ${
            freeMoveMode
              ? 'border-[#A78BFA]/90 shadow-[0_0_24px_rgba(167,139,250,0.35)]'
              : 'border-[#D4AF37]/65'
          }`}
        >
          {/* Inner engraved brass trim line */}
          <div className="pointer-events-none absolute inset-[4px] border border-[#D4AF37]/25 rounded-[3px]" />

          {/* Corner Ornamental Brass Brackets */}
          <span className="pointer-events-none absolute top-1 left-1 w-3 h-3 border-t-2 border-l-2 border-[#E8C96B]" />
          <span className="pointer-events-none absolute top-1 right-1 w-3 h-3 border-t-2 border-r-2 border-[#E8C96B]" />
          <span className="pointer-events-none absolute bottom-1 left-1 w-3 h-3 border-b-2 border-l-2 border-[#E8C96B]" />
          <span className="pointer-events-none absolute bottom-1 right-1 w-3 h-3 border-b-2 border-r-2 border-[#E8C96B]" />

          {/* Strict 8x8 Equal-Square Grid sized cleanly for Mobile, Tablet, Laptop (720p), and Desktop (1440p) */}
          <div
            role="grid"
            aria-label="DARK QUEEN Chessboard"
            onMouseLeave={clearPieceHover}
            className="relative grid grid-cols-8 grid-rows-8 aspect-square dq-contain-layout w-[min(92vw,calc(100dvh-292px),368px)] h-[min(92vw,calc(100dvh-292px),368px)] sm:w-[min(74vw,calc(100dvh-352px),464px)] sm:h-[min(74vw,calc(100dvh-352px),464px)] lg:w-[min(calc(100vw-488px),calc(100dvh-382px),464px)] lg:h-[min(calc(100vw-488px),calc(100dvh-382px),464px)] xl:w-[min(calc(100vw-544px),calc(100dvh-386px),496px)] xl:h-[min(calc(100vw-544px),calc(100dvh-386px),496px)] border border-[#D4AF37]/50 bg-[#0B0A0F] shadow-[inset_0_0_24px_rgba(0,0,0,0.8)]"
          >
            {rows.map((r, rVisIdx) =>
              cols.map((c, cVisIdx) => {
                const key = `${r},${c}`;
                const piece = state.board[r][c];
                const isCheckedKingSquare =
                  piece?.type === 'king' &&
                  ((piece.color === 'white' && whiteKingInCheck) ||
                    (piece.color === 'black' && blackKingInCheck));

                return (
                  <BoardSquare
                    key={key}
                    row={r}
                    col={c}
                    rVisIdx={rVisIdx}
                    cVisIdx={cVisIdx}
                    piece={piece}
                    isSelected={selectedKey === key}
                    isSandboxSelected={sandboxKey === key}
                    isFirstCardTarget={firstTargetKey === key}
                    isLastFrom={lastFromKey === key}
                    isLastTo={lastToKey === key}
                    isCardTarget={targetSet.has(key)}
                    isCheckedKingSquare={Boolean(isCheckedKingSquare)}
                    isOwnTurnPiece={Boolean(piece && piece.color === state.turn)}
                    freeMoveMode={freeMoveMode}
                    move={moveMap.get(key)}
                    sealed={sealedMap.get(key)}
                    trap={trapMap.get(key)}
                    delayed={delayedMap.get(key)}
                    vfx={vfxKey === key ? activeVfx : null}
                    locale={locale}
                    registerButtonRef={registerButtonRef}
                    onHoverEnter={schedulePieceHover}
                    onHoverLeave={clearPieceHover}
                    onClickSquare={handleSquarePress}
                    onKeyDownSquare={handleKeyDown}
                  />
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
  },
);
ChessBoard45.displayName = 'ChessBoard45';
