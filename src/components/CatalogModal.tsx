/**
 * Interactive 52-Card Catalog & Custom Deckbuilder Modal for DARK QUEEN.
 * - Browse, search, and filter all 52 unique cards by family, timing, and Supreme ★ status
 * - Inspect full card effect, cost, target scope, linked Gothic Scene, and preview card SFX
 * - Build and persist Custom Decks (30–52 cards) in localStorage with copy-limit validation
 */

import React, { useDeferredValue, useMemo, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { GAME_BALANCE } from '../config/balance';
import { CARD_CATALOG, CLASS_DECK_PRESETS, getCardById } from '../data/cards';
import { SCENE_REGISTRY } from '../data/scenes';
import { validateDeckCardIds } from '../game/deckValidation';
import { formatTemplate, getDict, pickText } from '../i18n';
import type {
  CardDefinition,
  CardFamily,
  CardTiming,
  CustomDeck,
  Locale,
} from '../game/types';
import { TarotCardView } from './TarotCardView';

interface CatalogModalProps {
  locale: Locale;
  customDecks: CustomDeck[];
  initialTab?: 'catalog' | 'builder';
  onSaveCustomDeck: (deck: CustomDeck) => void;
  onDeleteCustomDeck: (deckId: string) => void;
  onClose: () => void;
}

export const CatalogModal: React.FC<CatalogModalProps> = ({
  locale,
  customDecks,
  initialTab = 'catalog',
  onSaveCustomDeck,
  onDeleteCustomDeck,
  onClose,
}) => {
  const t = getDict(locale);
  const [tab, setTab] = useState<'catalog' | 'builder'>(initialTab);
  const [search, setSearch] = useState('');
  const [familyFilter, setFamilyFilter] = useState<'all' | CardFamily>('all');
  const [timingFilter, setTimingFilter] = useState<'all' | CardTiming>('all');
  const [supremeOnly, setSupremeOnly] = useState(false);
  const [inspectedCard, setInspectedCard] = useState<CardDefinition | null>(CARD_CATALOG[4]);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Deckbuilder state
  const [editingDeckId, setEditingDeckId] = useState<string>('');
  const [deckName, setDeckName] = useState<string>(
    locale === 'pt-BR' ? 'Meu Grimório' : 'My Grimoire',
  );
  const [deckCardIds, setDeckCardIds] = useState<string[]>(() => [
    ...CLASS_DECK_PRESETS[0].cardIds,
  ]);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const deferredSearch = useDeferredValue(search);
  const deferredFamily = useDeferredValue(familyFilter);
  const deferredTiming = useDeferredValue(timingFilter);
  const deferredSupreme = useDeferredValue(supremeOnly);

  const filteredCards = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return CARD_CATALOG.filter((card) => {
      if (deferredFamily !== 'all' && card.family !== deferredFamily) return false;
      if (deferredTiming !== 'all' && card.timing !== deferredTiming) return false;
      if (deferredSupreme && !card.isSupreme) return false;
      if (!q) return true;
      const name = pickText(card.name, locale).toLowerCase();
      const desc = pickText(card.description, locale).toLowerCase();
      return name.includes(q) || desc.includes(q) || String(card.cost) === q;
    });
  }, [deferredSearch, deferredFamily, deferredTiming, deferredSupreme, locale]);

  const cardCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const id of deckCardIds) {
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [deckCardIds]);

  const deckValidation = useMemo(() => validateDeckCardIds(deckCardIds), [deckCardIds]);
  const isDeckValid = deckValidation.valid;

  const addCardToDeck = (card: CardDefinition) => {
    const current = cardCounts.get(card.id) ?? 0;
    const limit = card.isSupreme
      ? GAME_BALANCE.maxCopiesSupremeCard
      : GAME_BALANCE.maxCopiesStandardCard;
    if (current >= limit || deckCardIds.length >= GAME_BALANCE.maxCustomDeckSize) return;
    setDeckCardIds((prev) => [...prev, card.id]);
    soundEngine.playSfx('card_draw');
  };

  const removeCardFromDeck = (cardId: string) => {
    setDeckCardIds((prev) => {
      const idx = prev.lastIndexOf(cardId);
      if (idx === -1) return prev;
      return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  };

  const handleSaveDeck = () => {
    if (!deckValidation.valid) return;
    const id = editingDeckId || `custom-${Date.now()}`;
    onSaveCustomDeck({
      id,
      name: deckName.trim() || (locale === 'pt-BR' ? 'Grimório Sem Nome' : 'Unnamed Grimoire'),
      cardIds: [...deckCardIds],
    });
    setEditingDeckId(id);
    setSaveNotice(locale === 'pt-BR' ? 'Baralho salvo!' : 'Deck saved!');
    window.setTimeout(() => setSaveNotice(null), 2200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.catalog.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#050507]/88 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex flex-col w-full max-w-[1160px] max-h-[92dvh] bg-[#0D0D12] border border-[#D4AF37]/55 rounded-[4px] shadow-[0_24px_70px_rgba(0,0,0,0.92)] overflow-hidden animate-modal-in"
      >
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 px-3.5 sm:px-4 py-3 border-b border-[#D4AF37]/30 bg-[#111117]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-xl font-bold tracking-wider sm:tracking-widest text-[#F4EFE6] uppercase truncate">
              {t.catalog.title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden px-3 py-1.5 min-h-[36px] shrink-0 border border-[#D4AF37]/45 bg-[#16151E] hover:bg-[#22202E] text-xs font-semibold uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5">
            <div className="grid grid-cols-2 sm:flex w-full sm:w-auto items-center border border-[#D4AF37]/40 rounded-[3px] overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setTab('catalog');
                  setMobileDetailOpen(false);
                }}
                className={`px-2.5 sm:px-3 py-1.5 min-h-[36px] text-[11px] sm:text-xs font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                  tab === 'catalog'
                    ? 'bg-[#D4AF37] text-[#08080A]'
                    : 'bg-[#15141C] text-[#C8C2B6] hover:text-[#F4EFE6]'
                }`}
              >
                {t.catalog.allCards} ({CARD_CATALOG.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('builder');
                  setMobileDetailOpen(false);
                }}
                className={`px-2.5 sm:px-3 py-1.5 min-h-[36px] text-[11px] sm:text-xs font-semibold uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                  tab === 'builder'
                    ? 'bg-[#D4AF37] text-[#08080A]'
                    : 'bg-[#15141C] text-[#C8C2B6] hover:text-[#F4EFE6]'
                }`}
              >
                {t.catalog.deckBuilder}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex items-center px-3 py-1.5 min-h-[38px] shrink-0 border border-[#D4AF37]/45 bg-[#16151E] hover:bg-[#22202E] text-xs font-semibold uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
            >
              {t.menu.close} (Esc)
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-[#D4AF37]/20 bg-[#0F0F14]">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.catalog.searchPlaceholder}
            className="w-full sm:w-64 px-3 py-1.5 min-h-[38px] bg-[#09090D] border border-[#D4AF37]/35 rounded-[3px] text-xs text-[#F4EFE6] placeholder-[#7B7682] focus:outline-none focus:border-[#E8C96B]"
          />

          <select
            aria-label={t.catalog.filterFamily}
            value={familyFilter}
            onChange={(e) => setFamilyFilter(e.target.value as 'all' | CardFamily)}
            className="px-2.5 py-1.5 min-h-[38px] bg-[#09090D] border border-[#D4AF37]/35 rounded-[3px] text-xs text-[#F4EFE6]"
          >
            <option value="all">{t.catalog.filterFamily}: {t.catalog.all}</option>
            {(['movement', 'resurrection', 'defense', 'attack', 'control'] as CardFamily[]).map((f) => (
              <option key={f} value={f}>
                {t.families[f]}
              </option>
            ))}
          </select>

          <select
            aria-label={t.catalog.filterTiming}
            value={timingFilter}
            onChange={(e) => setTimingFilter(e.target.value as 'all' | CardTiming)}
            className="px-2.5 py-1.5 min-h-[38px] bg-[#09090D] border border-[#D4AF37]/35 rounded-[3px] text-xs text-[#F4EFE6]"
          >
            <option value="all">{t.catalog.filterTiming}: {t.catalog.all}</option>
            {(['instant', 'ritual', 'vigil', 'omen'] as CardTiming[]).map((tm) => (
              <option key={tm} value={tm}>
                {t.timing[tm]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setSupremeOnly((v) => !v)}
            className={`px-3 py-1.5 min-h-[38px] text-xs font-semibold uppercase tracking-wider border rounded-[3px] cursor-pointer ${
              supremeOnly
                ? 'bg-[#2B2210] border-[#E8C96B] text-[#F6DE8D]'
                : 'bg-[#121218] border-[#D4AF37]/30 text-[#B8B2A6]'
            }`}
          >
            ★ {t.catalog.supremeBadge}
          </button>

          <span className="ml-auto font-mono text-xs text-[#B8B2A6] tabular-nums">
            {filteredCards.length} / {CARD_CATALOG.length}
          </span>
        </div>

        {/* Main Content Split */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Card Grid */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filteredCards.map((card) => {
                const countInDeck = cardCounts.get(card.id) ?? 0;
                const limit = card.isSupreme
                  ? GAME_BALANCE.maxCopiesSupremeCard
                  : GAME_BALANCE.maxCopiesStandardCard;

                return (
                  <div key={card.id} className="flex flex-col gap-1 dq-catalog-card">
                    <TarotCardView
                      card={card}
                      locale={locale}
                      selected={tab === 'catalog' && inspectedCard?.id === card.id}
                      onHoverCard={(hovered) => {
                        if (hovered && tab === 'catalog') {
                          setInspectedCard(hovered);
                        }
                      }}
                      onClick={() => {
                        setInspectedCard(card);
                        if (tab === 'builder') {
                          addCardToDeck(card);
                        } else {
                          setMobileDetailOpen(true);
                        }
                      }}
                    />
                    {tab === 'builder' && (
                      <div className="flex items-center justify-between px-1.5 py-1 bg-[#14131B] border border-[#D4AF37]/25 rounded-[2px] text-xs font-mono">
                        <button
                          type="button"
                          onClick={() => removeCardFromDeck(card.id)}
                          disabled={countInDeck === 0}
                          className="w-7 h-7 bg-[#1D1B26] hover:bg-[#2A2736] disabled:opacity-35 border border-[#D4AF37]/30 rounded-[2px] text-[#F4EFE6] cursor-pointer"
                          aria-label={`Remove ${pickText(card.name, locale)}`}
                        >
                          −
                        </button>
                        <span className="text-[#E8C96B] tabular-nums">
                          {countInDeck}/{limit}
                        </span>
                        <button
                          type="button"
                          onClick={() => addCardToDeck(card)}
                          disabled={
                            countInDeck >= limit ||
                            deckCardIds.length >= GAME_BALANCE.maxCustomDeckSize
                          }
                          className="w-7 h-7 bg-[#1D1B26] hover:bg-[#2A2736] disabled:opacity-35 border border-[#D4AF37]/30 rounded-[2px] text-[#F4EFE6] cursor-pointer"
                          aria-label={`Add ${pickText(card.name, locale)}`}
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Sidebar: Inspector (Desktop Catalog OR Mobile On-Tap Sheet) & Custom Deck Manager */}
          <aside
            className={`w-full lg:w-[320px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#D4AF37]/30 bg-[#101016] p-3.5 sm:p-4 overflow-y-auto ${
              tab === 'catalog'
                ? mobileDetailOpen
                  ? 'max-h-[52dvh] lg:max-h-none block'
                  : 'hidden lg:block'
                : 'max-h-[42dvh] lg:max-h-none block'
            }`}
          >
            {tab === 'catalog' && inspectedCard && (
              <div className="flex flex-col gap-3">
                <div className="flex lg:hidden items-center justify-between pb-1 border-b border-[#D4AF37]/20">
                  <span className="font-display text-xs uppercase tracking-wider text-[#E8C96B]">
                    {pickText(inspectedCard.name, locale)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileDetailOpen(false)}
                    className="px-2.5 py-1 text-[11px] uppercase text-[#C8C2B6] border border-[#D4AF37]/35 rounded-[2px] cursor-pointer"
                  >
                    ✕ {t.menu.close}
                  </button>
                </div>
                <TarotCardView card={inspectedCard} locale={locale} showFullDescription />

                <div className="p-3 bg-[#0B0B0F] border border-[#D4AF37]/30 rounded-[3px] space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#B8B2A6]">{t.catalog.filterTiming}</span>
                    <span className="text-[#E8C96B] font-semibold">
                      {t.timing[inspectedCard.timing]}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#A49EA8]">
                    {t.timingDesc[inspectedCard.timing]}
                  </p>
                  <div className="flex justify-between pt-1 border-t border-[#D4AF37]/15">
                    <span className="text-[#B8B2A6]">{t.catalog.filterFamily}</span>
                    <span className="text-[#F4EFE6] font-medium">
                      {t.families[inspectedCard.family]}
                    </span>
                  </div>
                  {inspectedCard.isSupreme && inspectedCard.sceneId && (
                    <div className="pt-1 border-t border-[#D4AF37]/15">
                      <span className="text-[#E8C96B] font-semibold block">
                        ★ {t.catalog.supremeBadge}
                      </span>
                      <span className="text-[#C8C2B6] text-[11px]">
                        {pickText(SCENE_REGISTRY[inspectedCard.sceneId].name, locale)} —{' '}
                        {pickText(SCENE_REGISTRY[inspectedCard.sceneId].tagline, locale)}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => soundEngine.playSfx(inspectedCard.sfxId)}
                  className="w-full py-2.5 min-h-[42px] border border-[#D4AF37]/60 bg-[#1B1710] hover:bg-[#2A2215] text-xs font-display font-bold uppercase tracking-widest text-[#E8C96B] rounded-[3px] cursor-pointer"
                >
                  ♪ {t.catalog.testSfx}
                </button>
              </div>
            )}

            {tab === 'builder' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-bold uppercase tracking-wider text-[#E8C96B]">
                    {t.catalog.deckBuilder}
                  </span>
                  <span
                    className={`font-mono text-xs font-bold tabular-nums ${
                      isDeckValid ? 'text-[#E8C96B]' : 'text-[#F09A9A]'
                    }`}
                  >
                    {formatTemplate(t.catalog.deckCountLabel, { count: deckCardIds.length })}
                  </span>
                </div>

                <input
                  type="text"
                  value={deckName}
                  onChange={(e) => setDeckName(e.target.value)}
                  maxLength={28}
                  placeholder={t.catalog.deckNamePlaceholder}
                  className="w-full px-3 py-2 bg-[#09090D] border border-[#D4AF37]/40 rounded-[3px] text-xs text-[#F4EFE6]"
                />

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!isDeckValid}
                    onClick={handleSaveDeck}
                    className="flex-1 py-2 min-h-[40px] bg-[#D4AF37] hover:bg-[#E8C96B] disabled:opacity-40 text-[#08080A] font-display text-xs font-bold uppercase tracking-wider rounded-[3px] cursor-pointer"
                  >
                    {t.catalog.saveDeck}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingDeckId('');
                      setDeckCardIds([]);
                    }}
                    className="px-3 py-2 min-h-[40px] border border-[#C23B3B]/60 bg-[#201012] text-xs text-[#F09A9A] rounded-[3px] cursor-pointer"
                  >
                    {t.catalog.clearDeck}
                  </button>
                </div>

                {saveNotice && (
                  <p className="text-xs text-[#E8C96B] font-semibold text-center">{saveNotice}</p>
                )}

                {/* Quick load class presets */}
                <div className="pt-2 border-t border-[#D4AF37]/20">
                  <div className="text-[11px] uppercase tracking-wider text-[#B8B2A6] mb-1.5">
                    {locale === 'pt-BR' ? 'Modelos de Classe (40)' : 'Class Templates (40)'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CLASS_DECK_PRESETS.slice(0, 4).map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setEditingDeckId('');
                          setDeckName(pickText(preset.name, locale));
                          setDeckCardIds([...preset.cardIds]);
                        }}
                        className="px-2 py-1.5 bg-[#15141C] hover:bg-[#201E2B] border border-[#D4AF37]/30 rounded-[3px] text-[11px] text-[#F4EFE6] truncate cursor-pointer"
                      >
                        {pickText(preset.name, locale)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Saved Custom Decks */}
                {customDecks.length > 0 && (
                  <div className="pt-2 border-t border-[#D4AF37]/20">
                    <div className="text-[11px] uppercase tracking-wider text-[#B8B2A6] mb-1.5">
                      {t.catalog.savedDecks}
                    </div>
                    <div className="space-y-1.5">
                      {customDecks.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#14131B] border border-[#D4AF37]/30 rounded-[3px]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDeckId(d.id);
                              setDeckName(d.name);
                              setDeckCardIds([...d.cardIds]);
                            }}
                            className="text-left text-xs text-[#F4EFE6] hover:text-[#E8C96B] truncate cursor-pointer flex-1"
                          >
                            {d.name}{' '}
                            <span className="font-mono text-[#B8B2A6]">({d.cardIds.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomDeck(d.id)}
                            className="text-[11px] text-[#F09A9A] hover:underline cursor-pointer"
                          >
                            {t.catalog.deleteDeck}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Compact list of cards currently in deck */}
                <div className="pt-2 border-t border-[#D4AF37]/20">
                  <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                    {Array.from(cardCounts.entries()).map(([id, cnt]) => {
                      const c = getCardById(id);
                      if (!c) return null;
                      return (
                        <div
                          key={id}
                          className="flex items-center justify-between text-[11px] px-2 py-1 bg-[#0B0B0F] border border-[#D4AF37]/15 rounded-[2px]"
                        >
                          <span className="text-[#E8C96B] font-mono mr-1.5">{c.cost}◆</span>
                          <span className="text-[#F4EFE6] truncate flex-1">
                            {pickText(c.name, locale)}
                          </span>
                          <span className="font-mono text-[#B8B2A6] ml-2">x{cnt}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};
