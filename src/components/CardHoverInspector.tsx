/**
 * Full-Detail Hover Card Inspector for DARK QUEEN.
 * Floating Collector's Tarot preview shown whenever hovering or focusing any card
 * in the player's hand or in the Played-Card History panel.
 * Displays full woodcut art, cost, timing rule, complete untruncated effect text,
 * and linked Supreme ★ Gothic Scene.
 */

import React from 'react';
import { getCardArtPlate } from '../data/cardArtwork';
import { EFFECTS_REGISTRY, extractMentionedEffectIds } from '../data/effectsRegistry';
import { SCENE_REGISTRY } from '../data/scenes';
import { getDict, pickText } from '../i18n';
import type { CardDefinition, Locale } from '../game/types';
import { EffectRichText } from './EffectRichText';
import { useHoveredCardInfo } from './hoverCardStore';
import { CardMotifIllustration } from './WoodcutArt';

interface CardHoverInspectorProps {
  card: CardDefinition | null;
  locale: Locale;
  contextNote?: string;
  unplayableReason?: string;
}

const TIMING_STYLE: Record<
  CardDefinition['timing'],
  { text: string; frame: string; hairline: string }
> = {
  instant: {
    text: 'text-[#F6DE8D]',
    frame: 'border-[#E8C96B] shadow-[0_24px_64px_rgba(0,0,0,0.95),0_0_30px_rgba(232,201,107,0.3)]',
    hairline: 'border-[#E8C96B]/35',
  },
  ritual: {
    text: 'text-[#F87171]',
    frame: 'border-[#DC4444] shadow-[0_24px_64px_rgba(0,0,0,0.95),0_0_32px_rgba(220,58,58,0.34)]',
    hairline: 'border-[#EF5350]/35',
  },
  vigil: {
    text: 'text-[#7CC6FE]',
    frame: 'border-[#4EA8DE] shadow-[0_24px_64px_rgba(0,0,0,0.95),0_0_32px_rgba(78,168,222,0.38)]',
    hairline: 'border-[#60B5F5]/40',
  },
  omen: {
    text: 'text-[#FB923C]',
    frame: 'border-[#C9581A] shadow-[0_24px_64px_rgba(0,0,0,0.98),0_0_34px_rgba(194,75,18,0.42)]',
    hairline: 'border-[#EA580C]/40',
  },
};

export const CardHoverInspector: React.FC<CardHoverInspectorProps> = React.memo(({
  card,
  locale,
  contextNote,
  unplayableReason,
}) => {
  if (!card) return null;

  const t = getDict(locale);
  const plate = getCardArtPlate(card);
  const cardName = pickText(card.name, locale);
  const cardDesc = pickText(card.description, locale);
  const scene = card.sceneId ? SCENE_REGISTRY[card.sceneId] : null;
  const tStyle = TIMING_STYLE[card.timing];
  const mentionedEffects = extractMentionedEffectIds(cardDesc).slice(0, 3);

  return (
    <aside
      aria-live="off"
      data-testid="card-hover-inspector"
      className={`pointer-events-none fixed left-4 top-1/2 -translate-y-1/2 z-50 w-[284px] rounded-[6px] bg-gradient-to-b from-[#16141C] via-[#0F0E14] to-[#0A090E] border-2 overflow-hidden transition-opacity duration-150 ${tStyle.frame}`}
    >
      {/* Inner ornate timing-tinted hairline */}
      <div className={`pointer-events-none absolute inset-[4px] border rounded-[3px] z-20 ${tStyle.hairline}`} />

      {/* Top Art Stage */}
      <div className="relative h-[164px] w-full overflow-hidden bg-[#08080A] border-b border-[#D4AF37]/40">
        <img
          src={plate.imageUrl}
          alt={cardName}
          width={560}
          height={750}
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          style={{
            objectPosition: plate.objectPosition,
            transform: `scale(${plate.scale})`,
            filter: plate.filter,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,8,10,0.52) 0%, transparent 32%, rgba(8,8,10,0.92) 100%)',
          }}
        />

        {/* Cost Mana Diamond */}
        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 px-2 py-1 bg-[#09090D]/92 border border-[#E8C96B] rounded-[3px] shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
          <span className="text-[11px] text-[#D4AF37]">◆</span>
          <span className="font-mono text-sm font-bold text-[#F6DE8D] tabular-nums leading-none">
            {card.cost}
          </span>
        </div>

        {/* Arcana Number & Motif Seal */}
        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5 px-2 py-1 bg-[#09090D]/90 border border-[#D4AF37]/45 rounded-[3px]">
          <CardMotifIllustration motif={card.artwork} className="w-4 h-4" />
          <span className="font-display text-[11px] tracking-widest text-[#E8C96B]">
            {card.romanNumeral && card.romanNumeral !== '★'
              ? `${card.isSupreme ? '★ ' : ''}${card.romanNumeral}`
              : card.isSupreme
                ? `★ #${card.number}`
                : `#${card.number}`}
          </span>
        </div>

        {/* Card Name sitting cleanly on bottom dark scrim */}
        <div className="absolute bottom-2 inset-x-3 z-10">
          {contextNote && (
            <div className="text-[10px] font-mono text-[#E8C96B] tracking-wide mb-0.5">
              {contextNote}
            </div>
          )}
          <h3 className="font-display text-base font-bold text-[#F4EFE6] tracking-wide leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {cardName}
          </h3>
        </div>
      </div>

      {/* Full Untruncated Effect & Timing Breakdown */}
      <div className="relative z-10 p-3.5 space-y-2">
        {/* Unplayable Reason Banner when card is dimmed */}
        {unplayableReason && (
          <div className="px-2.5 py-1.5 rounded-[3px] bg-[#241215] border border-[#E05252]/70 text-[11px] text-[#FCA5A5] font-medium leading-snug">
            🔒 {unplayableReason}
          </div>
        )}

        {/* Unboxed clean metadata line */}
        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          <span className={tStyle.text}>{t.timing[card.timing]}</span>
          <span className="text-[#5C5766]" aria-hidden="true">·</span>
          <span className="text-[#B8B2A6]">{t.families[card.family]}</span>
        </div>

        {/* Full Description with Color-Coded Effect Keywords (NEVER line-clamped!) */}
        <p className="text-[13px] text-[#F4EFE6] leading-relaxed">
          <EffectRichText text={cardDesc} />
        </p>

        {/* When can this card be played */}
        <div className="pt-2 border-t border-[#D4AF37]/20 text-[11px] text-[#B8B2A6] leading-snug">
          {t.timingDesc[card.timing]}
        </div>

        {/* Mini-Glossary Reminder for Mentioned Core Effects */}
        {mentionedEffects.length > 0 && (
          <div className="pt-2 border-t border-[#D4AF37]/20 space-y-1">
            {mentionedEffects.map((eid) => {
              const eff = EFFECTS_REGISTRY[eid];
              if (!eff) return null;
              return (
                <div key={eid} className="text-[10.5px] leading-snug text-[#C8C2B6]">
                  <span className={`font-semibold ${eff.textClass}`}>
                    ◆ {pickText(eff.name, locale)}:
                  </span>{' '}
                  {pickText(eff.description, locale)}
                </div>
              );
            })}
          </div>
        )}

        {/* Linked Supreme ★ Dynamic Scene */}
        {card.isSupreme && scene && (
          <div className="pt-2 border-t border-[#D4AF37]/25 text-[11px] space-y-0.5">
            <div className="font-display font-bold text-[#F6DE8D] tracking-wide">
              ★ {pickText(scene.name, locale)}
            </div>
            <div className="text-[#C8C2B6] leading-snug">{pickText(scene.tagline, locale)}</div>
          </div>
        )}
      </div>
    </aside>
  );
});
CardHoverInspector.displayName = 'CardHoverInspector';

export const CardHoverInspectorHost: React.FC<{ locale: Locale }> = React.memo(({ locale }) => {
  const hovered = useHoveredCardInfo();
  return (
    <CardHoverInspector
      card={hovered?.card ?? null}
      locale={locale}
      contextNote={hovered?.contextNote}
      unplayableReason={hovered?.unplayableReason}
    />
  );
});
CardHoverInspectorHost.displayName = 'CardHoverInspectorHost';

