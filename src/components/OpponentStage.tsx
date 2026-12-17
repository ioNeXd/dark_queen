/**
 * Sculpted Gothic Cathedral Opponent Altar for DARK QUEEN.
 * - Animated 2D woodcut character portrait with warm candlelight aura & riveted antique-brass Chest Nameplate
 * - Sculpted Crimson Blood Gauge & glowing Gold Mana Runes
 * - Fanned ornate Gothic Tarot Card Backs (face-down count only, asymmetric hidden burn flash)
 * - Compact single-row mobile header (< 768px) preserving board room
 */

import React from 'react';
import { getCharacterById } from '../data/scenes';
import { formatTemplate, getDict, pickText } from '../i18n';
import type { Locale, PlayerState } from '../game/types';

export type OpponentMood = 'idle' | 'casting' | 'hurt' | 'check';

interface OpponentStageProps {
  opponent: PlayerState;
  locale: Locale;
  isOpponentTurn: boolean;
  mood: OpponentMood;
  burnFlash: boolean;
  isBot: boolean;
}

export const OpponentStage: React.FC<OpponentStageProps> = ({
  opponent,
  locale,
  isOpponentTurn,
  mood,
  burnFlash,
  isBot,
}) => {
  const t = getDict(locale);
  const character = getCharacterById(opponent.characterId);
  const hpPct = Math.max(0, Math.min(100, (opponent.hp / opponent.maxHp) * 100));
  const handCount = opponent.hand.length;

  const animClass =
    mood === 'casting'
      ? 'animate-cast'
      : mood === 'hurt'
        ? 'animate-hurt'
        : 'animate-breathe';

  return (
    <section
      aria-label={`${opponent.displayName} — ${opponent.hp} HP, ${opponent.mana} Mana`}
      className="relative z-20 w-full max-w-[1060px] mx-auto px-2 sm:px-4"
    >
      {/* MOBILE COMPACT BAR (< 768px) */}
      <div className="flex md:hidden items-center justify-between gap-2 px-2.5 py-1.5 bg-gradient-to-r from-[#131118]/95 via-[#0E0D13]/95 to-[#131118]/95 border border-[#D4AF37]/45 rounded-[5px] shadow-[0_8px_24px_rgba(0,0,0,0.75)]">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`relative w-11 h-11 rounded-[4px] overflow-hidden border shrink-0 ${
              mood === 'check' || mood === 'hurt'
                ? 'border-[#E05252]'
                : isOpponentTurn
                  ? 'border-[#F6DE8D]'
                  : 'border-[#D4AF37]/55'
            }`}
          >
            <img
              src={character.imageUrl}
              alt={opponent.displayName}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover object-top scale-[1.22] ${animClass}`}
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ boxShadow: 'inset 0 0 10px #08080A' }}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="inline-block px-1.5 py-[1px] bg-gradient-to-b from-[#2A2213] to-[#16110A] border border-[#D4AF37]/80 text-[#F6DE8D] font-display text-[10px] font-bold tracking-wider uppercase truncate max-w-[125px]">
                {opponent.displayName}
              </span>
              {isOpponentTurn && isBot && (
                <span className="text-[10px] text-[#E8C96B] font-mono">...</span>
              )}
            </div>
            <div className="flex items-center gap-2.5 mt-1 text-[11px] font-mono tabular-nums">
              <span className="text-[#F09A9A] font-semibold">
                ♥ {opponent.hp}/{opponent.maxHp}
              </span>
              <span className="text-[#F6DE8D] font-semibold">
                ◆ {opponent.mana}/{opponent.maxMana}
              </span>
            </div>
          </div>
        </div>

        {/* Compact face-down card counter */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex -space-x-2" aria-hidden="true">
            {Array.from({ length: Math.min(handCount, 4) }).map((_, idx) => (
              <div
                key={idx}
                className="w-4 h-6 rounded-[2px] border border-[#D4AF37]/65 bg-gradient-to-b from-[#1C1924] to-[#0E0D14] flex items-center justify-center text-[8px] text-[#E8C96B]"
              >
                ✦
              </div>
            ))}
          </div>
          <span className="font-mono text-xs text-[#D2CCC0] tabular-nums">{handCount}/8</span>
        </div>
      </div>

      {/* DESKTOP / TABLET CATHEDRAL ALTAR (>= 768px) */}
      <div className="hidden md:flex items-center justify-between gap-4 px-4 py-1.5 relative bg-gradient-to-b from-[#15131B]/95 via-[#0E0D13]/95 to-[#0A090E]/95 border border-[#D4AF37]/45 rounded-[6px] shadow-[0_12px_32px_rgba(0,0,0,0.78)]">
        {/* Corner brass filigree */}
        <span className="pointer-events-none absolute top-1 left-1 w-2.5 h-2.5 border-t border-l border-[#E8C96B]/75" />
        <span className="pointer-events-none absolute top-1 right-1 w-2.5 h-2.5 border-t border-r border-[#E8C96B]/75" />
        <span className="pointer-events-none absolute bottom-1 left-1 w-2.5 h-2.5 border-b border-l border-[#E8C96B]/75" />
        <span className="pointer-events-none absolute bottom-1 right-1 w-2.5 h-2.5 border-b border-r border-[#E8C96B]/75" />

        {/* Left: Sculpted Blood Vial & Golden Mana Crystals */}
        <div className="flex flex-col gap-1 w-[216px]">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#F29C9C] font-display font-bold tracking-wider uppercase flex items-center gap-1">
              <span aria-hidden="true">♥</span> {t.hud.bloodHp}
            </span>
            <span className="font-mono font-bold text-[#F4EFE6] tabular-nums">
              {opponent.hp} / {opponent.maxHp}
            </span>
          </div>
          <div className="relative w-full h-2 bg-[#161116] border border-[#C23B3B]/60 rounded-[2px] overflow-hidden shadow-[inset_0_2px_4px_rgba(0,0,0,0.8)]">
            <div
              className="h-full bg-gradient-to-r from-[#7A1818] via-[#B82F2F] to-[#E05252] transition-all duration-300"
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] mt-0.5">
            <span className="text-[#F6DE8D] font-display font-bold tracking-wider uppercase flex items-center gap-1">
              <span aria-hidden="true">◆</span> {t.hud.mana}
            </span>
            <span className="font-mono font-bold text-[#F6DE8D] tabular-nums">
              {opponent.mana} / {opponent.maxMana}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {Array.from({ length: opponent.maxMana }).map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 flex-1 rounded-[1px] transition-all ${
                  idx < opponent.mana
                    ? 'bg-gradient-to-t from-[#9E7B1C] to-[#F6DE8D] shadow-[0_0_8px_rgba(232,201,107,0.7)]'
                    : 'bg-[#1D1B25] border border-[#2C2938]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Center: Ornate 2D Animated Character Portrait + Riveted Brass Chest Nameplate */}
        <div className="relative flex items-center gap-3">
          {/* Warm candlelight halo behind opponent portrait */}
          <div
            className="pointer-events-none absolute -left-3 -inset-y-1 w-[108px] rounded-full blur-xl opacity-35"
            style={{
              background:
                mood === 'hurt' || mood === 'check'
                  ? 'radial-gradient(circle, rgba(194,59,59,0.85), transparent 72%)'
                  : 'radial-gradient(circle, rgba(212,175,55,0.65), transparent 72%)',
            }}
            aria-hidden="true"
          />

          <div
            className={`relative w-[80px] h-[74px] rounded-t-[14px] rounded-b-[4px] overflow-hidden border-2 bg-[#08080A] transition-colors shrink-0 ${
              mood === 'hurt' || mood === 'check'
                ? 'border-[#E05252] shadow-[0_0_24px_rgba(194,59,59,0.55)]'
                : isOpponentTurn
                  ? 'border-[#F6DE8D] shadow-[0_0_22px_rgba(232,201,107,0.35)]'
                  : 'border-[#D4AF37]/65'
            }`}
          >
            <img
              src={character.imageUrl}
              alt={`${opponent.displayName} — ${pickText(character.title, locale)}`}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover object-top scale-[1.2] ${animClass}`}
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 35%, transparent 44%, rgba(8,8,10,0.84) 100%)',
              }}
            />

            {/* Physical Riveted Antique-Brass Chest Nameplate Badge */}
            <div
              className="absolute bottom-1 inset-x-1 py-[1.5px] px-1 text-center bg-gradient-to-b from-[#342915] via-[#211A0E] to-[#140F08] border border-[#E8C96B] rounded-[2px] shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
              title={opponent.displayName}
            >
              <span className="block font-display text-[8.5px] font-bold tracking-[0.07em] text-[#FFE594] uppercase truncate">
                {opponent.displayName}
              </span>
            </div>
          </div>

          <div className="flex flex-col min-w-[132px]">
            <span className="font-display text-sm font-bold tracking-[0.12em] text-[#F4EFE6] uppercase leading-tight">
              {opponent.displayName}
            </span>
            <span className="text-[11px] text-[#B8B2A6]">
              {pickText(character.title, locale)}
            </span>
            <span className="mt-1 text-[11px] font-medium text-[#E8C96B]">
              {isOpponentTurn
                ? isBot
                  ? t.hud.botThinking
                  : t.hud.opponentTurn
                : `${t.hud.deckCount}: ${opponent.deck.length} · ${t.hud.graveyard}: ${opponent.graveyard.length}`}
            </span>
          </div>
        </div>

        {/* Right: Sculpted Fanned Face-Down Tarot Deck */}
        <div className="relative flex flex-col items-end w-[216px]">
          <div className="text-[10.5px] text-[#B8B2A6] mb-1 font-medium">
            {formatTemplate(t.hud.opponentCards, { count: handCount })}
          </div>
          <div className="relative flex items-center justify-end h-[46px] pr-1">
            {handCount === 0 ? (
              <span className="text-xs text-[#6B6672] italic">0 / 8</span>
            ) : (
              Array.from({ length: handCount }).map((_, idx) => {
                const mid = (handCount - 1) / 2;
                const angle = (idx - mid) * 5.5;
                const lift = Math.abs(idx - mid) * 1.5;
                return (
                  <div
                    key={idx}
                    className="w-[36px] h-[52px] -ml-3.5 first:ml-0 rounded-[3px] border border-[#D4AF37]/75 bg-gradient-to-b from-[#1C1924] via-[#13111A] to-[#0B0A0F] shadow-[0_6px_14px_rgba(0,0,0,0.8)] flex items-center justify-center relative"
                    style={{ transform: `translateY(${lift}px) rotate(${angle}deg)` }}
                    aria-hidden="true"
                  >
                    <div className="absolute inset-[2.5px] border border-[#D4AF37]/35 rounded-[2px]" />
                    <div className="w-3.5 h-3.5 rotate-45 border border-[#D4AF37]/65 flex items-center justify-center">
                      <span className="-rotate-45 text-[9px] text-[#F6DE8D]">✦</span>
                    </div>
                  </div>
                );
              })
            )}

            {/* Hidden Enemy Overdraw Candle Burn Animation (card stays face-down!) */}
            {burnFlash && (
              <div className="absolute -right-2 -top-2 w-[40px] h-[56px] rounded-[3px] border border-[#E05252] bg-[#241013] flex flex-col items-center justify-center animate-card-burn pointer-events-none z-30">
                <span className="text-xs text-[#F6DE8D]">🕯</span>
                <span className="text-[9px] font-mono text-[#F29C9C] font-bold">?</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hidden Enemy Burn Toast (no card identity leaked!) */}
      {burnFlash && (
        <div className="mt-1.5 text-center">
          <span className="inline-block px-3 py-1 bg-[#221012]/95 border border-[#C23B3B]/75 text-[#F4EFE6] text-xs font-medium rounded-[3px]">
            🕯 {formatTemplate(t.hud.enemyBurnedCard, { name: opponent.displayName })}
          </span>
        </div>
      )}
    </section>
  );
};
