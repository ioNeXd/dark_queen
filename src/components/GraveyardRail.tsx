/**
 * Left-Side Graveyard (Cemitério / Ossuário) Panel for DARK QUEEN.
 * - Always displays the player's fallen pieces grouped by type (Queen, Rook, Bishop, Knight, Pawn)
 *   so players immediately know what they lost and what can be revived with resurrection cards.
 * - Highlights eligible pieces whenever a resurrection card is selected (and lets the player click directly).
 * - Includes a compact enemy casualties strip at the bottom with zero scrolling.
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

const REVIVABLE_ORDER: PieceType[] = ['queen', 'rook', 'bishop', 'knight', 'pawn'];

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

export const GraveyardRail: React.FC<GraveyardRailProps> = ({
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
  const myFallenLabel =
    locale === 'pt-BR' ? 'Suas Peças (Revivíveis)' : 'Your Fallen (Revivable)';
  const enemyFallenLabel =
    locale === 'pt-BR' ? 'Capturadas do Inimigo' : 'Enemy Casualties';
  const emptyMineLabel =
    locale === 'pt-BR' ? 'Nenhuma peça sua caiu.' : 'None of your pieces have fallen.';
  const pickHint =
    locale === 'pt-BR' ? 'Clique para reviver' : 'Click to revive';

  return (
    <aside
      aria-label={titleLabel}
      data-testid="graveyard-panel"
      className={[
        'flex flex-col bg-gradient-to-b from-[#131219]/95 to-[#0B0A0F]/95 border border-[#D4AF37]/40 rounded-[5px] shadow-[0_14px_38px_rgba(0,0,0,0.72)] overflow-hidden select-none',
        compactDrawer ? 'w-full' : 'w-[216px] xl:w-[238px]',
      ].join(' ')}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#D4AF37]/25 bg-[#15131C]/90">
        <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-[#E8C96B]">
          {titleLabel}
        </span>
        <span className="font-mono text-[11px] text-[#9E978E] tabular-nums">
          {myGraveyard.length}
        </span>
      </div>

      {/* Player's Fallen (Revivable) Pieces */}
      <div className="p-2.5 space-y-1.5 border-b border-[#D4AF37]/20">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#B8B2A6]">
          <span>{myFallenLabel}</span>
          {isPickingGraveyard && (
            <span className="text-[#F6DE8D] font-semibold">{pickHint}</span>
          )}
        </div>

        {myGraveyard.length === 0 ? (
          <div className="py-3 text-center text-[11px] text-[#857F8D]">
            {emptyMineLabel}
          </div>
        ) : (
          <div className="space-y-1">
            {REVIVABLE_ORDER.map((pt) => {
              const count = myCounts[pt];
              const isEligible = isPickingGraveyard && eligibleGraveyardTypes.includes(pt);
              const interactive = Boolean(isEligible && onPickGraveyardType);

              const rowClasses = [
                'w-full flex items-center justify-between px-2 py-1 rounded-[3px] border transition-colors',
                isEligible
                  ? 'bg-[#261E0F] border-[#E8C96B] text-[#FFE8A3] cursor-pointer hover:bg-[#322713] shadow-[0_0_12px_rgba(212,175,55,0.28)]'
                  : count > 0
                    ? 'bg-[#17151E]/90 border-[#D4AF37]/30 text-[#F4EFE6]'
                    : 'bg-[#0E0D13]/60 border-[#D4AF37]/10 text-[#6F6A78] opacity-55',
              ].join(' ');

              if (interactive) {
                return (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => onPickGraveyardType?.(pt)}
                    className={rowClasses}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <WoodcutChessPiece
                        type={pt}
                        color={perspectiveColor}
                        className="w-5 h-5 shrink-0"
                      />
                      <span className="text-xs font-medium truncate">{t.pieces[pt]}</span>
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-[#F6DE8D]">
                      ×{count}
                    </span>
                  </button>
                );
              }

              return (
                <div key={pt} className={rowClasses}>
                  <span className="flex items-center gap-2 min-w-0">
                    <WoodcutChessPiece
                      type={pt}
                      color={perspectiveColor}
                      className="w-5 h-5 shrink-0"
                    />
                    <span className="text-xs font-medium truncate">{t.pieces[pt]}</span>
                  </span>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      count > 0 ? 'text-[#E8C96B]' : 'text-[#5C5766]'
                    }`}
                  >
                    ×{count}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact Enemy Casualties Strip */}
      <div className="px-2.5 py-2 bg-[#0E0D14]/80">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#9E978E] mb-1.5">
          <span>{enemyFallenLabel}</span>
          <span className="font-mono tabular-nums text-[#C9A8A8]">{enemyGraveyard.length}</span>
        </div>
        {enemyGraveyard.length === 0 ? (
          <div className="text-[10px] text-[#6F6A78] text-center py-0.5">—</div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {REVIVABLE_ORDER.filter((pt) => enemyCounts[pt] > 0).map((pt) => (
              <span
                key={pt}
                title={t.pieces[pt]}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] bg-[#18131A] border border-[#C23B3B]/35 text-[10px] font-mono text-[#E8C96B]"
              >
                <WoodcutChessPiece
                  type={pt}
                  color={opponentColor}
                  className="w-4 h-4 shrink-0"
                />
                <span>×{enemyCounts[pt]}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
