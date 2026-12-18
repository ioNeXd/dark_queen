/**
 * Match Event History Rail (up to 10 events) for DARK QUEEN.
 * - Logs both piece moves (from → to, castling, captures, blood sacrifices) and cards/triggers.
 * - Hovering any non-secret card entry opens CardHoverInspector.
 * - Strictly enforces Ritual Secrecy & Hidden Candle Burn privacy for opponents.
 * - Internally scrollable within fixed height so the tabletop never causes page scroll.
 */

import React from 'react';
import { getCardArtPlate } from '../data/cardArtwork';
import { getCardById } from '../data/cards';
import { coordToAlgebraic } from '../game/engine';
import { getDict, pickText } from '../i18n';
import type {
  CardDefinition,
  GameEventLog,
  GameState,
  Locale,
  PlayerColor,
} from '../game/types';
import { WoodcutChessPiece } from './WoodcutArt';

interface CardHistoryRailProps {
  state: GameState;
  perspectiveColor: PlayerColor;
  locale: Locale;
  onHoverCard: (card: CardDefinition | null, contextNote?: string) => void;
  compactDrawer?: boolean;
}

const MAX_HISTORY_EVENTS = 10;

const VISIBLE_EVENT_TYPES = new Set<GameEventLog['type']>([
  'move',
  'capture',
  'king_captured',
  'promotion_sacrifice',
  'blood_sacrifice',
  'card',
  'burn',
  'vigil_trigger',
  'omen_trigger',
  'trap_trigger',
  'aegis_block',
  'check',
  'royal_bleed',
  'era_shift',
  'timeout',
]);

export const CardHistoryRail: React.FC<CardHistoryRailProps> = ({
  state,
  perspectiveColor,
  locale,
  onHoverCard,
  compactDrawer = false,
}) => {
  const t = getDict(locale);

  const recentEvents: GameEventLog[] = [...state.history]
    .filter((ev) => VISIBLE_EVENT_TYPES.has(ev.type))
    .reverse()
    .slice(0, MAX_HISTORY_EVENTS);

  const titleLabel = locale === 'pt-BR' ? 'Histórico (10)' : 'History (10)';
  const emptyLabel =
    locale === 'pt-BR' ? 'Nenhum evento registrado ainda.' : 'No events recorded yet.';
  const hiddenRitualTitle =
    locale === 'pt-BR' ? 'Ritual Oculto' : 'Hidden Ritual';
  const hiddenRitualDesc =
    locale === 'pt-BR' ? 'Realizou um Ritual oculto' : 'Performed a hidden Ritual';
  const burnedHiddenLabel =
    locale === 'pt-BR' ? 'Carta queimada na vela' : 'Card burned in candle';

  return (
    <aside
      aria-label={titleLabel}
      data-testid="card-history-panel"
      className={[
        'flex flex-col bg-gradient-to-b from-[#131219]/95 to-[#0B0A0F]/95 border border-[#D4AF37]/40 rounded-[5px] shadow-[0_14px_38px_rgba(0,0,0,0.72)] overflow-hidden select-none',
        compactDrawer ? 'w-full' : 'w-[224px] xl:w-[244px]',
      ].join(' ')}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#D4AF37]/25 bg-[#15131C]/90 shrink-0">
        <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-[#E8C96B]">
          {titleLabel}
        </span>
        <span className="font-mono text-[10px] text-[#9E978E] tabular-nums">
          {recentEvents.length}/{MAX_HISTORY_EVENTS}
        </span>
      </div>

      {/* Up to 10 recent events — internally scrollable */}
      {recentEvents.length === 0 ? (
        <div className="px-3 py-4 text-center text-xs text-[#857F8D] leading-relaxed">
          {emptyLabel}
        </div>
      ) : (
        <div className="divide-y divide-[#D4AF37]/15 max-h-[348px] overflow-y-auto">
          {recentEvents.map((ev, idx) => {
            const isSandbox = state.mode === 'sandbox';
            const isHiddenEnemyRitual =
              !isSandbox && Boolean(ev.hiddenRitualForOpponent) && ev.actor !== perspectiveColor;
            const isHiddenEnemyBurn =
              !isSandbox &&
              ev.type === 'burn' &&
              Boolean(ev.hiddenCardForOpponent) &&
              ev.actor !== perspectiveColor;

            const card =
              !isHiddenEnemyRitual && !isHiddenEnemyBurn && ev.cardId
                ? getCardById(ev.cardId)
                : null;
            const plate = card ? getCardArtPlate(card) : null;
            const actorName = state.players[ev.actor].displayName;
            const isSelf = ev.actor === perspectiveColor;
            const isLatest = idx === 0;

            const fromAlg = ev.fromPos ? coordToAlgebraic(ev.fromPos) : '';
            const toAlg = ev.targetPos ? coordToAlgebraic(ev.targetPos) : '';
            const localizedSummary =
              (locale === 'pt-BR' ? ev.summaryPt : ev.summaryEn) || ev.summaryPt || ev.summaryEn || '';

            let title = '';
            let subtitle = '';
            if (isHiddenEnemyRitual) {
              title = hiddenRitualTitle;
              subtitle = hiddenRitualDesc;
            } else if (isHiddenEnemyBurn) {
              title = burnedHiddenLabel;
              subtitle = locale === 'pt-BR' ? 'Mão cheia (8/8)' : 'Hand full (8/8)';
            } else if (card) {
              title = pickText(card.name, locale);
              const coordSuffix = toAlg ? ` · ${toAlg}` : '';
              subtitle =
                ev.type === 'burn'
                  ? locale === 'pt-BR'
                    ? 'Queimou na vela'
                    : 'Burned in candle'
                  : ev.type === 'vigil_trigger'
                    ? `${locale === 'pt-BR' ? 'Vigília despertou' : 'Vigil awakened'}${coordSuffix}`
                    : ev.type === 'omen_trigger'
                      ? `${locale === 'pt-BR' ? 'Presságio caiu' : 'Omen struck'}${coordSuffix}`
                      : ev.type === 'trap_trigger'
                        ? `${locale === 'pt-BR' ? 'Armadilha ativou' : 'Trap triggered'}${coordSuffix}`
                        : `${t.timing[card.timing]}${coordSuffix}`;
            } else if (ev.type === 'move' || ev.type === 'capture' || ev.type === 'king_captured') {
              const pieceLabel = ev.pieceType ? t.pieces[ev.pieceType] : '';
              const route =
                fromAlg && toAlg ? `${fromAlg} → ${toAlg}` : toAlg;
              title =
                ev.type === 'king_captured'
                  ? locale === 'pt-BR'
                    ? `Rei Abatido! (-15 PV)`
                    : `King Slain! (-15 HP)`
                  : ev.isCastle
                    ? `${locale === 'pt-BR' ? 'Roque' : 'Castle'} ${route}`.trim()
                    : `${pieceLabel} ${route}`.trim();
              subtitle = localizedSummary;
            } else if (ev.type === 'blood_sacrifice') {
              title = locale === 'pt-BR' ? 'Sacrifício de Sangue' : 'Blood Sacrifice';
              subtitle = localizedSummary || (toAlg ? toAlg : '');
            } else if (ev.type === 'promotion_sacrifice') {
              title = locale === 'pt-BR' ? 'Peão Sacrificado (+4)' : 'Pawn Sacrificed (+4)';
              subtitle = localizedSummary || (toAlg ? `${toAlg} · +4` : '+4');
            } else if (ev.type === 'check' || ev.type === 'royal_bleed') {
              title = locale === 'pt-BR' ? 'Xeque (-2 PV / +1✦)' : 'Check (-2 HP / +1✦)';
              subtitle = localizedSummary;
            } else if (ev.type === 'era_shift') {
              title = locale === 'pt-BR' ? 'Decreto do Sangue' : 'Blood Decree';
              subtitle = locale === 'pt-BR' ? '+6 Mana · Cartas liberadas' : '+6 Mana · Cards unlocked';
            } else if (ev.type === 'timeout') {
              title = locale === 'pt-BR' ? 'Tempo Esgotado' : 'Turn Timeout';
              subtitle = locale === 'pt-BR' ? 'Turno passado' : 'Turn auto-passed';
            } else {
              title = localizedSummary;
              subtitle = toAlg;
            }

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
                className={`flex items-center gap-2 px-2 py-1.5 transition-colors ${
                  isLatest ? 'bg-[#191622]/90' : ''
                } ${
                  card
                    ? 'hover:bg-[#1E1B28] cursor-help focus:outline-none focus-visible:bg-[#1E1B28]'
                    : 'opacity-90'
                }`}
              >
                {/* Left Icon / Thumbnail */}
                <div
                  className={`relative w-8 h-9 rounded-[2px] overflow-hidden border bg-[#0A090E] shrink-0 flex items-center justify-center ${
                    isHiddenEnemyRitual
                      ? 'border-[#C23B3B]/80 bg-[#1F0D10]'
                      : isLatest
                        ? 'border-[#E8C96B]/75'
                        : 'border-[#D4AF37]/30'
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
                      <span className="absolute top-0 left-0 px-1 bg-[#09090D]/90 border-r border-b border-[#D4AF37]/60 font-mono text-[8.5px] font-bold text-[#F6DE8D] leading-tight">
                        {card.cost}
                      </span>
                    </>
                  ) : isHiddenEnemyRitual ? (
                    <span className="text-sm text-[#F87171]" aria-hidden="true">
                      ✦
                    </span>
                  ) : ev.pieceType ? (
                    <WoodcutChessPiece type={ev.pieceType} color={ev.actor} className="w-6 h-6" />
                  ) : (
                    <span className="text-xs text-[#E8C96B]" aria-hidden="true">
                      {ev.type === 'blood_sacrifice'
                        ? '🩸'
                        : ev.type === 'check' || ev.type === 'royal_bleed'
                          ? '⚠'
                          : ev.type === 'era_shift'
                            ? '♛'
                            : ev.type === 'timeout'
                              ? '⏳'
                              : '✦'}
                    </span>
                  )}
                </div>

                {/* Meta */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 text-[9.5px]">
                    <span
                      className={`font-display font-bold truncate ${
                        isSelf ? 'text-[#E8C96B]' : 'text-[#E59898]'
                      }`}
                    >
                      {actorName}
                    </span>
                    <span className="font-mono text-[#8A8390] shrink-0">R{ev.round}</span>
                  </div>
                  <div
                    className={`text-[10.5px] font-semibold truncate ${
                      isHiddenEnemyRitual ? 'text-[#FCA5A5]' : 'text-[#F4EFE6]'
                    }`}
                  >
                    {title}
                  </div>
                  <div className="text-[9.5px] text-[#A29BA8] truncate">{subtitle}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
