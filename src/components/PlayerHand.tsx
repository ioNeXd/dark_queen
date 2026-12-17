/**
 * Sleek Compact Player Altar HUD & Always-Centered Collector Tarot Hand for DARK QUEEN.
 * - Compact player HUD matching Opponent Altar's refined proportions (fits 100% in 1 viewport!)
 * - Always visible hand (no Raise/Lower toggle) with cards strictly centered under the chessboard
 *   regardless of hand count (1, 2, 3... up to 8 cards)
 * - Minimalist hand cards (Art + Mana Cost + Name ONLY; full description on hover)
 * - Inline Targeting / Graveyard Revival Strip + Owner-Only Candle Burn Overlay
 */

import React from 'react';
import { getCardById } from '../data/cards';
import { formatTemplate, getDict, pickText } from '../i18n';
import type {
  CardDefinition,
  Locale,
  PieceType,
  PlayerState,
  TurnPhase,
} from '../game/types';
import { TarotCardView } from './TarotCardView';
import { WoodcutChessPiece } from './WoodcutArt';

interface PlayerHandProps {
  player: PlayerState;
  locale: Locale;
  isMyTurn: boolean;
  turnPhase: TurnPhase;
  canPlayAtIndex: (idx: number) => boolean;
  selectedCardIndex: number | null;
  onSelectCard: (idx: number) => void;
  onHoverCard: (card: CardDefinition | null) => void;
  onCancelTargeting: () => void;
  onPassTurn: () => void;
  targetingCard: CardDefinition | null;
  targetingStep: 'none' | 'choose_graveyard' | 'first_target' | 'second_target';
  eligibleGraveyardTypes: PieceType[];
  onPickGraveyardType: (type: PieceType) => void;
  ownerBurnCard: CardDefinition | null;
}

export const PlayerHand: React.FC<PlayerHandProps> = ({
  player,
  locale,
  isMyTurn,
  turnPhase,
  canPlayAtIndex,
  selectedCardIndex,
  onSelectCard,
  onHoverCard,
  onCancelTargeting,
  onPassTurn,
  targetingCard,
  targetingStep,
  eligibleGraveyardTypes,
  onPickGraveyardType,
  ownerBurnCard,
}) => {
  const t = getDict(locale);
  const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
  const handCount = player.hand.length;

  return (
    <section
      aria-label={t.hud.yourHand}
      data-testid="player-hand"
      className="relative z-30 w-full flex flex-col items-center px-2 sm:px-4 pb-1.5"
    >
      {/* Owner-Only Candle Burn Overlay (reveals exact card burned at 8/8) */}
      {ownerBurnCard && (
        <div
          role="status"
          className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center p-4"
        >
          <div className="flex flex-col items-center gap-2.5 p-4 bg-[#0D0B0E]/96 border-2 border-[#C23B3B] rounded-[5px] shadow-[0_0_54px_rgba(194,59,59,0.6)] animate-card-burn">
            <div className="text-xs font-display tracking-widest uppercase text-[#F29C9C] flex items-center gap-1.5">
              <span>🕯</span>
              <span>
                {formatTemplate(t.hud.youBurnedCard, {
                  card: pickText(ownerBurnCard.name, locale),
                })}
              </span>
            </div>
            <div className="w-[176px]">
              <TarotCardView card={ownerBurnCard} locale={locale} playable={false} />
            </div>
          </div>
        </div>
      )}

      {/* Compact Targeting / Graveyard Selection Strip (floats cleanly without shifting layout) */}
      {targetingCard && (
        <div className="mb-1.5 w-full max-w-[780px] px-3 py-1.5 bg-gradient-to-r from-[#211A0E]/96 via-[#16131C]/96 to-[#211A0E]/96 border border-[#F6DE8D] rounded-[4px] flex flex-wrap items-center justify-between gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[#F6DE8D] font-display text-xs font-bold uppercase tracking-wider shrink-0">
              {pickText(targetingCard.name, locale)}:
            </span>
            <span className="text-xs text-[#F4EFE6]">
              {targetingStep === 'choose_graveyard'
                ? t.hud.chooseGraveyard
                : targetingStep === 'second_target'
                  ? t.hud.secondTargetPrompt
                  : t.hud.targetingPrompt}
            </span>
          </div>

          {targetingStep === 'choose_graveyard' && (
            <div className="flex items-center gap-1.5">
              {eligibleGraveyardTypes.map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => onPickGraveyardType(pt)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] bg-[#1E1A12] hover:bg-[#2E2618] border border-[#D4AF37] rounded-[3px] text-xs font-medium text-[#F4EFE6] cursor-pointer"
                >
                  <span className="w-4 h-4 inline-block">
                    <WoodcutChessPiece type={pt} color={player.color} />
                  </span>
                  <span>{t.pieces[pt]}</span>
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onCancelTargeting}
            className="px-2.5 py-1 min-h-[32px] text-[11px] font-semibold uppercase tracking-wider border border-[#C23B3B]/75 bg-[#241013] hover:bg-[#35171C] text-[#F4EFE6] rounded-[3px] cursor-pointer"
          >
            {t.hud.cancelTarget} (Esc)
          </button>
        </div>
      )}

      {/* Sleek Compact Player HUD Bar (matches Opponent Altar elegance, zero wasted space) */}
      <div className="relative w-full max-w-[780px] flex items-center justify-between gap-2 sm:gap-3 px-3 py-1.5 bg-gradient-to-b from-[#15131B]/95 via-[#0E0D13]/95 to-[#0A090E]/95 border border-[#D4AF37]/45 rounded-[5px] shadow-[0_10px_28px_rgba(0,0,0,0.78)]">
        {/* Corner hairline filigree matching Opponent Altar */}
        <span className="pointer-events-none absolute top-0.5 left-0.5 w-2 h-2 border-t border-l border-[#E8C96B]/70" />
        <span className="pointer-events-none absolute top-0.5 right-0.5 w-2 h-2 border-t border-r border-[#E8C96B]/70" />
        <span className="pointer-events-none absolute bottom-0.5 left-0.5 w-2 h-2 border-b border-l border-[#E8C96B]/70" />
        <span className="pointer-events-none absolute bottom-0.5 right-0.5 w-2 h-2 border-b border-r border-[#E8C96B]/70" />

        {/* Left: Brass Nameplate + Sculpted Blood Bar + Mana Crystals */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <span className="px-2 py-0.5 bg-gradient-to-b from-[#332814] to-[#1A140B] border border-[#E8C96B]/80 rounded-[2px] font-display text-[11px] font-bold tracking-[0.12em] text-[#FFE594] uppercase truncate max-w-[110px]">
            {player.displayName}
          </span>

          {/* Blood HP */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#E05252] text-xs" aria-hidden="true">
              ♥
            </span>
            <div className="hidden sm:block w-20 h-2 bg-[#161116] border border-[#C23B3B]/55 rounded-[2px] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#7A1818] via-[#B82F2F] to-[#E05252] transition-all duration-300"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="font-mono text-xs font-bold text-[#F4EFE6] tabular-nums">
              {player.hp}/{player.maxHp}
            </span>
          </div>

          {/* Mana Gems */}
          <div className="flex items-center gap-1.5">
            <span className="text-[#F6DE8D] text-xs" aria-hidden="true">
              ◆
            </span>
            <div className="hidden md:flex items-center gap-[2px] w-[78px]">
              {Array.from({ length: player.maxMana }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 flex-1 rounded-[1px] transition-all ${
                    idx < player.mana
                      ? 'bg-gradient-to-t from-[#9E7B1C] to-[#F6DE8D] shadow-[0_0_6px_rgba(232,201,107,0.65)]'
                      : 'bg-[#1D1B25] border border-[#2C2938]'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-xs font-bold text-[#F6DE8D] tabular-nums">
              {player.mana}/{player.maxMana}
            </span>
          </div>

          {/* Deck / Graveyard compact counter */}
          <span className="hidden lg:inline-block text-[11px] text-[#9E978E] font-mono tabular-nums">
            {player.deck.length} · ☠{player.graveyard.length}
          </span>
        </div>

        {/* Center: Compact Turn Phase Cue */}
        <div className="hidden md:flex items-center gap-1.5 text-[11px] shrink-0">
          {isMyTurn ? (
            <>
              <span
                className={`font-semibold ${
                  turnPhase === 'pre_move' ? 'text-[#F6DE8D]' : 'text-[#666070]'
                }`}
              >
                {locale === 'pt-BR' ? 'Mover' : 'Move'}
              </span>
              <span className="text-[#4F4A59]" aria-hidden="true">
                →
              </span>
              <span
                className={`font-semibold ${
                  turnPhase === 'post_move' ? 'text-[#F6DE8D]' : 'text-[#666070]'
                }`}
              >
                {locale === 'pt-BR' ? 'Ritual / Passar' : 'Ritual / Pass'}
              </span>
            </>
          ) : (
            <span className="text-[#A8A199]">{t.hud.opponentTurn}</span>
          )}
        </div>

        {/* Right: Sculpted Pass Turn CTA */}
        <button
          type="button"
          disabled={!isMyTurn || turnPhase !== 'post_move'}
          onClick={onPassTurn}
          data-testid="pass-turn-btn"
          className={[
            'px-3.5 py-1 min-h-[34px] text-[11px] font-display font-bold uppercase tracking-widest rounded-[3px] border transition-all whitespace-nowrap shrink-0',
            isMyTurn && turnPhase === 'post_move'
              ? 'bg-gradient-to-b from-[#E8C96B] to-[#C29B2B] hover:brightness-110 text-[#08080A] border-[#FFE594] shadow-[0_0_20px_rgba(212,175,55,0.5)] cursor-pointer'
              : 'bg-[#15141C] text-[#6E6A75] border-[#2C2A35] cursor-not-allowed',
          ].join(' ')}
        >
          {t.hud.passTurn}
        </button>
      </div>

      {/* Always-Visible, Always-Centered Minimalist Tarot Hand Row (aligned directly with chessboard center!) */}
      <div className="mt-1.5 w-full flex items-end justify-center min-h-[120px] sm:min-h-[132px]">
        {handCount === 0 ? (
          <div className="py-6 text-center text-xs text-[#7E7886] italic">
            {t.hud.yourHand}: 0 / 8
          </div>
        ) : (
          <div
            data-testid="centered-hand-row"
            className={[
              'flex items-end justify-center max-w-full px-1',
              handCount >= 7
                ? '-space-x-2.5 sm:-space-x-1 md:space-x-0 md:gap-1.5'
                : handCount >= 5
                  ? '-space-x-1.5 sm:space-x-0 sm:gap-1.5 lg:gap-2'
                  : 'gap-2 sm:gap-2.5',
            ].join(' ')}
          >
            {player.hand.map((cardId, idx) => {
              const card = getCardById(cardId);
              if (!card) return null;
              const playable = isMyTurn && canPlayAtIndex(idx);
              const selected = selectedCardIndex === idx;
              return (
                <TarotCardView
                  key={`${cardId}-${idx}`}
                  card={card}
                  locale={locale}
                  playable={playable}
                  selected={selected}
                  handMinimal
                  onClick={() => onSelectCard(idx)}
                  onHoverCard={onHoverCard}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
