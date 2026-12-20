/**
 * Left-Side Always-Open Symmetric Graveyard (Cemitério) Panel for DARK QUEEN.
 * - Identical presentation for Adversário (top) and Aliados (bottom), including slain Kings.
 * - Highlights eligible ally pieces whenever a resurrection card is active so players can click directly.
 */

import React from 'react';
import { getDict } from '../i18n';
import type { GameState, Locale, PieceType, PlayerColor } from '../game/types';
import { WoodcutChessPiece } from './WoodcutArt';

interface GraveyardRailProps {
  state: GameState;
  perspectiveColor: PlayerColor;
  opponentColor: PlayerColor;
  locale: Locale;
  eligibleGraveyardTypes?: PieceType[];
  isPickingGraveyard?: boolean;
  onPickGraveyardType?: (pt: PieceType) => void;
  compactDrawer?: boolean;
}

const GRAVEYARD_ORDER: PieceType[] = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];

function countPieces(list: PieceType[]): Record<PieceType, number> {
  const counts: Record<PieceType, number> = {
    king: 0,
    queen: 0,
    rook: 0,
    bishop: 0,
    knight: 0,
    pawn: 0,
  };
  for (const pt of list) {
    counts[pt] = (counts[pt] ?? 0) + 1;
  }
  return counts;
}

export const GraveyardRail: React.FC<GraveyardRailProps> = React.memo(({
  state,
  perspectiveColor,
  opponentColor,
  locale,
  eligibleGraveyardTypes = [],
  isPickingGraveyard = false,
  onPickGraveyardType,
  compactDrawer = false,
}) => {
  const t = getDict(locale);
  const myGraveyard = state.players[perspectiveColor].graveyard;
  const enemyGraveyard = state.players[opponentColor].graveyard;

  const myCounts = countPieces(myGraveyard);
  const enemyCounts = countPieces(enemyGraveyard);

  const titleLabel = locale === 'pt-BR' ? 'Cemitério' : 'Graveyard';
  const enemyFallenLabel = locale === 'pt-BR' ? 'Adversário' : 'Opponent';
  const myFallenLabel = locale === 'pt-BR' ? 'Aliados' : 'Allies';
  const pickHint = locale === 'pt-BR' ? 'Reviver' : 'Revive';

  const renderHalf = (
    color: PlayerColor,
    counts: Record<PieceType, number>,
    total: number,
    label: string,
    isAlly: boolean,
  ) => (
    <div
      className={`p-2 space-y-1.5 ${
        isAlly ? 'bg-[#100F16]/85' : 'bg-[#130E13]/85 border-b border-[#D4AF37]/25'
      }`}
    >
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wider">
        <span className={isAlly ? 'text-[#E8C96B] font-semibold' : 'text-[#E59898] font-semibold'}>
          {label}
        </span>
        <div className="flex items-center gap-1.5">
          {isAlly && isPickingGraveyard && (
            <span className="text-[#F6DE8D] font-bold animate-pulse">{pickHint}</span>
          )}
          <span className="font-mono text-[#B8B2A6] tabular-nums">☠ {total}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1">
        {GRAVEYARD_ORDER.map((pt) => {
          const count = counts[pt];
          const isEligible = isAlly && isPickingGraveyard && eligibleGraveyardTypes.includes(pt);
          const interactive = Boolean(isEligible && onPickGraveyardType);
          const isSlainKing = pt === 'king' && count > 0;

          const cellClasses = [
            'w-full flex items-center justify-between px-1.5 py-1 rounded-[3px] border transition-colors min-w-0',
            isEligible
              ? 'bg-[#261E0F] border-[#E8C96B] text-[#FFE8A3] cursor-pointer hover:bg-[#322713] shadow-[0_0_10px_rgba(212,175,55,0.3)]'
              : isSlainKing
                ? 'bg-[#2B1014] border-[#E05252]/75 text-[#FCA5A5]'
                : count > 0
                  ? isAlly
                    ? 'bg-[#17151E]/95 border-[#D4AF37]/35 text-[#F4EFE6]'
                    : 'bg-[#1A1318]/95 border-[#C23B3B]/40 text-[#F4EFE6]'
                  : 'bg-[#0D0C12]/60 border-[#D4AF37]/10 text-[#6F6A78] opacity-45',
          ].join(' ');

          const content = (
            <>
              <span className="flex items-center gap-1 min-w-0">
                <WoodcutChessPiece type={pt} color={color} className="w-4 h-4 shrink-0" />
                <span className="text-[10.5px] font-medium truncate">{t.pieces[pt]}</span>
              </span>
              <span
                className={`font-mono text-[10.5px] font-bold tabular-nums shrink-0 ml-1 ${
                  isSlainKing
                    ? 'text-[#F87171]'
                    : count > 0
                      ? isAlly
                        ? 'text-[#F6DE8D]'
                        : 'text-[#F29C9C]'
                      : 'text-[#5C5766]'
                }`}
              >
                ×{count}
              </span>
            </>
          );

          if (interactive) {
            return (
              <button
                key={pt}
                type="button"
                onClick={() => onPickGraveyardType?.(pt)}
                className={cellClasses}
              >
                {content}
              </button>
            );
          }

          return (
            <div key={pt} className={cellClasses}>
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside
      aria-label={titleLabel}
      data-testid="graveyard-panel"
      className={[
        'flex flex-col bg-gradient-to-b from-[#131219]/95 to-[#0B0A0F]/95 border border-[#D4AF37]/40 rounded-[5px] shadow-[0_14px_38px_rgba(0,0,0,0.72)] overflow-hidden select-none',
        compactDrawer ? 'w-full' : 'w-full max-h-[min(420px,calc(100dvh-336px))] overflow-y-auto',
      ].join(' ')}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#D4AF37]/25 bg-[#15131C]/90">
        <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-[#E8C96B]">
          {titleLabel}
        </span>
        <span className="font-mono text-[10px] text-[#9E978E] tabular-nums">
          {enemyGraveyard.length + myGraveyard.length}
        </span>
      </div>

      {/* Top Half: Adversário (identical structure to Aliados) */}
      {renderHalf(opponentColor, enemyCounts, enemyGraveyard.length, enemyFallenLabel, false)}

      {/* Bottom Half: Aliados (revivable pieces) */}
      {renderHalf(perspectiveColor, myCounts, myGraveyard.length, myFallenLabel, true)}
    </aside>
  );
});
GraveyardRail.displayName = 'GraveyardRail';
