/**
 * Played-Card History Corner Rail for DARK QUEEN.
 * - Shows at most the 3 most recent card events (newest first) with ZERO scrolling.
 * - Hovering any of the 3 entries opens the full CardHoverInspector so players can inspect full details anytime.
 * - Enforces Asymmetric Candle Burn privacy: hidden enemy burns never reveal the burned card's identity.
 */

import React from 'react';
import { getCardArtPlate } from '../data/cardArtwork';
import { getCardById } from '../data/cards';
import { getDict, pickText } from '../i18n';
import type {
  CardDefinition,
  GameEventLog,
  GameState,
  Locale,
  PlayerColor,
} from '../game/types';

interface CardHistoryRailProps {
  state: GameState;
  perspectiveColor: PlayerColor;
  locale: Locale;
  onHoverCard: (card: CardDefinition | null, contextNote?: string) => void;
  compactDrawer?: boolean;
}

const MAX_HISTORY_CARDS = 3;

export const CardHistoryRail: React.FC<CardHistoryRailProps> = ({
  state,
  perspectiveColor,
  locale,
  onHoverCard,
  compactDrawer = false,
}) => {
  const t = getDict(locale);

  // Extract up to 3 most recent card plays, vigil/omen triggers & burns (newest first — zero scroll!)
  const allCardEvents: GameEventLog[] = [...state.history]
    .filter(
      (ev) =>
        ev.type === 'card' ||
        ev.type === 'burn' ||
        ev.type === 'vigil_trigger' ||
        ev.type === 'omen_trigger',
    )
    .reverse();

  const recentEvents = allCardEvents.slice(0, MAX_HISTORY_CARDS);

  const titleLabel = locale === 'pt-BR' ? 'Histórico de Cartas' : 'Played Cards';
  const emptyLabel =
    locale === 'pt-BR'
      ? 'Nenhuma carta invocada ainda.'
      : 'No cards cast yet.';
  const burnedHiddenLabel =
    locale === 'pt-BR' ? 'Carta queimada na vela' : 'Card burned in candle';

  return (
    <aside
      aria-label={titleLabel}
      data-testid="card-history-panel"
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
        <span className="font-mono text-[10px] text-[#9E978E] tabular-nums">
          {recentEvents.length}/{MAX_HISTORY_CARDS}
        </span>
      </div>

      {/* Strictly max 3 recent cards — never scrolls */}
      {recentEvents.length === 0 ? (
        <div className="px-3 py-4 text-center text-xs text-[#857F8D] leading-relaxed">
          {emptyLabel}
        </div>
      ) : (
        <div className="divide-y divide-[#D4AF37]/15 overflow-hidden">
          {recentEvents.map((ev, idx) => {
            const isHiddenEnemyBurn =
              ev.type === 'burn' && ev.hiddenCardForOpponent && ev.actor !== perspectiveColor;
            const card = !isHiddenEnemyBurn && ev.cardId ? getCardById(ev.cardId) : null;
            const plate = card ? getCardArtPlate(card) : null;
            const actorName = state.players[ev.actor].displayName;
            const isSelf = ev.actor === perspectiveColor;
            const isLatest = idx === 0;

            return (
              <div
                key={ev.id}
                data-testid="history-card-item"
                tabIndex={card ? 0 : undefined}
                onMouseEnter={() => {
                  if (card) {
                    onHoverCard(card, `${actorName} · ${t.hud.round} ${ev.round}`);
                  }
                }}
                onMouseLeave={() => onHoverCard(null)}
                onFocus={() => {
                  if (card) {
                    onHoverCard(card, `${actorName} · ${t.hud.round} ${ev.round}`);
                  }
                }}
                onBlur={() => onHoverCard(null)}
                className={`flex items-center gap-2.5 px-2.5 py-2 transition-colors ${
                  isLatest ? 'bg-[#191622]/90' : ''
                } ${
                  card
                    ? 'hover:bg-[#1E1B28] cursor-help focus:outline-none focus-visible:bg-[#1E1B28]'
                    : 'opacity-80'
                }`}
              >
                {/* Woodcut Artwork Thumbnail */}
                <div
                  className={`relative w-9 h-11 rounded-[2px] overflow-hidden border bg-[#0A090E] shrink-0 flex items-center justify-center ${
                    isLatest ? 'border-[#E8C96B]/75' : 'border-[#D4AF37]/35'
                  }`}
                >
                  {plate && card ? (
                    <>
                      <img
                        src={plate.imageUrl}
                        alt={pickText(card.name, locale)}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        style={{
                          objectPosition: plate.objectPosition,
                          transform: `scale(${plate.scale})`,
                          filter: plate.filter,
                        }}
                      />
                      <span className="absolute top-0.5 left-0.5 px-1 bg-[#09090D]/90 border border-[#D4AF37]/60 rounded-[2px] font-mono text-[9px] font-bold text-[#F6DE8D] leading-tight">
                        {card.cost}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-[#E05252]" aria-hidden="true">
                      ✦
                    </span>
                  )}
                </div>

                {/* Meta */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 text-[10px]">
                    <span
                      className={`font-display font-bold truncate ${
                        isSelf ? 'text-[#E8C96B]' : 'text-[#E59898]'
                      }`}
                    >
                      {actorName}
                    </span>
                    <span className="font-mono text-[#8A8390] shrink-0">R{ev.round}</span>
                  </div>
                  <div className="text-[11px] font-semibold text-[#F4EFE6] truncate">
                    {card ? pickText(card.name, locale) : burnedHiddenLabel}
                  </div>
                  <div className="text-[10px] text-[#A29BA8] truncate">
                    {ev.type === 'burn'
                      ? locale === 'pt-BR'
                        ? 'Queimou na vela'
                        : 'Burned in candle'
                      : ev.type === 'vigil_trigger'
                        ? locale === 'pt-BR'
                          ? 'Vigília despertou'
                          : 'Vigil awakened'
                        : ev.type === 'omen_trigger'
                          ? locale === 'pt-BR'
                            ? 'Presságio caiu'
                            : 'Omen struck'
                          : card
                            ? `${t.timing[card.timing]}`
                            : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
