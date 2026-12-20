/**
 * Match Round/Turn History Rail (up to 10 unified turn logs) for DARK QUEEN.
 * - Groups EVERY event from a turn (cards played, piece moves, captures, castling,
 *   blood sacrifices, triggers, check, checkmate/victory, timeouts) inside ONE
 *   unified round/turn log block instead of splitting each action into separate logs.
 * - Hovering any non-secret card inside a turn block opens CardHoverInspector.
 * - Strictly enforces Ritual Secrecy & Hidden Candle Burn privacy for opponents.
 * - Internally scrollable within fixed height so the tabletop never causes page scroll.
 */

import React, { useMemo } from 'react';
import { getCardArtPlate } from '../data/cardArtwork';
import { getCardById } from '../data/cards';
import { coordToAlgebraic } from '../game/engine';
import { groupHistoryByTurn, MAX_HISTORY_TURNS } from '../game/history';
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

export const CardHistoryRail: React.FC<CardHistoryRailProps> = React.memo(({
  state,
  perspectiveColor,
  locale,
  onHoverCard,
  compactDrawer = false,
}) => {
  const t = getDict(locale);
  const turnBlocks = useMemo(
    () => groupHistoryByTurn(state.history, MAX_HISTORY_TURNS),
    [state.history],
  );

  const titleLabel =
    locale === 'pt-BR' ? `Histórico (${MAX_HISTORY_TURNS})` : `History (${MAX_HISTORY_TURNS})`;
  const emptyLabel =
    locale === 'pt-BR' ? 'Nenhuma rodada registrada ainda.' : 'No rounds recorded yet.';
  const hiddenRitualTitle =
    locale === 'pt-BR' ? 'Ritual Oculto' : 'Hidden Ritual';
  const hiddenRitualDesc =
    locale === 'pt-BR' ? 'Realizou um Ritual oculto' : 'Performed a hidden Ritual';
  const burnedHiddenLabel =
    locale === 'pt-BR' ? 'Carta queimada na vela' : 'Card burned in candle';

  const renderEventRow = (ev: GameEventLog, blockRound: number) => {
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
      const route = fromAlg && toAlg ? `${fromAlg} → ${toAlg}` : toAlg;
      title =
        ev.type === 'king_captured'
          ? locale === 'pt-BR'
            ? `Rei Abatido! (-15 PV)`
            : `King Slain! (-15 HP)`
          : ev.isCastle
            ? `${locale === 'pt-BR' ? 'Roque' : 'Castle'} ${route}`.trim()
            : `${pieceLabel} ${route}`.trim();
      subtitle =
        ev.type === 'capture' || ev.type === 'king_captured'
          ? localizedSummary
          : ev.bloodDamage
            ? `-${ev.bloodDamage} ${t.hud.hp}`
            : '';
    } else if (ev.type === 'blood_sacrifice') {
      title = locale === 'pt-BR' ? 'Sacrifício de Sangue' : 'Blood Sacrifice';
      subtitle = localizedSummary || toAlg;
    } else if (ev.type === 'promotion_sacrifice') {
      title = locale === 'pt-BR' ? 'Peão Sacrificado (+4)' : 'Pawn Sacrificed (+4)';
      subtitle = localizedSummary || (toAlg ? `${toAlg} · +4` : '+4');
    } else if (ev.type === 'check' || ev.type === 'royal_bleed') {
      const isBloodCheck = typeof ev.bloodDamage === 'number' && ev.bloodDamage > 0;
      title = isBloodCheck
        ? locale === 'pt-BR'
          ? `Xeque (-${ev.bloodDamage} PV / +${ev.manaGained ?? 0}✦)`
          : `Check (-${ev.bloodDamage} HP / +${ev.manaGained ?? 0}✦)`
        : locale === 'pt-BR'
          ? 'Xeque!'
          : 'Check!';
      subtitle = localizedSummary;
    } else if (ev.type === 'game_over') {
      const isCheckmateText =
        localizedSummary.toLowerCase().includes('xeque-mate') ||
        localizedSummary.toLowerCase().includes('checkmate');
      title = isCheckmateText
        ? locale === 'pt-BR'
          ? 'XEQUE-MATE!'
          : 'CHECKMATE!'
        : locale === 'pt-BR'
          ? 'VITÓRIA DE SANGUE!'
          : 'BLOOD VICTORY!';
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

    const isGameOver = ev.type === 'game_over';
    const isCheck = ev.type === 'check' || ev.type === 'royal_bleed';

    return (
      <div
        key={ev.id}
        data-testid="history-card-item"
        tabIndex={card ? 0 : undefined}
        onMouseEnter={() => {
          if (card) {
            onHoverCard(card, `${actorName} · ${t.hud.round} ${blockRound}`);
          }
        }}
        onMouseLeave={() => onHoverCard(null)}
        onFocus={() => {
          if (card) {
            onHoverCard(card, `${actorName} · ${t.hud.round} ${blockRound}`);
          }
        }}
        onBlur={() => onHoverCard(null)}
        className={[
          'flex items-start gap-2 px-1.5 py-1 rounded-[3px] transition-colors',
          card
            ? 'hover:bg-[#231F30] cursor-help focus:outline-none focus-visible:bg-[#231F30]'
            : '',
          isGameOver
            ? 'bg-[#2B1016]/90 border border-[#C23B3B]/60'
            : isCheck
              ? 'bg-[#241418]/75 border border-[#C23B3B]/35'
              : '',
        ].join(' ')}
      >
        {/* Left Icon / Card Thumbnail */}
        <div
          className={`relative w-7 h-8 rounded-[2px] overflow-hidden border bg-[#0A090E] shrink-0 flex items-center justify-center mt-0.5 ${
            isHiddenEnemyRitual || isGameOver || isCheck
              ? 'border-[#C23B3B]/80 bg-[#1F0D10]'
              : card
                ? 'border-[#D4AF37]/55'
                : 'border-[#D4AF37]/25'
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
              <span className="absolute top-0 left-0 px-0.5 bg-[#09090D]/90 border-r border-b border-[#D4AF37]/60 font-mono text-[8px] font-bold text-[#F6DE8D] leading-tight">
                {card.cost}
              </span>
            </>
          ) : isHiddenEnemyRitual ? (
            <span className="text-xs text-[#F87171]" aria-hidden="true">
              ✦
            </span>
          ) : ev.pieceType ? (
            <WoodcutChessPiece type={ev.pieceType} color={ev.actor} className="w-5 h-5" />
          ) : (
            <span
              className={`text-xs ${
                isGameOver || isCheck ? 'text-[#FCA5A5]' : 'text-[#E8C96B]'
              }`}
              aria-hidden="true"
            >
              {isGameOver
                ? '♛'
                : ev.type === 'blood_sacrifice'
                  ? '🩸'
                  : isCheck
                    ? '⚠'
                    : ev.type === 'era_shift'
                      ? '♛'
                      : ev.type === 'timeout'
                        ? '⏳'
                        : '✦'}
            </span>
          )}
        </div>

        {/* Event Content */}
        <div className="min-w-0 flex-1 leading-tight">
          <div
            className={`text-[10.5px] font-semibold leading-snug ${
              isGameOver
                ? 'text-[#FDE68A] tracking-wide'
                : isHiddenEnemyRitual || isCheck
                  ? 'text-[#FCA5A5]'
                  : 'text-[#F4EFE6]'
            } ${card ? 'truncate' : 'break-words'}`}
          >
            {title}
          </div>
          {subtitle && (
            <div className="text-[9.5px] text-[#A9A2B0] leading-snug line-clamp-2 mt-0.5">
              {subtitle}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <aside
      aria-label={titleLabel}
      data-testid="card-history-panel"
      className={[
        'flex flex-col bg-gradient-to-b from-[#131219]/95 to-[#0B0A0F]/95 border border-[#D4AF37]/40 rounded-[5px] shadow-[0_14px_38px_rgba(0,0,0,0.72)] overflow-hidden select-none',
        compactDrawer ? 'w-full' : 'w-full max-h-[min(420px,calc(100dvh-336px))]',
      ].join(' ')}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#D4AF37]/25 bg-[#15131C]/90 shrink-0">
        <span className="font-display text-[11px] font-bold tracking-[0.14em] uppercase text-[#E8C96B]">
          {titleLabel}
        </span>
        <span className="font-mono text-[10px] text-[#9E978E] tabular-nums">
          {turnBlocks.length}/{MAX_HISTORY_TURNS}
        </span>
      </div>

      {/* Up to 10 unified round/turn logs — internally scrollable */}
      {turnBlocks.length === 0 ? (
        <div className="px-3 py-4 text-center text-xs text-[#857F8D] leading-relaxed">
          {emptyLabel}
        </div>
      ) : (
        <div className="divide-y divide-[#D4AF37]/20 flex-1 min-h-0 overflow-y-auto">
          {turnBlocks.map((block, idx) => {
            const ownerName = state.players[block.turnOwner].displayName;
            const isSelf = block.turnOwner === perspectiveColor;
            const isLatest = idx === 0;

            return (
              <section
                key={block.key}
                data-testid="history-turn-block"
                data-round={block.round}
                data-turn-owner={block.turnOwner}
                className={[
                  'px-2 py-2 border-l-2 transition-colors',
                  isSelf ? 'border-l-[#E8C96B]' : 'border-l-[#C23B3B]',
                  isLatest ? 'bg-[#191622]/95' : 'bg-transparent',
                ].join(' ')}
              >
                {/* Unified Round / Turn Block Header */}
                <div className="flex items-center justify-between gap-1.5 px-1 pb-1 mb-1 border-b border-[#D4AF37]/15">
                  <span
                    className={`font-display text-[10px] font-bold tracking-wide truncate ${
                      isSelf ? 'text-[#E8C96B]' : 'text-[#E59898]'
                    }`}
                  >
                    {ownerName}
                  </span>
                  <span className="font-mono text-[9.5px] text-[#9E978E] shrink-0">
                    {t.hud.round} {block.round}
                  </span>
                </div>

                {/* All actions of this turn grouped chronologically inside the single log */}
                <div className="flex flex-col gap-1">
                  {block.events.map((ev) => renderEventRow(ev, block.round))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </aside>
  );
});
CardHistoryRail.displayName = 'CardHistoryRail';
