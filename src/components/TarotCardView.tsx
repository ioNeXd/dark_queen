/**
 * Collector-Grade Woodcut Gothic Tarot Card Component for DARK QUEEN.
 * - `handMinimal`: Used in the player's hand — displays ONLY the full-bleed Gothic
 *   woodcut artwork, sculpted corner Mana Cost, and card name (no numbers, no slot index,
 *   no description text; full details appear cleanly on hover via CardHoverInspector).
 * - Default (Catalog / Inspector): Displays full artwork, cost, name, timing, and effect text.
 */

import React from 'react';
import { getCardArtPlate } from '../data/cardArtwork';
import { getDict, pickText } from '../i18n';
import type { CardDefinition, Locale } from '../game/types';

interface TarotCardViewProps {
  card: CardDefinition;
  locale: Locale;
  playable?: boolean;
  selected?: boolean;
  handMinimal?: boolean;
  showFullDescription?: boolean;
  onClick?: () => void;
  onHoverCard?: (card: CardDefinition | null) => void;
  ariaLabel?: string;
}

const TIMING_FRAME: Record<
  CardDefinition['timing'],
  { border: string; text: string; topGlow: string }
> = {
  instant: {
    border: 'border-[#D4AF37]/70',
    text: 'text-[#F6DE8D]',
    topGlow: 'from-[#D4AF37]/20',
  },
  ritual: {
    border: 'border-[#C23B3B]/75',
    text: 'text-[#F29C9C]',
    topGlow: 'from-[#C23B3B]/25',
  },
  vigil: {
    border: 'border-[#E8C96B]/80',
    text: 'text-[#FFE48F]',
    topGlow: 'from-[#E8C96B]/22',
  },
  omen: {
    border: 'border-[#D46A6A]/80',
    text: 'text-[#F5B0B0]',
    topGlow: 'from-[#C23B3B]/28',
  },
};

export const TarotCardView: React.FC<TarotCardViewProps> = ({
  card,
  locale,
  playable = true,
  selected = false,
  handMinimal = false,
  showFullDescription = false,
  onClick,
  onHoverCard,
  ariaLabel,
}) => {
  const t = getDict(locale);
  const style = TIMING_FRAME[card.timing];
  const plate = getCardArtPlate(card);
  const timingLabel = t.timing[card.timing];
  const cardName = pickText(card.name, locale);
  const cardDesc = pickText(card.description, locale);

  const Tag = onClick ? 'button' : 'div';

  // MINIMALIST HAND CARD: Art + Cost + Name ONLY (Description strictly on Hover!)
  if (handMinimal) {
    return (
      <Tag
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        onMouseEnter={() => onHoverCard?.(card)}
        onMouseLeave={() => onHoverCard?.(null)}
        onFocus={() => onHoverCard?.(card)}
        onBlur={() => onHoverCard?.(null)}
        data-card-id={card.id}
        data-card-playable={playable ? 'true' : 'false'}
        aria-label={ariaLabel ?? `${cardName} — ${card.cost} Mana — ${timingLabel}. ${cardDesc}`}
        className={[
          'group relative flex flex-col shrink-0 text-left select-none rounded-[5px] border transition-all duration-150 overflow-hidden',
          'w-[82px] h-[112px] sm:w-[94px] sm:h-[124px] lg:w-[100px] lg:h-[130px]',
          'bg-[#0B0A0F] text-[#F4EFE6] shadow-[0_10px_24px_rgba(0,0,0,0.82)]',
          selected
            ? 'border-[#FFE28A] ring-2 ring-[#E8C96B] -translate-y-3 z-30 shadow-[0_16px_34px_rgba(0,0,0,0.92),0_0_24px_rgba(212,175,55,0.45)]'
            : playable
              ? `${style.border} hover:border-[#F6DE8D] hover:-translate-y-2.5 hover:z-20 hover:shadow-[0_16px_32px_rgba(0,0,0,0.9),0_0_18px_rgba(212,175,55,0.3)]`
              : 'border-[#2D2B36] opacity-65 hover:opacity-95 hover:-translate-y-1.5 hover:z-20',
          onClick ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C96B]' : '',
        ].join(' ')}
      >
        {/* Inner ornate gold hairline */}
        <div className="pointer-events-none absolute inset-[3px] border border-[#D4AF37]/30 rounded-[3px] z-20" />

        {/* Full-bleed Gothic Woodcut Artwork */}
        <img
          src={plate.imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:brightness-110"
          style={{
            objectPosition: plate.objectPosition,
            transform: `scale(${plate.scale})`,
            filter: plate.filter,
          }}
        />

        {/* Atmospheric top & bottom scrim for razor-sharp Cost & Name legibility */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,8,10,0.42) 0%, transparent 28%, rgba(8,8,10,0.22) 55%, rgba(8,8,10,0.95) 86%, rgba(8,8,10,0.99) 100%)',
          }}
        />

        {/* Sculpted Mana Cost Gem (Top-Left ONLY — no numbers/indices anywhere else!) */}
        <span
          className="absolute top-1.5 left-1.5 z-10 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded-[2px] border border-[#E8C96B]/90 bg-[#09090D]/92 font-mono text-[11px] font-bold text-[#F6DE8D] tabular-nums shadow-[0_3px_8px_rgba(0,0,0,0.9)]"
          title={`${card.cost} Mana`}
        >
          {card.cost}
        </span>

        {/* Card Name anchored cleanly at bottom */}
        <div className="relative mt-auto z-10 px-1.5 pb-1.5 pt-3 text-center">
          <div className="font-display text-[10px] sm:text-[10.5px] font-bold leading-[1.15] tracking-wide text-[#F4EFE6] line-clamp-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]">
            {cardName}
          </div>
        </div>
      </Tag>
    );
  }

  // CATALOG / INSPECTOR FULL CARD
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      onMouseEnter={() => onHoverCard?.(card)}
      onMouseLeave={() => onHoverCard?.(null)}
      onFocus={() => onHoverCard?.(card)}
      onBlur={() => onHoverCard?.(null)}
      aria-label={ariaLabel ?? `${cardName} — ${card.cost} Mana — ${timingLabel}. ${cardDesc}`}
      className={[
        'group relative flex flex-col text-left select-none rounded-[5px] border transition-all duration-150 overflow-hidden w-full',
        'bg-gradient-to-b from-[#17151D] via-[#100F15] to-[#0A090E] text-[#F4EFE6]',
        'shadow-[0_12px_26px_rgba(0,0,0,0.78)]',
        selected
          ? 'border-[#F6DE8D] ring-2 ring-[#E8C96B]/90 shadow-[0_16px_32px_rgba(0,0,0,0.92),0_0_20px_rgba(212,175,55,0.35)]'
          : playable
            ? `${style.border} hover:border-[#F6DE8D] hover:-translate-y-1 hover:shadow-[0_16px_30px_rgba(0,0,0,0.9)]`
            : 'border-[#2D2B36] opacity-75',
        onClick ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C96B]' : '',
      ].join(' ')}
    >
      {/* Inner ornate gold hairline border */}
      <div className="pointer-events-none absolute inset-[3px] border border-[#D4AF37]/30 rounded-[3px] z-20" />

      {/* Full-Bleed Woodcut Illustration Window */}
      <div className="relative w-full h-[126px] overflow-hidden bg-[#08080A] border-b border-[#D4AF37]/35">
        <img
          src={plate.imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:brightness-110"
          style={{
            objectPosition: plate.objectPosition,
            transform: `scale(${plate.scale})`,
            filter: plate.filter,
          }}
        />

        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${style.topGlow} via-transparent to-[#0B0A0F]/95`}
        />

        {/* Top-Left Mana Cost Diamond */}
        <span
          className="absolute top-1.5 left-1.5 z-10 inline-flex items-center justify-center min-w-[24px] h-[22px] px-1.5 rounded-[2px] border border-[#E8C96B]/85 bg-[#09090D]/92 font-mono text-[11px] font-bold text-[#F6DE8D] tabular-nums shadow-[0_3px_8px_rgba(0,0,0,0.85)]"
          title={`${card.cost} Mana`}
        >
          {card.cost}
        </span>

        {/* Supreme Star Emblem (only for Supreme ★ cards) */}
        {card.isSupreme && (
          <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-[2px] bg-[#09090D]/88 border border-[#E8C96B]/60 text-[10px] text-[#F6DE8D]">
            ★
          </span>
        )}

        {/* Card Name anchored cleanly on dark bottom scrim */}
        <div className="absolute bottom-1 inset-x-2 z-10">
          <div className="font-display text-[13px] font-bold leading-tight text-[#F4EFE6] line-clamp-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)]">
            {cardName}
          </div>
        </div>
      </div>

      {/* Lower Engraved Typography Plate */}
      <div className="px-2.5 pt-2 pb-2.5 space-y-1">
        <div className="flex items-center justify-between gap-1 text-[9.5px] font-semibold tracking-wide">
          <span className={style.text}>{timingLabel}</span>
          <span className="text-[#9E978E] truncate">{t.families[card.family]}</span>
        </div>

        <p
          className={[
            'text-[#D2CCC0] leading-snug',
            showFullDescription ? 'text-xs' : 'text-[11px] line-clamp-3 min-h-[44px]',
          ].join(' ')}
        >
          {cardDesc}
        </p>
      </div>
    </Tag>
  );
};
