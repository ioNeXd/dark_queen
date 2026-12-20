/**
 * Collector-Grade Woodcut Gothic Tarot Card Component for DARK QUEEN.
 * Distinct per-timing signature auras:
 * - Instantânea (instant): Golden-yellow glow
 * - Ritual (ritual): Crimson blood-red glow
 * - Vigília (vigil): Spectral sapphire blue glow & blue accents
 * - Presságio (omen): Dark burnt-orange funerary death-ember glow
 *
 * - `handMinimal`: Used in the player's hand — displays ONLY full-bleed woodcut artwork,
 *   sculpted corner Mana Cost, and card name (full details appear on hover via CardHoverInspector).
 * - Default (Catalog / Inspector): Displays full artwork, cost, name, timing, and effect text.
 */

import React from 'react';
import { getCardArtPlate } from '../data/cardArtwork';
import { getDict, pickText } from '../i18n';
import type { CardDefinition, Locale } from '../game/types';
import { EffectRichText } from './EffectRichText';

interface TarotCardViewProps {
  card: CardDefinition;
  locale: Locale;
  playable?: boolean;
  selected?: boolean;
  handMinimal?: boolean;
  showFullDescription?: boolean;
  unplayableReason?: string;
  onClick?: () => void;
  onHoverCard?: (card: CardDefinition | null, unplayableReason?: string) => void;
  ariaLabel?: string;
}

export const TIMING_AURA: Record<
  CardDefinition['timing'],
  {
    borderPlayable: string;
    borderMuted: string;
    borderSelected: string;
    innerHairline: string;
    costGem: string;
    text: string;
    topGlow: string;
    mutedShadow: string;
    ambientShadow: string;
    hoverShadow: string;
    selectedShadow: string;
    edgeSheen: string;
  }
> = {
  // Amarelo dourado (Súbito)
  instant: {
    borderPlayable: 'border-[#E8C96B]/95 hover:border-[#FFE89C]',
    borderMuted: 'border-[#5A5240]/70',
    borderSelected: 'border-[#FFF0B3] ring-2 ring-[#F6DE8D]',
    innerHairline: 'border-[#F6DE8D]/45',
    costGem: 'border-[#E8C96B]/95 text-[#F6DE8D]',
    text: 'text-[#F6DE8D]',
    topGlow: 'from-[#E8C96B]/30',
    mutedShadow: 'shadow-[0_6px_12px_rgba(0,0,0,0.75)]',
    ambientShadow: 'shadow-[0_10px_24px_rgba(0,0,0,0.84),0_0_17px_rgba(232,201,107,0.44)]',
    hoverShadow: 'hover:shadow-[0_16px_32px_rgba(0,0,0,0.92),0_0_26px_rgba(246,222,141,0.65)]',
    selectedShadow: 'shadow-[0_16px_36px_rgba(0,0,0,0.94),0_0_32px_rgba(246,222,141,0.78)]',
    edgeSheen: 'radial-gradient(ellipse at 50% 0%, rgba(246,222,141,0.28) 0%, transparent 65%)',
  },
  // Vermelho carmesim (Ritual)
  ritual: {
    borderPlayable: 'border-[#E04848]/95 hover:border-[#FF7575]',
    borderMuted: 'border-[#5B3538]/70',
    borderSelected: 'border-[#FF8A8A] ring-2 ring-[#EF4444]',
    innerHairline: 'border-[#EF5350]/48',
    costGem: 'border-[#E05252]/95 text-[#FFB8B8]',
    text: 'text-[#F87171]',
    topGlow: 'from-[#DC2626]/34',
    mutedShadow: 'shadow-[0_6px_12px_rgba(0,0,0,0.75)]',
    ambientShadow: 'shadow-[0_10px_24px_rgba(0,0,0,0.84),0_0_18px_rgba(220,58,58,0.5)]',
    hoverShadow: 'hover:shadow-[0_16px_32px_rgba(0,0,0,0.92),0_0_28px_rgba(239,68,68,0.72)]',
    selectedShadow: 'shadow-[0_16px_36px_rgba(0,0,0,0.94),0_0_34px_rgba(239,68,68,0.84)]',
    edgeSheen: 'radial-gradient(ellipse at 50% 0%, rgba(239,68,68,0.3) 0%, transparent 65%)',
  },
  // Azul espectral (Vigília)
  vigil: {
    borderPlayable: 'border-[#56B4F5]/95 hover:border-[#93D5FF]',
    borderMuted: 'border-[#334A5E]/70',
    borderSelected: 'border-[#A5DCFF] ring-2 ring-[#56B4F5]',
    innerHairline: 'border-[#60B5F5]/48',
    costGem: 'border-[#56B4F5]/95 text-[#BAE6FD]',
    text: 'text-[#7CC6FE]',
    topGlow: 'from-[#0284C7]/36',
    mutedShadow: 'shadow-[0_6px_12px_rgba(0,0,0,0.75)]',
    ambientShadow: 'shadow-[0_10px_24px_rgba(0,0,0,0.84),0_0_19px_rgba(78,168,222,0.54)]',
    hoverShadow: 'hover:shadow-[0_16px_32px_rgba(0,0,0,0.92),0_0_30px_rgba(96,181,245,0.76)]',
    selectedShadow: 'shadow-[0_16px_36px_rgba(0,0,0,0.94),0_0_34px_rgba(96,181,245,0.86)]',
    edgeSheen: 'radial-gradient(ellipse at 50% 0%, rgba(56,189,248,0.34) 0%, transparent 65%)',
  },
  // Laranja-escuro fúnebre (Presságio)
  omen: {
    borderPlayable: 'border-[#D95D1E]/95 hover:border-[#FB923C]',
    borderMuted: 'border-[#5A3928]/75',
    borderSelected: 'border-[#FB923C] ring-2 ring-[#EA580C]',
    innerHairline: 'border-[#D95D24]/50',
    costGem: 'border-[#D95D24]/95 text-[#FDBA74]',
    text: 'text-[#FB923C]',
    topGlow: 'from-[#9A3412]/48',
    mutedShadow: 'shadow-[0_6px_12px_rgba(0,0,0,0.75)]',
    ambientShadow: 'shadow-[0_12px_28px_rgba(0,0,0,0.96),0_0_20px_rgba(217,88,22,0.56)]',
    hoverShadow: 'hover:shadow-[0_18px_36px_rgba(0,0,0,0.98),0_0_30px_rgba(234,88,12,0.74)]',
    selectedShadow: 'shadow-[0_18px_38px_rgba(0,0,0,0.98),0_0_34px_rgba(249,115,22,0.84)]',
    edgeSheen:
      'radial-gradient(ellipse at 50% 0%, rgba(217,91,20,0.36) 0%, rgba(12,5,3,0.42) 55%, transparent 82%)',
  },
};

export const TarotCardView: React.FC<TarotCardViewProps> = React.memo(({
  card,
  locale,
  playable = true,
  selected = false,
  handMinimal = false,
  showFullDescription = false,
  unplayableReason,
  onClick,
  onHoverCard,
  ariaLabel,
}) => {
  const t = getDict(locale);
  const aura = TIMING_AURA[card.timing];
  const plate = getCardArtPlate(card);
  const timingLabel = t.timing[card.timing];
  const cardName = pickText(card.name, locale);
  const cardDesc = pickText(card.description, locale);

  const Tag = onClick ? 'button' : 'div';
  const isDimmed = !playable && !selected;

  // MINIMALIST HAND CARD: Art + Cost + Name ONLY (Description strictly on Hover!)
  if (handMinimal) {
    return (
      <Tag
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        onMouseEnter={() => onHoverCard?.(card, isDimmed ? unplayableReason : undefined)}
        onMouseLeave={() => onHoverCard?.(null)}
        onFocus={() => onHoverCard?.(card, isDimmed ? unplayableReason : undefined)}
        onBlur={() => onHoverCard?.(null)}
        data-card-id={card.id}
        data-card-timing={card.timing}
        data-card-playable={playable ? 'true' : 'false'}
        aria-label={ariaLabel ?? `${cardName} — ${card.cost} Mana — ${timingLabel}. ${cardDesc}`}
        className={[
          'group relative flex flex-col shrink-0 text-left select-none rounded-[5px] border transition-all duration-150 overflow-hidden',
          'w-[66px] h-[94px] sm:w-[86px] sm:h-[116px] lg:w-[92px] lg:h-[122px] xl:w-[98px] xl:h-[128px]',
          'bg-[#0B0A0F] text-[#F4EFE6]',
          selected
            ? `${aura.borderSelected} ${aura.selectedShadow} -translate-y-3 z-30`
            : playable
              ? `${aura.borderPlayable} ${aura.ambientShadow} ${aura.hoverShadow} hover:-translate-y-2.5 hover:z-20`
              : `${aura.borderMuted} ${aura.mutedShadow} opacity-45 grayscale-[60%] brightness-75 hover:opacity-85 hover:grayscale-[25%] hover:-translate-y-1.5 hover:z-20`,
          onClick ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C96B]' : '',
        ].join(' ')}
      >
        {/* Inner ornate timing-tinted hairline */}
        <div
          className={`pointer-events-none absolute inset-[3px] border ${
            isDimmed ? 'border-[#5C5766]/35' : aura.innerHairline
          } rounded-[3px] z-20`}
        />

        {/* Full-bleed Gothic Woodcut Artwork */}
        <img
          src={plate.imageUrl}
          alt=""
          width={560}
          height={750}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:brightness-110"
          style={{
            objectPosition: plate.objectPosition,
            transform: `scale(${plate.scale})`,
            filter: plate.filter,
          }}
        />

        {/* Per-timing atmospheric aura sheen (suppressed when dimmed) */}
        {!isDimmed && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: aura.edgeSheen }}
          />
        )}

        {/* Dimmed veil when unplayable */}
        {isDimmed && (
          <div className="pointer-events-none absolute inset-0 bg-[#07070A]/45 z-10" />
        )}

        {/* Atmospheric top & bottom scrim for razor-sharp Cost & Name legibility */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              card.timing === 'omen'
                ? 'linear-gradient(180deg, rgba(14,7,5,0.52) 0%, transparent 30%, rgba(12,6,5,0.34) 55%, rgba(8,6,7,0.96) 86%, rgba(6,5,6,0.99) 100%)'
                : 'linear-gradient(180deg, rgba(8,8,10,0.42) 0%, transparent 28%, rgba(8,8,10,0.22) 55%, rgba(8,8,10,0.95) 86%, rgba(8,8,10,0.99) 100%)',
          }}
        />

        {/* Sculpted Mana Cost Gem (Top-Left) */}
        <span
          className={`absolute top-1.5 left-1.5 z-20 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded-[2px] border bg-[#09090D]/92 font-mono text-[11px] font-bold tabular-nums shadow-[0_3px_8px_rgba(0,0,0,0.9)] ${
            isDimmed ? 'border-[#5C5766] text-[#9E978E]' : aura.costGem
          }`}
          title={`${card.cost} Mana`}
        >
          {card.cost}
        </span>

        {/* Card Name anchored cleanly at bottom */}
        <div className="relative mt-auto z-20 px-1.5 pb-1.5 pt-3 text-center">
          <div
            className={`font-display text-[8.5px] sm:text-[10.5px] font-bold leading-[1.15] tracking-normal sm:tracking-wide line-clamp-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.98)] ${
              isDimmed ? 'text-[#B8B2A6]' : 'text-[#F4EFE6]'
            }`}
          >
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
      data-card-timing={card.timing}
      aria-label={ariaLabel ?? `${cardName} — ${card.cost} Mana — ${timingLabel}. ${cardDesc}`}
      className={[
        'group relative flex flex-col text-left select-none rounded-[5px] border transition-all duration-150 overflow-hidden w-full',
        'bg-gradient-to-b from-[#17151D] via-[#100F15] to-[#0A090E] text-[#F4EFE6]',
        selected
          ? `${aura.borderSelected} ${aura.selectedShadow}`
          : playable
            ? `${aura.borderPlayable} ${aura.ambientShadow} ${aura.hoverShadow} hover:-translate-y-1`
            : `${aura.borderMuted} opacity-65 grayscale-[35%]`,
        onClick ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C96B]' : '',
      ].join(' ')}
    >
      {/* Inner ornate timing-tinted hairline border */}
      <div
        className={`pointer-events-none absolute inset-[3px] border ${aura.innerHairline} rounded-[3px] z-20`}
      />

      {/* Full-Bleed Woodcut Illustration Window */}
      <div className="relative w-full h-[126px] overflow-hidden bg-[#08080A] border-b border-[#D4AF37]/30">
        <img
          src={plate.imageUrl}
          alt=""
          width={560}
          height={750}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:brightness-110"
          style={{
            objectPosition: plate.objectPosition,
            transform: `scale(${plate.scale})`,
            filter: plate.filter,
          }}
        />

        <div
          className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${aura.topGlow} via-transparent to-[#0B0A0F]/95`}
        />

        {/* Top-Left Mana Cost Diamond */}
        <span
          className={`absolute top-1.5 left-1.5 z-10 inline-flex items-center justify-center min-w-[24px] h-[22px] px-1.5 rounded-[2px] border bg-[#09090D]/92 font-mono text-[11px] font-bold tabular-nums shadow-[0_3px_8px_rgba(0,0,0,0.85)] ${aura.costGem}`}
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
          <span className={aura.text}>{timingLabel}</span>
          <span className="text-[#9E978E] truncate">{t.families[card.family]}</span>
        </div>

        <p
          className={[
            'text-[#D2CCC0] leading-snug',
            showFullDescription ? 'text-xs' : 'text-[11px] line-clamp-3 min-h-[44px]',
          ].join(' ')}
        >
          <EffectRichText text={cardDesc} />
        </p>
      </div>
    </Tag>
  );
});
TarotCardView.displayName = 'TarotCardView';
