/**
 * Dedicated Title Screen & Match/P2P Lobby for DARK QUEEN.
 * Crafted to match the exact Gothic Obsidian & Engraved-Brass Altar aesthetic of the in-game tabletop:
 * - Single-viewport zero-scroll composition with cathedral arch silhouettes & woodcut cross-hatching
 * - Full-bleed Gothic Woodcut Dark Queen key art centerpiece on the right
 * - Carved Obsidian Command Altar with 4-corner ornamental brass brackets & inner gold hairline on the left
 * - Live fanned 4-Timing Tarot Showcase on the lower-right showing the 4 card aura colors
 *   (Instantânea Amarelo, Ritual Vermelho, Vigília Azul, Presságio Laranja Fúnebre)
 */

import React, { useMemo, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { GAME_BALANCE } from '../config/balance';
import { ALL_CARD_IDS, CLASS_DECK_PRESETS, getCardById } from '../data/cards';
import { TITLE_KEY_ART_URL } from '../data/scenes';
import { validateDeckCardIds } from '../game/deckValidation';
import { getDict, pickText, SUPPORTED_LOCALES } from '../i18n';
import type { P2PStatus } from '../net/p2p';
import type {
  BotDifficulty,
  CustomDeck,
  DeckPlayMode,
  UserPreferences,
} from '../game/types';
import { TarotCardView } from './TarotCardView';
import { DarkQueenCrownLogo } from './WoodcutArt';

export interface StartMatchConfig {
  mode: 'bot' | 'local';
  difficulty: BotDifficulty;
  deckPlayMode: DeckPlayMode;
  whiteName: string;
  blackName: string;
  whiteDeckIds: string[];
  blackDeckIds: string[];
}

interface MainMenuProps {
  prefs: UserPreferences;
  customDecks: CustomDeck[];
  initialRoomCode: string;
  p2pStatus: P2PStatus;
  p2pRoomCode: string;
  p2pError: string | null;
  onUpdatePrefs: (next: UserPreferences) => void;
  onStartMatch: (config: StartMatchConfig) => void;
  onStartSandbox: () => void;
  onHostP2PRoom: (opts: {
    deckPlayMode: DeckPlayMode;
    hostName: string;
    hostDeckIds: string[];
    hostDeckName: string;
  }) => void;
  onJoinP2PRoom: (opts: {
    roomCode: string;
    guestName: string;
  }) => void;
  onCancelP2P: () => void;
  onOpenCatalog: (initialTab?: 'catalog' | 'builder') => void;
  onOpenGlossary: () => void;
  onOpenTutorial: () => void;
  onOpenSettings: () => void;
}

const SHOWCASE_CARD_IDS = [
  'sovereign_crown_war',         // Súbito (Amarelo)
  'empress_crypt_call',          // Ritual (Vermelho)
  'hierophant_candle_sanctuary', // Vigília (Azul)
  'tower_belfry_collapse',       // Presságio (Laranja Fúnebre)
] as const;

export const MainMenu: React.FC<MainMenuProps> = ({
  prefs,
  customDecks,
  initialRoomCode,
  p2pStatus,
  p2pError,
  onUpdatePrefs,
  onStartMatch,
  onStartSandbox,
  onHostP2PRoom,
  onJoinP2PRoom,
  onCancelP2P,
  onOpenCatalog,
  onOpenGlossary,
  onOpenTutorial,
  onOpenSettings,
}) => {
  const t = getDict(prefs.locale);
  const [subModal, setSubModal] = useState<'none' | 'bot' | 'local' | 'p2p'>(() =>
    initialRoomCode ? 'p2p' : 'none',
  );

  // Setup state
  const [difficulty, setDifficulty] = useState<BotDifficulty>('occultist');
  const [deckPlayMode, setDeckPlayMode] = useState<DeckPlayMode>('random_all');
  const [whiteDeckChoice, setWhiteDeckChoice] = useState<string>(CLASS_DECK_PRESETS[0].id);
  const [blackDeckChoice, setBlackDeckChoice] = useState<string>(CLASS_DECK_PRESETS[1].id);
  const [localOpponentName, setLocalOpponentName] = useState<string>(
    GAME_BALANCE.defaultSecondPlayerBadgeName,
  );

  // P2P Lobby state
  const [p2pTab, setP2pTab] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoomCode);

  const showcaseCards = useMemo(
    () => SHOWCASE_CARD_IDS.map((id) => getCardById(id)).filter((c): c is NonNullable<typeof c> => Boolean(c)),
    [],
  );

  const allDeckOptions = useMemo(() => {
    const presets = CLASS_DECK_PRESETS.map((p) => ({
      id: p.id,
      label: pickText(p.name, prefs.locale),
      desc: pickText(p.description, prefs.locale),
      cardIds: p.cardIds,
      valid: true,
    }));
    const custom = customDecks
      .filter((d) => validateDeckCardIds(d.cardIds).valid)
      .map((d) => ({
        id: d.id,
        label: `★ ${d.name} (${d.cardIds.length})`,
        desc: prefs.locale === 'pt-BR' ? 'Baralho personalizado' : 'Custom deck',
        cardIds: d.cardIds,
        valid: true,
      }));
    return [...presets, ...custom];
  }, [customDecks, prefs.locale]);

  const resolveDeckIds = (choiceId: string): string[] => {
    if (deckPlayMode === 'random_all') return [...ALL_CARD_IDS];
    return allDeckOptions.find((d) => d.id === choiceId)?.cardIds ?? [...ALL_CARD_IDS];
  };

  const resolveDeckLabel = (choiceId: string): string => {
    if (deckPlayMode === 'random_all') return t.setup.modeRandomAll;
    return allDeckOptions.find((d) => d.id === choiceId)?.label ?? t.setup.modeRandomAll;
  };

  const handleQuickBotStart = () => {
    onStartMatch({
      mode: 'bot',
      difficulty,
      deckPlayMode,
      whiteName: prefs.playerName.trim() || GAME_BALANCE.defaultPlayerBadgeName,
      blackName: '',
      whiteDeckIds: resolveDeckIds(whiteDeckChoice),
      blackDeckIds: resolveDeckIds(blackDeckChoice),
    });
  };

  const handleLocalStart = () => {
    onStartMatch({
      mode: 'local',
      difficulty: 'occultist',
      deckPlayMode,
      whiteName: prefs.playerName.trim() || GAME_BALANCE.defaultPlayerBadgeName,
      blackName: localOpponentName.trim() || GAME_BALANCE.defaultSecondPlayerBadgeName,
      whiteDeckIds: resolveDeckIds(whiteDeckChoice),
      blackDeckIds: resolveDeckIds(blackDeckChoice),
    });
  };

  const renderCornerBrackets = () => (
    <>
      <span className="pointer-events-none absolute top-1 left-1 w-3 h-3 border-t-2 border-l-2 border-[#E8C96B]" />
      <span className="pointer-events-none absolute top-1 right-1 w-3 h-3 border-t-2 border-r-2 border-[#E8C96B]" />
      <span className="pointer-events-none absolute bottom-1 left-1 w-3 h-3 border-b-2 border-l-2 border-[#E8C96B]" />
      <span className="pointer-events-none absolute bottom-1 right-1 w-3 h-3 border-b-2 border-r-2 border-[#E8C96B]" />
    </>
  );

  const renderCardModeSelector = (showSecondDeck: boolean) => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-display uppercase tracking-widest text-[#E8C96B]">
          {t.setup.cardModeLabel}
        </span>
        {deckPlayMode === 'decks' && (
          <button
            type="button"
            onClick={() => onOpenCatalog('builder')}
            className="text-[11px] font-display font-semibold uppercase tracking-wider text-[#F6DE8D] hover:underline cursor-pointer"
          >
            + {t.catalog.deckBuilder}
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setDeckPlayMode('random_all')}
          className={`p-3 text-left border rounded-[3px] transition-colors cursor-pointer ${
            deckPlayMode === 'random_all'
              ? 'bg-[#211B11] border-[#E8C96B] text-[#F4EFE6]'
              : 'bg-[#121218] border-[#D4AF37]/25 text-[#B8B2A6] hover:border-[#D4AF37]/50'
          }`}
        >
          <div className="font-display text-xs font-bold uppercase tracking-wider text-[#F6DE8D]">
            {t.setup.modeRandomAll}
          </div>
          <div className="text-[11px] text-[#C8C2B6] mt-0.5">{t.setup.modeRandomAllDesc}</div>
        </button>

        <button
          type="button"
          onClick={() => setDeckPlayMode('decks')}
          className={`p-3 text-left border rounded-[3px] transition-colors cursor-pointer ${
            deckPlayMode === 'decks'
              ? 'bg-[#211B11] border-[#E8C96B] text-[#F4EFE6]'
              : 'bg-[#121218] border-[#D4AF37]/25 text-[#B8B2A6] hover:border-[#D4AF37]/50'
          }`}
        >
          <div className="font-display text-xs font-bold uppercase tracking-wider text-[#F6DE8D]">
            {t.setup.modeDecks}
          </div>
          <div className="text-[11px] text-[#C8C2B6] mt-0.5">{t.setup.modeDecksDesc}</div>
        </button>
      </div>

      {deckPlayMode === 'decks' && (
        <div className={`grid gap-2 ${showSecondDeck ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
          <label className="block space-y-1">
            <span className="text-[11px] text-[#B8B2A6]">{t.setup.chooseDeck}</span>
            <select
              value={whiteDeckChoice}
              onChange={(e) => setWhiteDeckChoice(e.target.value)}
              className="w-full px-3 py-2 min-h-[40px] bg-[#09090D] border border-[#D4AF37]/40 rounded-[3px] text-xs text-[#F4EFE6]"
            >
              {allDeckOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          {showSecondDeck && (
            <label className="block space-y-1">
              <span className="text-[11px] text-[#B8B2A6]">{t.setup.chooseOpponentDeck}</span>
              <select
                value={blackDeckChoice}
                onChange={(e) => setBlackDeckChoice(e.target.value)}
                className="w-full px-3 py-2 min-h-[40px] bg-[#09090D] border border-[#D4AF37]/40 rounded-[3px] text-xs text-[#F4EFE6]"
              >
                {allDeckOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );

  return (
    <main className="relative h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-[#08080A] flex flex-col justify-between">
      {/* Full-bleed 4K Cinematic Dark Queen Key Art */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <img
          src={TITLE_KEY_ART_URL}
          alt=""
          width={1344}
          height={756}
          fetchPriority="high"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-[66%_26%] opacity-100"
        />

        {/* Balanced left-side readability scrim */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(7,7,10,0.88) 0%, rgba(7,7,10,0.62) 28%, rgba(7,7,10,0.14) 52%, rgba(7,7,10,0.04) 80%, rgba(7,7,10,0.34) 100%)',
          }}
        />
        {/* Subtle top/bottom cinematic letterbox vignette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(7,7,10,0.52) 0%, transparent 14%, transparent 78%, rgba(7,7,10,0.78) 100%)',
          }}
        />
      </div>

      {/* Matching In-Game Single-Row Top Strip */}
      <header className="relative z-20 flex items-center justify-between px-4 sm:px-6 py-2 bg-[#08080A]/86 border-b border-[#D4AF37]/25">
        <div className="flex items-center gap-2">
          <DarkQueenCrownLogo className="w-6 h-6 shrink-0" />
          <span className="font-display text-xs sm:text-sm font-bold tracking-[0.16em] text-[#E8C96B] uppercase">
            {t.appName}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdatePrefs({ ...prefs, audio: { ...prefs.audio, muted: !prefs.audio.muted } })
            }
            aria-label={t.settings.muteAll}
            className="px-2.5 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/35 text-xs text-[#F4EFE6] rounded-[3px] cursor-pointer"
          >
            {prefs.audio.muted ? '✕' : '♪'}
          </button>

          <div className="flex items-center border border-[#D4AF37]/40 bg-[#121118]/92 rounded-[3px] overflow-hidden">
            {SUPPORTED_LOCALES.map((loc) => (
              <button
                key={loc.code}
                type="button"
                onClick={() => onUpdatePrefs({ ...prefs, locale: loc.code })}
                className={`px-2.5 py-1 min-h-[34px] text-[11px] font-display font-bold tracking-wider cursor-pointer transition-colors ${
                  prefs.locale === loc.code
                    ? 'bg-[#D4AF37] text-[#08080A]'
                    : 'text-[#C8C2B6] hover:text-[#F4EFE6]'
                }`}
              >
                {loc.code === 'pt-BR' ? 'PT-BR' : 'EN'}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Center Stage: Left Carved Obsidian Command Altar + Right Gothic Tarot Showcase */}
      <div className="relative z-20 flex-1 overflow-y-auto flex items-center justify-between px-3.5 sm:px-10 lg:px-14 py-3 sm:py-4 max-w-[1400px] w-full mx-auto gap-8 min-h-0">
        {/* Left Carved Obsidian & Brass Altar Card */}
        <section className="relative my-auto w-full max-w-[454px] p-4 sm:p-6 rounded-[6px] border border-[#D4AF37]/55 bg-gradient-to-b from-[#16141E]/95 via-[#0F0E15]/96 to-[#09080D]/96 shadow-[0_24px_70px_rgba(0,0,0,0.92),0_0_40px_rgba(212,175,55,0.08)]">
          {/* Inner engraved brass trim line */}
          <div className="pointer-events-none absolute inset-[5px] border border-[#D4AF37]/20 rounded-[3px]" />
          {renderCornerBrackets()}

          <div className="relative z-10 space-y-3.5">
            {/* Crown Emblem + Official Title: DARK QUEEN */}
            <div className="space-y-2">
              <div className="flex items-center gap-3.5">
                <div className="p-1.5 rounded-[4px] border border-[#D4AF37]/50 bg-[#0B0A0F] shadow-[inset_0_0_16px_rgba(212,175,55,0.16)]">
                  <DarkQueenCrownLogo className="w-10 h-10 shrink-0" />
                </div>
                <div className="min-w-0 flex-1">
                  <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.14em] text-[#F4EFE6] leading-none">
                    {t.appName}
                  </h1>
                  <div className="flex items-center gap-2 mt-1.5">
                    <div className="h-[1px] flex-1 bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/45 to-transparent" />
                    <span className="text-[10px] text-[#E8C96B]" aria-hidden="true">◆</span>
                  </div>
                </div>
              </div>
              <p className="text-xs sm:text-[13px] text-[#C8C2B6] leading-relaxed">{t.tagline}</p>
            </div>

            {/* Player Chest Badge Nameplate Input */}
            <label htmlFor="dq-player-nameplate" className="block space-y-1">
              <span className="block text-[10px] font-display uppercase tracking-[0.18em] text-[#E8C96B]">
                {t.menu.badgeLabel}
              </span>
              <div className="relative">
                <input
                  id="dq-player-nameplate"
                  type="text"
                  maxLength={16}
                  aria-label={t.menu.badgeLabel}
                  value={prefs.playerName}
                  onChange={(e) => onUpdatePrefs({ ...prefs, playerName: e.target.value })}
                  placeholder={GAME_BALANCE.defaultPlayerBadgeName}
                  className="w-full px-3.5 py-2 min-h-[40px] bg-[#09080D] border border-[#D4AF37]/55 focus:border-[#F6DE8D] rounded-[3px] font-display text-sm font-bold tracking-[0.18em] uppercase text-[#F6DE8D] placeholder-[#6E6976] focus:outline-none shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]"
                />
              </div>
            </label>

            {/* Primary Play Modes */}
            <nav aria-label="Menu Principal" className="space-y-2">
              <button
                type="button"
                data-start="true"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSubModal('bot');
                }}
                className="group w-full flex items-center justify-between px-4 py-2.5 min-h-[46px] bg-gradient-to-r from-[#D4AF37] via-[#E5C45F] to-[#D4AF37] hover:brightness-110 active:scale-[0.985] text-[#08080A] font-display text-sm font-bold uppercase tracking-[0.15em] rounded-[3px] border border-[#FFF0B3]/70 shadow-[0_8px_26px_rgba(212,175,55,0.3)] transition-all cursor-pointer"
              >
                <span>♟ {t.menu.playBot}</span>
                <span className="transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSubModal('local');
                }}
                className="group w-full flex items-center justify-between px-4 py-2 min-h-[44px] bg-[#14131C]/95 hover:bg-[#1E1C2A] active:scale-[0.985] border border-[#D4AF37]/50 hover:border-[#E8C96B] text-[#F4EFE6] font-display text-xs sm:text-sm font-semibold uppercase tracking-[0.14em] rounded-[3px] transition-all cursor-pointer"
              >
                <span>⚔ {t.menu.playLocal}</span>
                <span className="text-[#D4AF37] transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
              </button>

              <button
                type="button"
                data-testid="open-p2p-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSubModal('p2p');
                }}
                className="group w-full flex items-center justify-between px-4 py-2 min-h-[44px] bg-[#14131C]/95 hover:bg-[#1E1C2A] active:scale-[0.985] border border-[#D4AF37]/50 hover:border-[#E8C96B] text-[#F4EFE6] font-display text-xs sm:text-sm font-semibold uppercase tracking-[0.14em] rounded-[3px] transition-all cursor-pointer"
              >
                <span>✦ {t.menu.onlineRoom}</span>
                <span className="text-[#D4AF37] transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
              </button>

              <button
                type="button"
                data-testid="open-sandbox-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onStartSandbox();
                }}
                className="group w-full flex items-center justify-between px-4 py-2 min-h-[42px] bg-[#171224]/95 hover:bg-[#221A34] active:scale-[0.985] border border-[#A78BFA]/50 hover:border-[#C4B5FD] text-[#E9D5FF] font-display text-xs font-semibold uppercase tracking-[0.14em] rounded-[3px] transition-all cursor-pointer"
              >
                <span>⚗ {prefs.locale === 'pt-BR' ? 'Modo Sandbox (Testar)' : 'Sandbox Mode (Dev)'}</span>
                <span className="text-[#C4B5FD] transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
              </button>

              {/* Secondary Utilities: Catalog, Glossary, Tutorial, Settings */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#D4AF37]/20">
                <button
                  type="button"
                  data-testid="open-catalog-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenCatalog('catalog');
                  }}
                  className="px-2.5 py-2 min-h-[40px] bg-[#0D0C12] hover:bg-[#1A1824] active:scale-[0.985] border border-[#D4AF37]/35 hover:border-[#E8C96B]/75 text-[#DED8CC] hover:text-[#F6DE8D] text-[10.5px] font-display font-semibold uppercase tracking-[0.11em] rounded-[3px] transition-all cursor-pointer"
                >
                  {t.menu.catalog}
                </button>
                <button
                  type="button"
                  data-testid="open-glossary-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenGlossary();
                  }}
                  className="px-2.5 py-2 min-h-[40px] bg-[#0D0C12] hover:bg-[#1A1824] active:scale-[0.985] border border-[#D4AF37]/35 hover:border-[#E8C96B]/75 text-[#DED8CC] hover:text-[#F6DE8D] text-[10.5px] font-display font-semibold uppercase tracking-[0.11em] rounded-[3px] transition-all cursor-pointer"
                >
                  {prefs.locale === 'pt-BR' ? 'Glossário' : 'Glossary'}
                </button>
                <button
                  type="button"
                  data-testid="open-tutorial-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenTutorial();
                  }}
                  className="px-2.5 py-2 min-h-[40px] bg-[#0D0C12] hover:bg-[#1A1824] active:scale-[0.985] border border-[#D4AF37]/35 hover:border-[#E8C96B]/75 text-[#DED8CC] hover:text-[#F6DE8D] text-[10.5px] font-display font-semibold uppercase tracking-[0.11em] rounded-[3px] transition-all cursor-pointer"
                >
                  {t.menu.tutorial}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onOpenSettings();
                  }}
                  className="px-2.5 py-2 min-h-[40px] bg-[#0D0C12] hover:bg-[#1A1824] active:scale-[0.985] border border-[#D4AF37]/35 hover:border-[#E8C96B]/75 text-[#DED8CC] hover:text-[#F6DE8D] text-[10.5px] font-display font-semibold uppercase tracking-[0.11em] rounded-[3px] transition-all cursor-pointer"
                >
                  {t.menu.settings}
                </button>
              </div>
            </nav>
          </div>
        </section>

        {/* Right Atmospheric 4-Aura Tarot Arcana Fan Showcase (Desktop lg+) */}
        <aside
          aria-hidden="true"
          className="hidden lg:flex flex-col items-end justify-end self-end pb-4 pr-2 select-none"
        >
          <div className="flex items-end -space-x-3">
            {showcaseCards.map((card, i) => {
              const rotations = ['-rotate-6', '-rotate-2', 'rotate-2', 'rotate-6'];
              const offsets = ['translate-y-2', '', '', 'translate-y-2'];
              return (
                <div
                  key={card.id}
                  className={`${rotations[i]} ${offsets[i]} transition-transform duration-200 hover:rotate-0 hover:-translate-y-3 hover:z-30`}
                >
                  <TarotCardView card={card} locale={prefs.locale} handMinimal playable />
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex items-center gap-3 px-3 py-1 bg-[#0A090F]/85 border border-[#D4AF37]/30 rounded-[3px] text-[10px] font-display uppercase tracking-wider">
            <span className="text-[#F6DE8D]">◆ {t.timing.instant}</span>
            <span className="text-[#F87171]">◆ {t.timing.ritual}</span>
            <span className="text-[#7CC6FE]">◆ {t.timing.vigil}</span>
            <span className="text-[#FB923C]">◆ {t.timing.omen}</span>
          </div>
        </aside>
      </div>

      {/* Minimal Bottom Rim */}
      <div className="relative z-10 h-3" />

      {/* BOT SETUP MODAL */}
      {subModal === 'bot' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.menu.playBot}
          onClick={() => setSubModal('none')}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050507]/85 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[520px] max-h-[90dvh] flex flex-col bg-gradient-to-b from-[#14131B] to-[#0B0A0F] border border-[#D4AF37]/60 rounded-[5px] shadow-[0_24px_64px_rgba(0,0,0,0.92)] overflow-hidden animate-modal-in"
          >
            {renderCornerBrackets()}
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#12121A] shrink-0">
              <h2 className="font-display text-base font-bold uppercase tracking-widest text-[#F4EFE6]">
                {t.menu.playBot}
              </h2>
              <button
                type="button"
                onClick={() => setSubModal('none')}
                className="px-3 py-1.5 min-h-[36px] text-xs uppercase text-[#B8B2A6] hover:text-[#F4EFE6] cursor-pointer"
              >
                {t.menu.close}
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-5 overflow-y-auto">
              {/* Difficulty */}
              <div className="space-y-2">
                <div className="text-[11px] font-display uppercase tracking-widest text-[#E8C96B]">
                  {t.setup.difficultyLabel}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['apprentice', 'occultist', 'grandmaster'] as BotDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setDifficulty(diff)}
                      className={`py-2.5 px-2 min-h-[42px] text-xs font-display font-semibold uppercase tracking-wider border rounded-[3px] cursor-pointer ${
                        difficulty === diff
                          ? 'bg-[#D4AF37] border-[#F6DE8D] text-[#08080A]'
                          : 'bg-[#14131B] border-[#D4AF37]/30 text-[#C8C2B6]'
                      }`}
                    >
                      {t.setup[diff]}
                    </button>
                  ))}
                </div>
              </div>

              {renderCardModeSelector(false)}

              <button
                type="button"
                data-testid="confirm-start-bot"
                onClick={handleQuickBotStart}
                className="w-full py-3.5 min-h-[48px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-sm font-bold uppercase tracking-[0.16em] rounded-[3px] cursor-pointer"
              >
                {t.setup.startMatch}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LOCAL 2P SETUP MODAL */}
      {subModal === 'local' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.menu.playLocal}
          onClick={() => setSubModal('none')}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050507]/85 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[520px] max-h-[90dvh] flex flex-col bg-gradient-to-b from-[#14131B] to-[#0B0A0F] border border-[#D4AF37]/60 rounded-[5px] shadow-[0_24px_64px_rgba(0,0,0,0.92)] overflow-hidden animate-modal-in"
          >
            {renderCornerBrackets()}
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#12121A] shrink-0">
              <h2 className="font-display text-base font-bold uppercase tracking-widest text-[#F4EFE6]">
                {t.menu.playLocal}
              </h2>
              <button
                type="button"
                onClick={() => setSubModal('none')}
                className="px-3 py-1.5 min-h-[36px] text-xs uppercase text-[#B8B2A6] hover:text-[#F4EFE6] cursor-pointer"
              >
                {t.menu.close}
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#B8B2A6]">{t.setup.player1Name}</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={prefs.playerName}
                    onChange={(e) => onUpdatePrefs({ ...prefs, playerName: e.target.value })}
                    placeholder={GAME_BALANCE.defaultPlayerBadgeName}
                    className="w-full px-3 py-2 min-h-[40px] bg-[#09090D] border border-[#D4AF37]/45 rounded-[3px] font-display text-xs uppercase tracking-wider text-[#F4EFE6]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#B8B2A6]">{t.setup.player2Name}</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={localOpponentName}
                    onChange={(e) => setLocalOpponentName(e.target.value)}
                    placeholder={GAME_BALANCE.defaultSecondPlayerBadgeName}
                    className="w-full px-3 py-2 min-h-[40px] bg-[#09090D] border border-[#D4AF37]/45 rounded-[3px] font-display text-xs uppercase tracking-wider text-[#F4EFE6]"
                  />
                </label>
              </div>

              {renderCardModeSelector(true)}

              <button
                type="button"
                onClick={handleLocalStart}
                className="w-full py-3.5 min-h-[48px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-sm font-bold uppercase tracking-[0.16em] rounded-[3px] cursor-pointer"
              >
                {t.setup.startMatch}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ONLINE P2P ROOM MODAL (Create Waiting Room OR Join by Code) */}
      {subModal === 'p2p' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.p2p.title}
          onClick={() => {
            onCancelP2P();
            setSubModal('none');
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#050507]/85 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[540px] max-h-[90dvh] flex flex-col bg-gradient-to-b from-[#14131B] to-[#0B0A0F] border border-[#D4AF37]/60 rounded-[5px] shadow-[0_24px_64px_rgba(0,0,0,0.92)] overflow-hidden animate-modal-in"
          >
            {renderCornerBrackets()}
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#12121A] shrink-0">
              <h2 className="font-display text-base font-bold uppercase tracking-widest text-[#F4EFE6]">
                {t.p2p.title}
              </h2>
              <button
                type="button"
                onClick={() => {
                  onCancelP2P();
                  setSubModal('none');
                }}
                className="px-3 py-1.5 min-h-[36px] text-xs uppercase text-[#B8B2A6] hover:text-[#F4EFE6] cursor-pointer"
              >
                {t.menu.close}
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
              {/* Create vs Join Tabs */}
              <div className="grid grid-cols-2 border border-[#D4AF37]/40 rounded-[3px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setP2pTab('create')}
                  className={`py-2.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer ${
                    p2pTab === 'create'
                      ? 'bg-[#D4AF37] text-[#08080A]'
                      : 'bg-[#14131B] text-[#C8C2B6]'
                  }`}
                >
                  {t.p2p.createTab}
                </button>
                <button
                  type="button"
                  onClick={() => setP2pTab('join')}
                  className={`py-2.5 text-xs font-display font-bold uppercase tracking-wider cursor-pointer ${
                    p2pTab === 'join'
                      ? 'bg-[#D4AF37] text-[#08080A]'
                      : 'bg-[#14131B] text-[#C8C2B6]'
                  }`}
                >
                  {t.p2p.joinTab}
                </button>
              </div>

              {p2pTab === 'create' && (
                <div className="space-y-4">
                  {renderCardModeSelector(false)}

                  <button
                    type="button"
                    data-testid="create-room-submit"
                    onClick={() =>
                      onHostP2PRoom({
                        deckPlayMode,
                        hostName: prefs.playerName.trim() || GAME_BALANCE.defaultPlayerBadgeName,
                        hostDeckIds: resolveDeckIds(whiteDeckChoice),
                        hostDeckName: resolveDeckLabel(whiteDeckChoice),
                      })
                    }
                    className="w-full py-3 min-h-[46px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-sm font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
                  >
                    {t.p2p.createButton}
                  </button>
                </div>
              )}

              {p2pTab === 'join' && (
                <div className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-display uppercase tracking-widest text-[#E8C96B]">
                      {t.p2p.roomCodeLabel}
                    </span>
                    <input
                      type="text"
                      data-testid="join-room-input"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && p2pStatus !== 'connecting' && joinCodeInput.trim()) {
                          onJoinP2PRoom({
                            roomCode: joinCodeInput,
                            guestName:
                              prefs.playerName.trim() || GAME_BALANCE.defaultSecondPlayerBadgeName,
                          });
                        }
                      }}
                      placeholder={t.p2p.joinPlaceholder}
                      className="w-full px-3.5 py-2.5 min-h-[44px] bg-[#09090D] border border-[#D4AF37]/50 rounded-[3px] font-mono text-base tracking-[0.18em] uppercase text-[#F4EFE6]"
                    />
                  </label>

                  <p className="text-[11px] text-[#B8B2A6] leading-relaxed">
                    {prefs.locale === 'pt-BR'
                      ? 'As regras e o modo de cartas são definidos por quem criou a sala. Digite apenas o código e entre.'
                      : 'Match rules and card mode are set by the room host. Just enter the code and join.'}
                  </p>

                  <button
                    type="button"
                    data-testid="join-room-submit"
                    disabled={p2pStatus === 'connecting' || !joinCodeInput.trim()}
                    onClick={() =>
                      onJoinP2PRoom({
                        roomCode: joinCodeInput,
                        guestName:
                          prefs.playerName.trim() || GAME_BALANCE.defaultSecondPlayerBadgeName,
                      })
                    }
                    className="w-full py-3 min-h-[46px] bg-[#D4AF37] hover:bg-[#E8C96B] disabled:opacity-50 text-[#08080A] font-display text-sm font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
                  >
                    {p2pStatus === 'connecting' ? t.p2p.connecting : t.p2p.joinButton}
                  </button>
                </div>
              )}

              {p2pError && (
                <div className="p-2.5 bg-[#241013] border border-[#C23B3B] rounded-[3px] text-xs text-[#F09A9A]">
                  {t.p2p.connectionError} ({p2pError})
                </div>
              )}

              <p className="text-[11px] text-[#9E98A6] leading-relaxed">{t.p2p.syncNote}</p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
