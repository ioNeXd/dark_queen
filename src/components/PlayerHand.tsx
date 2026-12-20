/**
 * Sleek Compact Player Altar HUD, Blood Sacrifice Altar, Always-Centered Hand,
 * and Bottom-Right Clickable Deck Stack Icon for DARK QUEEN.
 */

import React, { useState } from 'react';
import {
  BLOOD_SACRIFICE_DRAW_HP_COST,
  getBloodSacrificeReviveCost,
} from '../config/balance';
import { getCardById } from '../data/cards';
import { formatTemplate, getDict, pickText } from '../i18n';
import type {
  AshPactReward,
  CardDefinition,
  Era,
  Locale,
  PieceType,
  PlayerState,
  TurnPhase,
} from '../game/types';
import { TarotCardView } from './TarotCardView';
import { DeckStackIcon, WoodcutChessPiece } from './WoodcutArt';

export type TargetingStep =
  | 'none'
  | 'choose_graveyard'
  | 'first_target'
  | 'second_target'
  | 'choose_discard'
  | 'choose_ash_reward'
  | 'blood_sacrifice_square';

interface PlayerHandProps {
  player: PlayerState;
  era: Era;
  roundNumber: number;
  locale: Locale;
  isMyTurn: boolean;
  turnPhase: TurnPhase;
  extraMovesRemaining?: number;
  canPlayAtIndex: (idx: number) => boolean;
  getUnplayableReason?: (idx: number) => string | undefined;
  selectedCardIndex: number | null;
  onSelectCard: (idx: number) => void;
  onHoverCard: (card: CardDefinition | null, contextNote?: string, unplayableReason?: string) => void;
  onCancelTargeting: () => void;
  onPassTurn: () => void;
  onOpenDeckViewer: () => void;
  canUseBloodSacrifice: boolean;
  onBloodSacrificeDraw: () => void;
  onStartBloodSacrificeRevive: (pieceType: PieceType) => void;
  bloodSacrificeReviveType?: PieceType | null;
  targetingCard: CardDefinition | null;
  targetingStep: TargetingStep;
  eligibleGraveyardTypes: PieceType[];
  onPickGraveyardType: (type: PieceType) => void;
  onPickAshPactDiscard?: (idx: number) => void;
  onPickAshPactReward?: (reward: AshPactReward) => void;
  ownerBurnCard: CardDefinition | null;
}

const SACRIFICE_REVIVE_ORDER: PieceType[] = ['queen', 'rook', 'bishop', 'knight', 'pawn'];

export const PlayerHand: React.FC<PlayerHandProps> = React.memo(({
  player,
  era,
  roundNumber,
  locale,
  isMyTurn,
  turnPhase,
  extraMovesRemaining = 0,
  canPlayAtIndex,
  getUnplayableReason,
  selectedCardIndex,
  onSelectCard,
  onHoverCard,
  onCancelTargeting,
  onPassTurn,
  onOpenDeckViewer,
  canUseBloodSacrifice,
  onBloodSacrificeDraw,
  onStartBloodSacrificeRevive,
  bloodSacrificeReviveType,
  targetingCard,
  targetingStep,
  eligibleGraveyardTypes,
  onPickGraveyardType,
  onPickAshPactDiscard,
  onPickAshPactReward,
  ownerBurnCard,
}) => {
  const t = getDict(locale);
  const [sacrificeMenuOpen, setSacrificeMenuOpen] = useState(false);

  const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
  const handCount = player.hand.length;

  // Unique non-King pieces currently in player's graveyard for Blood Sacrifice revive
  const revivableInGraveyard = SACRIFICE_REVIVE_ORDER.filter((pt) =>
    player.graveyard.includes(pt),
  );

  const isBloodSacrificeTargeting = targetingStep === 'blood_sacrifice_square';
  const showTargetingStrip = Boolean(targetingCard || isBloodSacrificeTargeting);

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

      {/* Compact Targeting / Graveyard / Ash Pact / Blood Sacrifice Strip */}
      {showTargetingStrip && (
        <div className="mb-1.5 w-full max-w-[840px] px-3 py-1.5 bg-gradient-to-r from-[#211A0E]/96 via-[#16131C]/96 to-[#211A0E]/96 border border-[#F6DE8D] rounded-[4px] flex flex-wrap items-center justify-between gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[#F6DE8D] font-display text-xs font-bold uppercase tracking-wider shrink-0">
              {isBloodSacrificeTargeting
                ? locale === 'pt-BR'
                  ? 'Sacrifício de Sangue:'
                  : 'Blood Sacrifice:'
                : `${pickText(targetingCard!.name, locale)}:`}
            </span>
            <span className="text-xs text-[#F4EFE6]">
              {isBloodSacrificeTargeting
                ? locale === 'pt-BR'
                  ? `Escolha qualquer casa vazia para reviver ${bloodSacrificeReviveType ? t.pieces[bloodSacrificeReviveType] : ''}.`
                  : `Choose any open square to revive ${bloodSacrificeReviveType ? t.pieces[bloodSacrificeReviveType] : ''}.`
                : targetingStep === 'choose_graveyard'
                  ? t.hud.chooseGraveyard
                  : targetingStep === 'choose_discard'
                    ? locale === 'pt-BR'
                      ? 'Clique em outra carta da sua mão para descartar.'
                      : 'Click another card in your hand to discard.'
                    : targetingStep === 'choose_ash_reward'
                      ? locale === 'pt-BR'
                        ? 'Escolha sua recompensa das cinzas:'
                        : 'Choose your ash pact reward:'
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

          {targetingStep === 'choose_ash_reward' && onPickAshPactReward && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPickAshPactReward('heal_hp')}
                className="px-2.5 py-1 min-h-[32px] bg-[#241115] hover:bg-[#38181F] border border-[#E05252] text-[#FCA5A5] text-xs font-semibold rounded-[3px] cursor-pointer"
              >
                ♥ +6 PV
              </button>
              <button
                type="button"
                onClick={() => onPickAshPactReward('gain_mana')}
                className="px-2.5 py-1 min-h-[32px] bg-[#241D0F] hover:bg-[#362B16] border border-[#E8C96B] text-[#F6DE8D] text-xs font-semibold rounded-[3px] cursor-pointer"
              >
                ◆ +4 Mana
              </button>
              <button
                type="button"
                onClick={() => onPickAshPactReward('extra_move')}
                className="px-2.5 py-1 min-h-[32px] bg-[#12202E] hover:bg-[#1A3044] border border-[#56B4F5] text-[#BAE6FD] text-xs font-semibold rounded-[3px] cursor-pointer"
              >
                ✦ {locale === 'pt-BR' ? '+1 Movimento' : '+1 Move'}
              </button>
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

      {/* Sleek Compact Player HUD Bar */}
      <div className="relative w-full max-w-[840px] flex items-center justify-between gap-1.5 sm:gap-3 px-2 sm:px-3 py-1 sm:py-1.5 bg-gradient-to-b from-[#15131B]/95 via-[#0E0D13]/95 to-[#0A090E]/95 border border-[#D4AF37]/45 rounded-[5px] shadow-[0_10px_28px_rgba(0,0,0,0.78)]">
        {/* Corner hairline filigree */}
        <span className="pointer-events-none absolute top-0.5 left-0.5 w-2 h-2 border-t border-l border-[#E8C96B]/70" />
        <span className="pointer-events-none absolute top-0.5 right-0.5 w-2 h-2 border-t border-r border-[#E8C96B]/70" />
        <span className="pointer-events-none absolute bottom-0.5 left-0.5 w-2 h-2 border-b border-l border-[#E8C96B]/70" />
        <span className="pointer-events-none absolute bottom-0.5 right-0.5 w-2 h-2 border-b border-r border-[#E8C96B]/70" />

        {/* Left: Brass Nameplate + Sculpted Blood Bar + Mana Crystals & Reserve */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <span className="hidden sm:inline-block shrink-0 px-2 py-0.5 bg-gradient-to-b from-[#332814] to-[#1A140B] border border-[#E8C96B]/80 rounded-[2px] font-display text-[10.5px] sm:text-[11px] font-bold tracking-[0.1em] sm:tracking-[0.12em] text-[#FFE594] uppercase truncate max-w-[116px]">
            {player.displayName}
          </span>

          {/* Blood HP */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <span className="text-[#E05252] text-[11px] sm:text-xs" aria-hidden="true">
              ♥
            </span>
            <div className="hidden sm:block w-14 md:w-16 h-2 bg-[#161116] border border-[#C23B3B]/55 rounded-[2px] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#7A1818] via-[#B82F2F] to-[#E05252] transition-all duration-300"
                style={{ width: `${hpPct}%` }}
              />
            </div>
            <span className="font-mono text-[11px] sm:text-xs font-bold text-[#F4EFE6] tabular-nums">
              {player.hp}/{player.maxHp}
            </span>
          </div>

          {/* Mana Gems + Reserve */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <span className="text-[#F6DE8D] text-[11px] sm:text-xs" aria-hidden="true">
              ◆
            </span>
            <div className="hidden md:flex items-center gap-[2px] w-[70px]">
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
            <span className="font-mono text-[11px] sm:text-xs font-bold text-[#F6DE8D] tabular-nums">
              {player.mana}/{player.maxMana}
            </span>
            {era === 'blood_decree' && player.manaReserve > 0 && (
              <span
                title={
                  locale === 'pt-BR'
                    ? `Reserva de Mana: +${player.manaReserve} por turno (sobe +1 a cada 2 rodadas)`
                    : `Mana Reserve: +${player.manaReserve} per turn (+1 every 2 rounds)`
                }
                className="hidden sm:inline-block px-1.5 py-0.5 rounded-[2px] bg-[#1F1A0F] border border-[#D4AF37]/45 font-mono text-[10px] text-[#E8C96B] tabular-nums"
              >
                +{player.manaReserve}✦/t
              </span>
            )}
          </div>
        </div>

        {/* Center: Era da Coroa Notice OR Turn Phase Cue */}
        <div className="hidden lg:flex items-center gap-1.5 text-[11px] shrink-0">
          {era === 'crown_era' ? (
            <span className="text-[#D2CCC0] font-medium">
              {locale === 'pt-BR'
                ? `Era da Coroa (R${roundNumber}/3) · Cartas liberam na R4`
                : `Crown Era (R${roundNumber}/3) · Cards unlock R4`}
            </span>
          ) : isMyTurn ? (
            <>
              <span
                className={`font-semibold ${
                  turnPhase === 'pre_move' ? 'text-[#F6DE8D]' : 'text-[#666070]'
                }`}
              >
                {locale === 'pt-BR' ? 'Mover' : 'Move'}
                {extraMovesRemaining > 0 ? ` (+${extraMovesRemaining})` : ''}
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

        {/* Right: Fixed Blood Sacrifice Altar Button + Pass Turn CTA */}
        <div className="relative flex items-center gap-2 shrink-0">
          {/* Blood Sacrifice Popover */}
          {sacrificeMenuOpen && canUseBloodSacrifice && (
            <div
              data-testid="blood-sacrifice-popover"
              className="absolute bottom-full right-0 mb-2 w-[268px] p-3 rounded-[5px] bg-[#120D11]/98 border-2 border-[#C23B3B] shadow-[0_14px_40px_rgba(0,0,0,0.92)] z-50 space-y-2"
            >
              <div className="flex items-center justify-between border-b border-[#C23B3B]/35 pb-1.5">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[#FCA5A5]">
                  🩸 {locale === 'pt-BR' ? 'Sacrifício de Sangue' : 'Blood Sacrifice'}
                </span>
                <button
                  type="button"
                  onClick={() => setSacrificeMenuOpen(false)}
                  className="text-xs text-[#9E978E] hover:text-[#F4EFE6] cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <p className="text-[10.5px] text-[#C8C2B6] leading-snug">
                {locale === 'pt-BR'
                  ? '1× por turno. Reviver peças custa o dobro do valor de sangue (Rei não pode ser revivido).'
                  : '1× per turn. Reviving pieces costs double their blood value (King cannot be revived).'}
              </p>

              {/* Option 1: Draw 1 Card for 2 PV */}
              <button
                type="button"
                data-testid="blood-sacrifice-draw-btn"
                disabled={player.hp <= BLOOD_SACRIFICE_DRAW_HP_COST || player.deck.length === 0}
                onClick={() => {
                  setSacrificeMenuOpen(false);
                  onBloodSacrificeDraw();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-[3px] border border-[#C23B3B]/65 bg-[#241013] hover:bg-[#35171C] disabled:opacity-40 disabled:cursor-not-allowed text-xs text-[#F4EFE6] cursor-pointer"
              >
                <span className="font-semibold">
                  {locale === 'pt-BR' ? 'Comprar 1 Carta' : 'Draw 1 Card'}
                </span>
                <span className="font-mono font-bold text-[#FCA5A5]">
                  -{BLOOD_SACRIFICE_DRAW_HP_COST} PV
                </span>
              </button>

              {/* Option 2: Revive Graveyard Piece at 2x Blood Cost */}
              <div className="space-y-1 pt-1 border-t border-[#C23B3B]/25">
                <div className="text-[10px] uppercase tracking-wider text-[#B8B2A6]">
                  {locale === 'pt-BR' ? 'Reviver do Cemitério' : 'Revive from Graveyard'}
                </div>
                {revivableInGraveyard.length === 0 ? (
                  <div className="text-[10.5px] text-[#7A7484] italic py-1">
                    {locale === 'pt-BR'
                      ? 'Nenhuma peça revivível no cemitério.'
                      : 'No revivable pieces in graveyard.'}
                  </div>
                ) : (
                  <div className="space-y-1">
                    {revivableInGraveyard.map((pt) => {
                      const cost = getBloodSacrificeReviveCost(pt);
                      const affordable = cost !== null && player.hp > cost;
                      return (
                        <button
                          key={pt}
                          type="button"
                          disabled={!affordable}
                          onClick={() => {
                            setSacrificeMenuOpen(false);
                            onStartBloodSacrificeRevive(pt);
                          }}
                          className="w-full flex items-center justify-between px-2 py-1.5 rounded-[3px] border border-[#D4AF37]/40 bg-[#1A151D] hover:bg-[#271E2B] disabled:opacity-40 disabled:cursor-not-allowed text-xs text-[#F4EFE6] cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5">
                            <WoodcutChessPiece type={pt} color={player.color} className="w-4 h-4" />
                            <span>{t.pieces[pt]}</span>
                          </span>
                          <span className="font-mono font-bold text-[#FCA5A5]">-{cost} PV</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Fixed Blood Sacrifice Button */}
          <button
            type="button"
            data-testid="blood-sacrifice-btn"
            disabled={!canUseBloodSacrifice}
            onClick={() => setSacrificeMenuOpen((o) => !o)}
            title={
              locale === 'pt-BR'
                ? 'Sacrifício de Sangue (1×/turno): -2 PV p/ carta ou 2× PV p/ reviver peça'
                : 'Blood Sacrifice (1×/turn): -2 HP to draw or 2× HP to revive piece'
            }
            className={[
              'px-2 sm:px-2.5 py-1 min-h-[34px] text-[10px] sm:text-[10.5px] font-display font-bold uppercase tracking-wider rounded-[3px] border transition-all whitespace-nowrap',
              canUseBloodSacrifice
                ? 'bg-[#2A1015] hover:bg-[#3D161D] text-[#FCA5A5] border-[#E05252]/80 shadow-[0_0_12px_rgba(194,59,59,0.35)] cursor-pointer'
                : 'bg-[#15141C] text-[#615C6B] border-[#2C2A35] cursor-not-allowed opacity-60',
            ].join(' ')}
          >
            🩸 <span className="hidden sm:inline">{locale === 'pt-BR' ? 'Sacrifício' : 'Sacrifice'}</span>
          </button>

          {/* Sculpted Pass Turn CTA */}
          <button
            type="button"
            disabled={!isMyTurn || turnPhase !== 'post_move'}
            onClick={() => {
              setSacrificeMenuOpen(false);
              onPassTurn();
            }}
            data-testid="pass-turn-btn"
            className={[
              'px-2.5 sm:px-3.5 py-1 min-h-[34px] text-[10px] sm:text-[11px] font-display font-bold uppercase tracking-wider sm:tracking-widest rounded-[3px] border transition-all whitespace-nowrap',
              isMyTurn && turnPhase === 'post_move'
                ? 'bg-gradient-to-b from-[#E8C96B] to-[#C29B2B] hover:brightness-110 text-[#08080A] border-[#FFE594] shadow-[0_0_20px_rgba(212,175,55,0.5)] cursor-pointer'
                : 'bg-[#15141C] text-[#6E6A75] border-[#2C2A35] cursor-not-allowed',
            ].join(' ')}
          >
            {t.hud.passTurn}
          </button>
        </div>
      </div>

      {/* Bottom Row: Non-Overlapping Hand Cards + Dedicated Right Deck Stack Icon across PC, Laptop, Tablet & Mobile */}
      <div className="relative mt-0.5 sm:mt-1 w-full max-w-[1060px] flex items-end justify-between gap-2 sm:gap-3 min-h-[100px] sm:min-h-[120px] lg:min-h-[124px]">
        {/* Symmetric Left Spacer on md+ so the centered hand stays aligned with the board while never touching the Deck */}
        <div className="hidden md:block w-[72px] shrink-0" aria-hidden="true" />

        <div className="flex-1 min-w-0 flex items-end justify-start sm:justify-center overflow-x-auto overflow-y-visible pt-2 pb-0.5 px-1">
          {handCount === 0 ? (
            <div className="w-full py-6 text-center text-xs text-[#7E7886] italic">
              {t.hud.yourHand}: 0 / 8
            </div>
          ) : (
            <div
              data-testid="centered-hand-row"
              className={[
                'flex items-end justify-center mx-auto',
                handCount >= 7
                  ? '-space-x-2 sm:-space-x-1 md:space-x-0 md:gap-1.5'
                  : handCount >= 5
                    ? '-space-x-1 sm:space-x-0 sm:gap-1.5 lg:gap-2'
                    : 'gap-1.5 sm:gap-2.5',
              ].join(' ')}
            >
              {player.hand.map((cardId, idx) => {
                const card = getCardById(cardId);
                if (!card) return null;
                const isDiscardPick =
                  targetingStep === 'choose_discard' && selectedCardIndex !== idx;
                const playable = isDiscardPick || (isMyTurn && canPlayAtIndex(idx));
                const selected = selectedCardIndex === idx;
                const reason = !playable ? getUnplayableReason?.(idx) : undefined;
                return (
                  <TarotCardView
                    key={`${cardId}-${idx}`}
                    card={card}
                    locale={locale}
                    playable={playable}
                    selected={selected}
                    unplayableReason={reason}
                    handMinimal
                    onClick={() => {
                      if (isDiscardPick && onPickAshPactDiscard) {
                        onPickAshPactDiscard(idx);
                      } else {
                        onSelectCard(idx);
                      }
                    }}
                    onHoverCard={(hovered, hoverReason) =>
                      onHoverCard(hovered, undefined, hoverReason)
                    }
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Dedicated Non-Overlapping Right Deck Stack Icon */}
        <button
          type="button"
          data-testid="deck-viewer-btn"
          onClick={onOpenDeckViewer}
          aria-label={
            locale === 'pt-BR'
              ? `Ver cartas restantes no baralho (${player.deck.length})`
              : `View remaining cards in deck (${player.deck.length})`
          }
          title={
            locale === 'pt-BR'
              ? 'Ver cartas restantes no baralho (sem revelar a ordem de compra)'
              : 'View remaining cards in deck (draw order hidden)'
          }
          className="group shrink-0 mb-0.5 flex flex-col items-center gap-0.5 sm:gap-1 p-1 sm:p-1.5 rounded-[5px] border border-[#D4AF37]/55 bg-gradient-to-b from-[#17151E]/95 to-[#0B0A0F]/95 hover:border-[#FFE594] hover:-translate-y-1 shadow-[0_10px_24px_rgba(0,0,0,0.85)] transition-all cursor-pointer"
        >
          <div className="relative">
            <DeckStackIcon className="w-9 h-11 sm:w-11 sm:h-13" />
            <span className="absolute -top-1.5 -right-1.5 min-w-[20px] sm:min-w-[22px] h-[18px] sm:h-[20px] px-1 rounded-[3px] bg-[#0B0A0F] border border-[#E8C96B] font-mono text-[10px] sm:text-[11px] font-bold text-[#F6DE8D] flex items-center justify-center tabular-nums shadow">
              {player.deck.length}
            </span>
          </div>
          <span className="font-display text-[8.5px] sm:text-[9px] font-bold uppercase tracking-widest text-[#E8C96B] group-hover:text-[#FFE594]">
            {locale === 'pt-BR' ? 'Baralho' : 'Deck'}
          </span>
        </button>
      </div>
    </section>
  );
});
PlayerHand.displayName = 'PlayerHand';
