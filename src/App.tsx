/**
 * DARK QUEEN — Root Application Shell.
 * Wires Pure Deterministic Engine, 52-Card Catalog, Tactical Bot AI, Static PeerJS P2P Sync,
 * Procedural 4-Channel Web Audio (with Castlevania-style Gothic Rock), 7 Dynamic Scenes,
 * 45°/90° Tabletop Chessboard, Animated 2D Opponent + Chest Badge, and Retractable Hand.
 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import type { ActiveVfxBurst } from './components/ChessBoard45';
import { clearHoveredCardInfo, setHoveredCardInfo } from './components/hoverCardStore';
import { MainMenu, type StartMatchConfig } from './components/MainMenu';
import type { OpponentMood } from './components/OpponentStage';
import type { TargetingStep } from './components/PlayerHand';
import { TarotCardView } from './components/TarotCardView';
import { WoodcutChessPiece, WoodcutSvgDefs } from './components/WoodcutArt';
import { GAME_BALANCE, TURN_TIMER_SECONDS } from './config/balance';
import { ALL_CARD_IDS, CARD_CATALOG, getCardById } from './data/cards';
import { OPPONENT_CHARACTERS, SCENE_REGISTRY } from './data/scenes';
import {
  canPlayCard,
  createInitialGameState,
  dispatchGameAction,
  findKingPos,
  getCardUnplayableReason,
  getEligibleGraveyardTypes,
  getLegalMovesForPiece,
  getValidCardTargets,
  isKingInCheck,
  isSquareSealed,
  oppositeColor,
  posEquals,
  type CardUnplayableReason,
} from './game/engine';
import type {
  AshPactReward,
  CardDefinition,
  CustomDeck,
  DeckPlayMode,
  GameAction,
  GameState,
  Locale,
  MusicMood,
  PieceType,
  PlayerColor,
  Pos,
  SandboxMutation,
  UserPreferences,
} from './game/types';
import { formatTemplate, getDict, pickText } from './i18n';
import {
  applyGuestDeckChange,
  applyGuestDisconnect,
  applyGuestHello,
  applyHostDeckChange,
  applyLobbyReadyToggle,
  applyRematchAccept,
  applyRematchDecline,
  buildMatchInitPayload,
  createGuestConnectingLobby,
  createHostLobby,
  createInitialRematchState,
  generateRoomCode,
  isLobbyReadyToLaunch,
  isRematchAgreed,
  type HostRoomConfig,
  type RematchVoteState,
} from './net/lobbyProtocol';
import {
  normalizeRoomCode,
  p2pManager,
  type P2PLobbySnapshot,
  type P2PMatchInitPayload,
  type P2PMessage,
  type P2PStatus,
} from './net/p2p';
import { p2pDiagnostics } from './net/p2pDiagnostics';

// Lazy-loaded Tabletop Gameplay Stage (excluded from Title Screen boot critical path)
const loadChessBoard45 = () =>
  import('./components/ChessBoard45').then((m) => ({ default: m.ChessBoard45 }));
const loadPlayerHand = () =>
  import('./components/PlayerHand').then((m) => ({ default: m.PlayerHand }));
const loadOpponentStage = () =>
  import('./components/OpponentStage').then((m) => ({ default: m.OpponentStage }));
const loadGraveyardRail = () =>
  import('./components/GraveyardRail').then((m) => ({ default: m.GraveyardRail }));
const loadCardHistoryRail = () =>
  import('./components/CardHistoryRail').then((m) => ({ default: m.CardHistoryRail }));
const loadCardHoverInspectorHost = () =>
  import('./components/CardHoverInspector').then((m) => ({ default: m.CardHoverInspectorHost }));
const loadSceneBackdrop = () =>
  import('./components/SceneBackdrop').then((m) => ({ default: m.SceneBackdrop }));
const loadTurnCountdownTimer = () =>
  import('./components/TurnCountdownTimer').then((m) => ({ default: m.TurnCountdownTimer }));

const ChessBoard45 = lazy(loadChessBoard45);
const PlayerHand = lazy(loadPlayerHand);
const OpponentStage = lazy(loadOpponentStage);
const GraveyardRail = lazy(loadGraveyardRail);
const CardHistoryRail = lazy(loadCardHistoryRail);
const CardHoverInspectorHost = lazy(loadCardHoverInspectorHost);
const SceneBackdrop = lazy(loadSceneBackdrop);
const TurnCountdownTimer = lazy(loadTurnCountdownTimer);

const CatalogModal = lazy(() =>
  import('./components/CatalogModal').then((m) => ({ default: m.CatalogModal })),
);
const DeckViewerModal = lazy(() =>
  import('./components/DeckViewerModal').then((m) => ({ default: m.DeckViewerModal })),
);
const GlossaryModal = lazy(() =>
  import('./components/GlossaryModal').then((m) => ({ default: m.GlossaryModal })),
);
const SandboxDrawer = lazy(() =>
  import('./components/SandboxDrawer').then((m) => ({ default: m.SandboxDrawer })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const TutorialModal = lazy(() =>
  import('./components/TutorialModal').then((m) => ({ default: m.TutorialModal })),
);
const WaitingRoom = lazy(() =>
  import('./components/WaitingRoom').then((m) => ({ default: m.WaitingRoom })),
);
const P2PLogPanel = lazy(() =>
  import('./components/P2PLogPanel').then((m) => ({ default: m.P2PLogPanel })),
);

async function yieldToMain(): Promise<void> {
  const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (sched && typeof sched.yield === 'function') {
    await sched.yield();
    return;
  }
  await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}

const PREFS_KEY = 'dark_queen_prefs_v1';
const DECKS_KEY = 'dark_queen_custom_decks_v1';

const DEFAULT_PREFS: UserPreferences = {
  locale: 'pt-BR',
  playerName: GAME_BALANCE.defaultPlayerBadgeName,
  cameraMode: '90deg',
  highContrast: false,
  reducedMotion: false,
  audio: {
    masterVolume: 0.72,
    musicVolume: 0.45,
    cardVolume: 0.8,
    boardVolume: 0.85,
    muted: false,
  },
};

function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      audio: { ...DEFAULT_PREFS.audio, ...(parsed.audio ?? {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function loadCustomDecks(): CustomDeck[] {
  try {
    const raw = localStorage.getItem(DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomDeck[]) : [];
  } catch {
    return [];
  }
}

function pickRandomCharacterId(excludeId?: string): string {
  const pool = OPPONENT_CHARACTERS.filter((c) => c.id !== excludeId);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

function formatUnplayableReason(reason: CardUnplayableReason, locale: Locale): string {
  const isPt = locale === 'pt-BR';
  switch (reason) {
    case 'crown_era':
      return isPt
        ? 'Era da Coroa (Rodadas 1–3): cartas ficam bloqueadas até a Rodada 4 (Decreto de Sangue, +6 Mana).'
        : 'Crown Era (Rounds 1–3): cards stay locked until Round 4 (Blood Decree, +6 Mana).';
    case 'not_your_turn':
      return isPt ? 'Aguarde o seu turno para jogar cartas.' : 'Wait for your turn to play cards.';
    case 'wrong_phase_need_pre':
      return isPt
        ? 'Carta SÚBITO: só pode ser jogada ANTES de mover sua peça.'
        : 'INSTANT card: can only be played BEFORE moving your piece.';
    case 'wrong_phase_need_post':
      return isPt
        ? 'RITUAL / VIGÍLIA / PRESSÁGIO: só pode ser jogada APÓS mover sua peça.'
        : 'RITUAL / VIGIL / OMEN: can only be played AFTER moving your piece.';
    case 'already_played_phase':
      return isPt
        ? 'Você já jogou uma carta nesta fase do turno.'
        : 'You already played a card during this turn phase.';
    case 'insufficient_mana':
      return isPt ? 'Mana insuficiente para conjurar esta carta.' : 'Not enough Mana to cast this card.';
    case 'no_valid_targets':
      return isPt
        ? 'Nenhum alvo válido disponível no tabuleiro, cemitério ou mão.'
        : 'No valid target currently available on board, graveyard, or hand.';
    case 'game_over':
      return isPt
        ? 'Aguarde a promoção de peão ou o início de uma nova partida.'
        : 'Finish pawn promotion or start a new match.';
  }
}

export function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(loadPreferences);
  const [customDecks, setCustomDecks] = useState<CustomDeck[]>(loadCustomDecks);

  const [screen, setScreen] = useState<'title' | 'lobby' | 'playing' | 'gameover'>('title');
  const screenRef = useRef(screen);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const gameStateRef = useRef<GameState | null>(null);
  const [localColor, setLocalColor] = useState<PlayerColor>('white');

  // Modals & Drawers
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogInitialTab, setCatalogInitialTab] = useState<'catalog' | 'builder'>('catalog');
  const [showGlossary, setShowGlossary] = useState(false);
  const [showDeckViewer, setShowDeckViewer] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPause, setShowPause] = useState(false);
  const [showMobileHistory, setShowMobileHistory] = useState(false);

  // Sandbox Developer God-Mode controls
  const [sandboxDrawerOpen, setSandboxDrawerOpen] = useState(true);
  const [sandboxFreeMove, setSandboxFreeMove] = useState(false);
  const [sandboxSelectedSquare, setSandboxSelectedSquare] = useState<Pos | null>(null);

  // Tabletop interaction state
  const [selectedPos, setSelectedPos] = useState<Pos | null>(null);
  const [selectedCardIndex, setSelectedCardIndex] = useState<number | null>(null);
  const [targetingStep, setTargetingStep] = useState<TargetingStep>('none');
  const [firstCardTarget, setFirstCardTarget] = useState<Pos | null>(null);
  const [chosenGraveyardType, setChosenGraveyardType] = useState<PieceType | null>(null);
  const [ashPactDiscardIndex, setAshPactDiscardIndex] = useState<number | null>(null);
  const [bloodSacrificeReviveType, setBloodSacrificeReviveType] =
    useState<Exclude<PieceType, 'king'> | null>(null);

  // Centered Board Turn Notification Crest & Ref-Managed Transient Visual Timers
  const [turnNotifyBanner, setTurnNotifyBanner] = useState<{
    key: string;
    title: string;
    subtitle: string;
  } | null>(null);
  const lastTurnKeyRef = useRef<string>('');
  const transientTimersRef = useRef<Record<string, number>>({});
  const scheduleTransient = useCallback((key: string, fn: () => void, ms: number) => {
    const prev = transientTimersRef.current[key];
    if (prev !== undefined) {
      window.clearTimeout(prev);
    }
    transientTimersRef.current[key] = window.setTimeout(() => {
      delete transientTimersRef.current[key];
      fn();
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      for (const timerId of Object.values(transientTimersRef.current)) {
        window.clearTimeout(timerId);
      }
      transientTimersRef.current = {};
    };
  }, []);

  // Transient Visual Feedback State
  const [opponentMood, setOpponentMood] = useState<OpponentMood>('idle');
  const [activeVfx, setActiveVfx] = useState<ActiveVfxBurst | null>(null);
  const [shakeBoard, setShakeBoard] = useState(false);
  const [ownerBurnCard, setOwnerBurnCard] = useState<CardDefinition | null>(null);
  const [opponentBurnFlash, setOpponentBurnFlash] = useState(false);
  const [cardRevealBanner, setCardRevealBanner] = useState<{
    card?: CardDefinition;
    isHiddenRitual?: boolean;
    actorName: string;
  } | null>(null);
  const [delayedBanner, setDelayedBanner] = useState<{
    kind: 'vigil' | 'omen';
    text: string;
  } | null>(null);
  const [eraBannerVisible, setEraBannerVisible] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // P2P State + Mutual Rematch (2/2) + Mid-Match Opponent Left Modal
  const initialRoomParam = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return normalizeRoomCode(params.get('room') ?? '');
  }, []);
  const [p2pStatus, setP2pStatus] = useState<P2PStatus>('idle');
  const [p2pRoomCode, setP2pRoomCode] = useState('');
  const [p2pError, setP2pError] = useState<string | null>(null);
  const [p2pRole, setP2pRole] = useState<'host' | 'guest'>('host');
  const [p2pLobby, setP2pLobby] = useState<P2PLobbySnapshot | null>(null);
  const [lobbyStartingDuel, setLobbyStartingDuel] = useState(false);
  const [rematchState, setRematchState] = useState<RematchVoteState>(createInitialRematchState);
  const rematchStateRef = useRef<RematchVoteState>(createInitialRematchState());
  const [opponentLeftModalOpen, setOpponentLeftModalOpen] = useState(false);
  const p2pLobbyRef = useRef<P2PLobbySnapshot | null>(null);
  const launchTimerRef = useRef<number | null>(null);
  const hostP2PConfigRef = useRef<HostRoomConfig | null>(null);
  const guestDeckIdsRef = useRef<string[]>([...ALL_CARD_IDS]);
  const lastMatchInitPayloadRef = useRef<P2PMatchInitPayload | null>(null);
  const lastJoinAttemptRef = useRef<{ roomCode: string; guestName: string } | null>(null);
  const localGuestIdRef = useRef<string>(
    `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );

  // Track last processed history event index
  const lastProcessedSeqRef = useRef<number>(-1);
  const lastStartConfigRef = useRef<StartMatchConfig | null>(null);
  const t = getDict(prefs.locale);

  // Persist preferences & apply global accessibility classes + audio volumes
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* ignore quota errors */
    }
    soundEngine.updateSettings(prefs.audio);
    document.documentElement.lang = prefs.locale;
    document.body.classList.toggle('high-contrast', prefs.highContrast);
    document.body.classList.toggle('reduced-motion', prefs.reducedMotion);
  }, [prefs]);

  // Persist custom decks
  useEffect(() => {
    try {
      localStorage.setItem(DECKS_KEY, JSON.stringify(customDecks));
    } catch {
      /* ignore */
    }
  }, [customDecks]);

  // Sync body dataset.state for testability
  useEffect(() => {
    document.body.dataset.state = showPause ? 'paused' : screen;
  }, [screen, showPause]);

  // Keep refs synchronized for side-effect-safe P2P callbacks
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  const updateRematchState = useCallback((next: RematchVoteState) => {
    rematchStateRef.current = next;
    setRematchState(next);
  }, []);

  // Determine active board perspective:
  // - Bot / P2P / Sandbox: fixed to localColor (Sandbox can flip perspective at will)
  // - Local 2P: rotates to current turn so each player views from bottom
  const perspectiveColor: PlayerColor = useMemo(() => {
    if (!gameState) return 'white';
    if (gameState.mode === 'local') return gameState.turn;
    return localColor;
  }, [gameState, localColor]);

  const opponentColor: PlayerColor = oppositeColor(perspectiveColor);

  const isMyTurn = useMemo(() => {
    if (!gameState || screen !== 'playing') return false;
    if (gameState.mode === 'local' || gameState.mode === 'sandbox') return true;
    return gameState.turn === localColor;
  }, [gameState, screen, localColor]);

  const clearTargeting = useCallback(() => {
    setSelectedCardIndex(null);
    setTargetingStep('none');
    setFirstCardTarget(null);
    setChosenGraveyardType(null);
    setAshPactDiscardIndex(null);
    setBloodSacrificeReviveType(null);
  }, []);

  const openCatalog = useCallback((tab: 'catalog' | 'builder' = 'catalog') => {
    setCatalogInitialTab(tab);
    setShowCatalog(true);
  }, []);

  // Start a Bot or Local Match
  const startMatch = useCallback(
    (config: StartMatchConfig) => {
      soundEngine.unlock();
      lastStartConfigRef.current = config;
      const whiteChar = pickRandomCharacterId();
      const blackChar = pickRandomCharacterId(whiteChar);
      const botCharDef = OPPONENT_CHARACTERS.find((c) => c.id === blackChar) ?? OPPONENT_CHARACTERS[0];

      const initial = createInitialGameState({
        seed: Date.now() & 0x7fffffff,
        mode: config.mode,
        botDifficulty: config.difficulty,
        deckPlayMode: config.deckPlayMode,
        whiteName: config.whiteName || GAME_BALANCE.defaultPlayerBadgeName,
        blackName:
          config.blackName ||
          (config.mode === 'bot'
            ? pickText(botCharDef.defaultBotName, prefs.locale)
            : GAME_BALANCE.defaultSecondPlayerBadgeName),
        whiteCharacterId: whiteChar,
        blackCharacterId: blackChar,
        whiteDeckIds: config.whiteDeckIds,
        blackDeckIds: config.blackDeckIds,
      });

      lastProcessedSeqRef.current = 0;
      lastTurnKeyRef.current = '';
      setLocalColor('white');
      setSandboxFreeMove(false);
      setSandboxSelectedSquare(null);
      setOpponentLeftModalOpen(false);
      updateRematchState(createInitialRematchState());
      setGameState(initial);
      setScreen('playing');
      setShowPause(false);
      setSelectedPos(null);
      clearTargeting();
      soundEngine.startMusic('ambient');
      soundEngine.playSfx('card_draw');
    },
    [prefs.locale, clearTargeting, updateRematchState],
  );

  // Start Developer Sandbox ("Modo Deus")
  const startSandbox = useCallback(() => {
    soundEngine.unlock();
    const whiteChar = pickRandomCharacterId();
    const blackChar = pickRandomCharacterId(whiteChar);
    const initial = createInitialGameState({
      seed: Date.now() & 0x7fffffff,
      mode: 'sandbox',
      deckPlayMode: 'random_all',
      whiteName: prefs.playerName.trim() || GAME_BALANCE.defaultPlayerBadgeName,
      blackName: 'SANDBOX',
      whiteCharacterId: whiteChar,
      blackCharacterId: blackChar,
      whiteDeckIds: [...ALL_CARD_IDS],
      blackDeckIds: [...ALL_CARD_IDS],
    });
    lastProcessedSeqRef.current = 0;
    lastTurnKeyRef.current = '';
    setLocalColor('white');
    setSandboxDrawerOpen(true);
    setSandboxFreeMove(false);
    setSandboxSelectedSquare(null);
    setOpponentLeftModalOpen(false);
    updateRematchState(createInitialRematchState());
    setGameState(initial);
    setScreen('playing');
    setShowPause(false);
    setSelectedPos(null);
    clearTargeting();
    soundEngine.startMusic('ambient');
    soundEngine.playSfx('card_draw');
  }, [prefs.playerName, clearTargeting, updateRematchState]);

  // ?autostart=1 or ?sandbox=1 verification hook
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('sandbox') === '1' && screen === 'title') {
      startSandbox();
      return;
    }
    if (params.get('autostart') === '1' && screen === 'title') {
      startMatch({
        mode: 'bot',
        difficulty: 'occultist',
        deckPlayMode: 'random_all',
        whiteName: prefs.playerName || GAME_BALANCE.defaultPlayerBadgeName,
        blackName: '',
        whiteDeckIds: [...ALL_CARD_IDS],
        blackDeckIds: [...ALL_CARD_IDS],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Initialize P2P Match from synced payload
  const bootP2PMatch = useCallback(
    (payload: P2PMatchInitPayload, myColor: PlayerColor) => {
      soundEngine.unlock();
      p2pManager.resetSeq();
      lastMatchInitPayloadRef.current = payload;
      const initial = createInitialGameState({
        seed: payload.seed,
        mode: 'p2p',
        deckPlayMode: payload.deckPlayMode,
        whiteName: payload.whiteName,
        blackName: payload.blackName,
        whiteCharacterId: payload.whiteCharacterId,
        blackCharacterId: payload.blackCharacterId,
        whiteDeckIds: payload.whiteDeckIds,
        blackDeckIds: payload.blackDeckIds,
      });
      lastProcessedSeqRef.current = 0;
      lastTurnKeyRef.current = '';
      gameStateRef.current = initial;
      setLocalColor(myColor);
      setSandboxFreeMove(false);
      setOpponentLeftModalOpen(false);
      updateRematchState(createInitialRematchState());
      setGameState(initial);
      setScreen('playing');
      setShowPause(false);
      setSelectedPos(null);
      clearTargeting();
      soundEngine.startMusic('ambient');
      soundEngine.playSfx('card_draw');
    },
    [clearTargeting, updateRematchState],
  );

  const clearLobbyLaunchTimer = useCallback(() => {
    if (launchTimerRef.current !== null) {
      window.clearTimeout(launchTimerRef.current);
      launchTimerRef.current = null;
    }
    setLobbyStartingDuel(false);
  }, []);

  const updateLobby = useCallback((next: P2PLobbySnapshot | null) => {
    p2pLobbyRef.current = next;
    setP2pLobby(next);
  }, []);

  const checkBothReadyAndLaunch = useCallback(
    (snapshot: P2PLobbySnapshot) => {
      if (p2pManager.role !== 'host') return;
      if (!isLobbyReadyToLaunch(snapshot)) {
        clearLobbyLaunchTimer();
        return;
      }
      if (launchTimerRef.current !== null) return;
      const hostCfg = hostP2PConfigRef.current;
      if (!hostCfg) return;

      setLobbyStartingDuel(true);
      launchTimerRef.current = window.setTimeout(() => {
        launchTimerRef.current = null;
        const latest = p2pLobbyRef.current;
        if (!latest || !isLobbyReadyToLaunch(latest)) {
          setLobbyStartingDuel(false);
          return;
        }
        const payload = buildMatchInitPayload(
          latest,
          hostCfg,
          guestDeckIdsRef.current,
          Date.now() & 0x7fffffff,
        );
        p2pDiagnostics.log(
          'ok',
          'lobby',
          'MATCH_INIT_SENT',
          `Ambos prontos (2/2)! Enviando início da partida (seed=${payload.seed}, modo=${payload.deckPlayMode}).`,
          `Both ready (2/2)! Sending match init (seed=${payload.seed}, mode=${payload.deckPlayMode}).`,
        );
        p2pManager.send({ type: 'match_init', payload });
        setLobbyStartingDuel(false);
        bootP2PMatch(payload, 'white');
      }, 750);
    },
    [bootP2PMatch, clearLobbyLaunchTimer],
  );

  // P2P Message Handler
  const handleP2PMessage = useCallback(
    (msg: P2PMessage) => {
      if (msg.type === 'hello') {
        if (p2pManager.role !== 'host') return;
        const hostCfg = hostP2PConfigRef.current;
        const current = p2pLobbyRef.current;
        if (!hostCfg || !current) return;

        const { lobby: nextLobby, guestDeckIds, isDuplicate } = applyGuestHello(
          current,
          hostCfg,
          {
            guestId: msg.guestId,
            guestName: msg.guestName,
            guestCharacterId: msg.guestCharacterId,
          },
          guestDeckIdsRef.current,
          (hostCharId) => pickRandomCharacterId(hostCharId),
        );
        guestDeckIdsRef.current = guestDeckIds;
        updateLobby(nextLobby);
        setP2pError(null);
        if (!isDuplicate) {
          p2pDiagnostics.log(
            'ok',
            'handshake',
            'GUEST_ACCEPTED',
            `Desafiante "${nextLobby.guestName}" entrou na sala (Pretas). Enviando regras (${nextLobby.deckPlayMode}).`,
            `Challenger "${nextLobby.guestName}" joined (Black). Sending rules (${nextLobby.deckPlayMode}).`,
          );
          soundEngine.playSfx('card_draw');
        } else {
          p2pDiagnostics.log(
            'info',
            'handshake',
            'HELLO_DUPLICATE_ACK',
            'Reenvio de hello do mesmo Desafiante — reenviando lobby_state sem alterar Pronto.',
            'Duplicate hello retry from same Challenger — re-sending lobby_state without resetting Ready.',
          );
        }
        // Always reply with authoritative Host lobby_state so Guest's hello-retry stops immediately
        p2pManager.send({ type: 'lobby_state', lobby: nextLobby });
        return;
      }

      if (msg.type === 'guest_deck_change') {
        if (p2pManager.role !== 'host') return;
        const hostCfg = hostP2PConfigRef.current;
        const current = p2pLobbyRef.current;
        if (!hostCfg || !current) return;

        const { lobby: nextLobby, guestDeckIds, accepted } = applyGuestDeckChange(
          current,
          hostCfg,
          {
            deckId: msg.deckId,
            deckName: msg.deckName,
            deckIds: msg.deckIds,
          },
          guestDeckIdsRef.current,
        );
        if (!accepted) {
          p2pDiagnostics.log(
            'warn',
            'lobby',
            'GUEST_DECK_REJECTED',
            'Troca de baralho do Desafiante recusada pelo Anfitrião (modo Sem Baralho ou baralho inválido).',
            'Challenger deck change rejected by Host (random_all mode or invalid deck).',
          );
          return;
        }
        guestDeckIdsRef.current = guestDeckIds;
        updateLobby(nextLobby);
        clearLobbyLaunchTimer();
        p2pDiagnostics.log(
          'info',
          'lobby',
          'GUEST_DECK_UPDATED',
          `Desafiante escolheu o baralho "${nextLobby.guestDeckName}".`,
          `Challenger selected deck "${nextLobby.guestDeckName}".`,
        );
        p2pManager.send({ type: 'lobby_state', lobby: nextLobby });
        return;
      }

      if (msg.type === 'lobby_state') {
        updateLobby(msg.lobby);
        setP2pRoomCode(msg.lobby.roomCode);
        setP2pError(null);
        setLobbyStartingDuel(isLobbyReadyToLaunch(msg.lobby));
        return;
      }

      if (msg.type === 'ready_toggle') {
        if (p2pManager.role !== 'host') return;
        const current = p2pLobbyRef.current;
        if (!current || !current.guestConnected) return;
        const nextLobby = applyLobbyReadyToggle(current, 'guest', msg.ready);
        updateLobby(nextLobby);
        p2pDiagnostics.log(
          'info',
          'lobby',
          'GUEST_READY_TOGGLE',
          `Desafiante marcou: ${msg.ready ? 'PRONTO' : 'NÃO PRONTO'}.`,
          `Challenger toggled Ready: ${msg.ready ? 'READY' : 'NOT READY'}.`,
        );
        p2pManager.send({ type: 'lobby_state', lobby: nextLobby });
        soundEngine.playSfx('card_draw');
        checkBothReadyAndLaunch(nextLobby);
        return;
      }

      if (msg.type === 'leave_lobby') {
        clearLobbyLaunchTimer();
        if (p2pManager.role === 'host') {
          p2pDiagnostics.log(
            'warn',
            'lobby',
            'GUEST_LEFT',
            'O Desafiante saiu da sala de espera.',
            'Challenger left the waiting room.',
          );
          const current = p2pLobbyRef.current;
          if (current) {
            updateLobby(applyGuestDisconnect(current));
          }
          setP2pStatus('waiting');
        } else {
          p2pDiagnostics.log(
            'error',
            'lobby',
            'HOST_LEFT',
            'O Anfitrião encerrou a sala de espera.',
            'The Host closed the waiting room.',
          );
          setP2pStatus('closed');
          setP2pError('HOST_LEFT');
        }
        return;
      }

      if (msg.type === 'match_leave') {
        if (screenRef.current === 'playing' && gameStateRef.current?.mode === 'p2p' && !gameStateRef.current.winner) {
          setOpponentLeftModalOpen(true);
        }
        return;
      }

      if (msg.type === 'rematch_offer' || msg.type === 'rematch_accept') {
        const remoteRole: 'host' | 'guest' = p2pManager.role === 'host' ? 'guest' : 'host';
        const nextRematch = applyRematchAccept(rematchStateRef.current, remoteRole);
        updateRematchState(nextRematch);
        if (p2pManager.role === 'host' && isRematchAgreed(nextRematch) && gameStateRef.current) {
          const prevState = gameStateRef.current;
          const prevPayload = lastMatchInitPayloadRef.current;
          const whiteChar = pickRandomCharacterId();
          const blackChar = pickRandomCharacterId(whiteChar);
          const payload: P2PMatchInitPayload = {
            seed: Date.now() & 0x7fffffff,
            deckPlayMode: prevState.deckPlayMode,
            whiteName: prevState.players.white.displayName,
            blackName: prevState.players.black.displayName,
            whiteCharacterId: whiteChar,
            blackCharacterId: blackChar,
            whiteDeckIds: prevPayload?.whiteDeckIds ? [...prevPayload.whiteDeckIds] : [...ALL_CARD_IDS],
            blackDeckIds: prevPayload?.blackDeckIds ? [...prevPayload.blackDeckIds] : [...ALL_CARD_IDS],
          };
          p2pManager.send({ type: 'rematch_request', payload });
          bootP2PMatch(payload, 'white');
        }
        return;
      }

      if (msg.type === 'rematch_decline') {
        const remoteRole: 'host' | 'guest' = p2pManager.role === 'host' ? 'guest' : 'host';
        updateRematchState(applyRematchDecline(rematchStateRef.current, remoteRole));
        window.setTimeout(() => {
          if (screenRef.current === 'gameover') {
            p2pManager.disconnect();
            setP2pStatus('idle');
            setOpponentLeftModalOpen(false);
            updateRematchState(createInitialRematchState());
            soundEngine.stopMusic();
            setShowPause(false);
            setShowDeckViewer(false);
            setGameState(null);
            setScreen('title');
          }
        }, 1800);
        return;
      }

      if (msg.type === 'match_init' || msg.type === 'rematch_request') {
        clearLobbyLaunchTimer();
        const myColor = p2pManager.role === 'host' ? 'white' : 'black';
        p2pDiagnostics.log(
          'ok',
          'sync',
          msg.type === 'rematch_request' ? 'REMATCH_BOOT' : 'MATCH_BOOT',
          `Partida sincronizada iniciada como ${myColor === 'white' ? 'Brancas (Anfitrião)' : 'Pretas (Desafiante)'} (seed=${msg.payload.seed}).`,
          `Synchronized match started as ${myColor === 'white' ? 'White (Host)' : 'Black (Challenger)'} (seed=${msg.payload.seed}).`,
        );
        bootP2PMatch(msg.payload, myColor);
        return;
      }

      if (msg.type === 'action') {
        setGameState((prev) => {
          if (!prev) return prev;
          const next = dispatchGameAction(prev, msg.action);
          if (next === prev) {
            p2pDiagnostics.log(
              'warn',
              'sync',
              'ACTION_REJECTED',
              `Ação remota #${msg.seq} (${msg.action.type}) não alterou o estado local (turno=${prev.turn}, fase=${prev.turnPhase}).`,
              `Remote action #${msg.seq} (${msg.action.type}) did not change local state (turn=${prev.turn}, phase=${prev.turnPhase}).`,
            );
            return prev;
          }
          p2pDiagnostics.log(
            'info',
            'sync',
            'ACTION_APPLIED',
            `Ação remota aplicada (#${msg.seq}: ${msg.action.type}) → turno=${next.turn}, rodada=${next.roundNumber}.`,
            `Remote action applied (#${msg.seq}: ${msg.action.type}) → turn=${next.turn}, round=${next.roundNumber}.`,
          );
          gameStateRef.current = next;
          return next;
        });
      }
    },
    [bootP2PMatch, checkBothReadyAndLaunch, clearLobbyLaunchTimer, updateLobby, updateRematchState],
  );

  const handleHostP2PRoom = useCallback(
    (opts: {
      deckPlayMode: DeckPlayMode;
      hostName: string;
      hostDeckIds: string[];
      hostDeckName: string;
    }) => {
      soundEngine.unlock();
      clearLobbyLaunchTimer();
      p2pDiagnostics.clear();
      setP2pError(null);
      setP2pRole('host');

      const hostCharId = pickRandomCharacterId();
      const fallbackGuestCharId = pickRandomCharacterId(hostCharId);
      const hostCfg: HostRoomConfig = {
        ...opts,
        hostCharacterId: hostCharId,
      };
      hostP2PConfigRef.current = hostCfg;
      guestDeckIdsRef.current = [...ALL_CARD_IDS];

      // Initialize Lobby state BEFORE opening Peer/BroadcastChannel so early `hello` packets are never dropped
      const initialCode = generateRoomCode();
      setP2pRoomCode(initialCode);
      updateLobby(createHostLobby(initialCode, hostCfg, fallbackGuestCharId));
      setScreen('lobby');

      const code = p2pManager.hostRoom(
        {
          onStatus: (status, detail) => {
            setP2pStatus(status);
            if ((status === 'creating' || status === 'waiting') && detail) {
              setP2pRoomCode(detail);
              if (p2pLobbyRef.current && p2pLobbyRef.current.roomCode !== detail) {
                updateLobby({ ...p2pLobbyRef.current, roomCode: detail });
              }
            }
            if (status === 'error') setP2pError(detail ?? 'ERROR');
          },
          onMessage: handleP2PMessage,
          onGuestDisconnected: () => {
            clearLobbyLaunchTimer();
            if (screenRef.current === 'playing' && gameStateRef.current?.mode === 'p2p' && !gameStateRef.current.winner) {
              setOpponentLeftModalOpen(true);
              return;
            }
            if (p2pLobbyRef.current) {
              updateLobby(applyGuestDisconnect(p2pLobbyRef.current));
            }
            setP2pStatus('waiting');
          },
        },
        initialCode,
      );

      if (code !== initialCode) {
        setP2pRoomCode(code);
        if (p2pLobbyRef.current) {
          updateLobby({ ...p2pLobbyRef.current, roomCode: code });
        }
      }
    },
    [clearLobbyLaunchTimer, handleP2PMessage, updateLobby],
  );

  const handleJoinP2PRoom = useCallback(
    (opts: { roomCode: string; guestName: string }) => {
      soundEngine.unlock();
      clearLobbyLaunchTimer();
      const normalized = normalizeRoomCode(opts.roomCode);
      if (!normalized || normalized.length < 7) {
        setP2pError('INVALID_CODE');
        return;
      }

      setP2pError(null);
      setP2pRole('guest');
      setP2pRoomCode(normalized);
      if (lastJoinAttemptRef.current?.roomCode !== normalized) {
        p2pDiagnostics.clear();
      }
      lastJoinAttemptRef.current = { roomCode: normalized, guestName: opts.guestName };

      const guestCharId = pickRandomCharacterId();
      const placeholderHostCharId = pickRandomCharacterId(guestCharId);
      const guestId = localGuestIdRef.current;

      updateLobby(
        createGuestConnectingLobby({
          roomCode: normalized,
          guestId,
          guestName: opts.guestName,
          guestCharacterId: guestCharId,
          placeholderHostCharacterId: placeholderHostCharId,
        }),
      );
      setScreen('lobby');

      p2pManager.joinRoom(
        normalized,
        {
          onStatus: (status, detail) => {
            setP2pStatus(status);
            if (status === 'error') setP2pError(detail ?? 'ERROR');
            if (
              status === 'closed' &&
              screenRef.current === 'playing' &&
              gameStateRef.current?.mode === 'p2p' &&
              !gameStateRef.current.winner
            ) {
              setOpponentLeftModalOpen(true);
            }
          },
          onMessage: handleP2PMessage,
        },
        {
          guestId,
          guestName: opts.guestName,
          guestCharacterId: guestCharId,
        },
      );
    },
    [clearLobbyLaunchTimer, handleP2PMessage, updateLobby],
  );

  const handleHostSelectDeck = useCallback(
    (deck: { deckId: string; deckName: string; deckIds: string[] }) => {
      if (p2pRole !== 'host' || lobbyStartingDuel) return;
      const current = p2pLobbyRef.current;
      const hostCfg = hostP2PConfigRef.current;
      if (!current || !hostCfg || current.deckPlayMode !== 'decks') return;
      const res = applyHostDeckChange(current, hostCfg, deck);
      if (!res.accepted) return;
      hostP2PConfigRef.current = res.hostConfig;
      updateLobby(res.lobby);
      clearLobbyLaunchTimer();
      if (res.lobby.guestConnected) {
        p2pManager.send({ type: 'lobby_state', lobby: res.lobby });
      }
    },
    [clearLobbyLaunchTimer, lobbyStartingDuel, p2pRole, updateLobby],
  );

  const handleGuestSelectDeck = useCallback(
    (deck: { deckId: string; deckName: string; deckIds: string[] }) => {
      if (p2pRole !== 'guest' || lobbyStartingDuel) return;
      const current = p2pLobbyRef.current;
      if (!current || !current.guestConnected || current.deckPlayMode !== 'decks') return;
      updateLobby({
        ...current,
        guestDeckId: deck.deckId,
        guestDeckName: deck.deckName,
        guestReady: false,
      });
      p2pManager.send({
        type: 'guest_deck_change',
        deckId: deck.deckId,
        deckName: deck.deckName,
        deckIds: deck.deckIds,
      });
    },
    [lobbyStartingDuel, p2pRole, updateLobby],
  );

  const handleToggleLobbyReady = useCallback(() => {
    const current = p2pLobbyRef.current;
    if (!current || lobbyStartingDuel) return;
    soundEngine.playSfx('card_draw');

    if (p2pRole === 'host') {
      const nextLobby = applyLobbyReadyToggle(current, 'host', !current.hostReady);
      updateLobby(nextLobby);
      if (nextLobby.guestConnected) {
        p2pManager.send({ type: 'lobby_state', lobby: nextLobby });
      }
      checkBothReadyAndLaunch(nextLobby);
    } else if (current.guestConnected) {
      const nextReady = !current.guestReady;
      updateLobby(applyLobbyReadyToggle(current, 'guest', nextReady));
      p2pManager.send({ type: 'ready_toggle', ready: nextReady });
    }
  }, [checkBothReadyAndLaunch, lobbyStartingDuel, p2pRole, updateLobby]);

  const handleRetryJoinP2P = useCallback(() => {
    const last = lastJoinAttemptRef.current;
    if (!last) return;
    handleJoinP2PRoom(last);
  }, [handleJoinP2PRoom]);

  const handleCancelP2P = useCallback(() => {
    clearLobbyLaunchTimer();
    p2pManager.disconnect();
    setP2pStatus('idle');
    setP2pRoomCode('');
    setP2pError(null);
    updateLobby(null);
    if (typeof window !== 'undefined' && window.location.search.includes('room=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
    setScreen((prev) => (prev === 'lobby' ? 'title' : prev));
  }, [clearLobbyLaunchTimer, updateLobby]);

  // Dispatch a local player action (and mirror over P2P when online)
  const commitLocalAction = useCallback(
    (action: GameAction) => {
      soundEngine.unlock();
      const prev = gameStateRef.current;
      if (!prev) return;
      const next = dispatchGameAction(prev, action);
      if (next === prev) return;
      gameStateRef.current = next;
      setGameState(next);
      if (prev.mode === 'p2p') {
        p2pManager.sendAction(action);
      }
    },
    [],
  );

  // React to new engine events: SFX, Adaptive Music (incl. Gothic Rock!), VFX, Burn, Era Shift
  useEffect(() => {
    if (!gameState) return;

    // 1. Adaptive Soundtrack Mood (synchronized identically on both peers!)
    const hasPendingOmen = gameState.pendingDelayed.some((d) => d.kind === 'omen');
    const desiredMood: MusicMood =
      gameState.activeScene.sceneId !== 'candle_hall'
        ? SCENE_REGISTRY[gameState.activeScene.sceneId].musicMood
        : gameState.status === 'check' || gameState.era === 'blood_decree' || hasPendingOmen
          ? 'tension'
          : 'ambient';
    soundEngine.setMusicMood(desiredMood);

    // 2. Game over transition + Victory/Defeat cadence
    if (
      (gameState.status === 'checkmate' ||
        gameState.status === 'blood_victory' ||
        gameState.status === 'stalemate') &&
      screen === 'playing'
    ) {
      setScreen('gameover');
      if (gameState.winner) {
        if (gameState.mode === 'local' || gameState.winner === perspectiveColor) {
          soundEngine.playVictoryFanfare();
        } else {
          soundEngine.playDefeatToll();
        }
      }
    }

    // 3. Process newly added history events
    const newEvents = gameState.history.filter((ev) => ev.seq > lastProcessedSeqRef.current);
    if (newEvents.length === 0) return;
    lastProcessedSeqRef.current = gameState.seq;

    for (const ev of newEvents) {
      if (ev.sfxId) {
        soundEngine.playSfx(ev.sfxId);
      }

      // Announce latest summary cleanly to screen readers (redacting hidden enemy burn & Rituals!)
      const isHiddenEnemyRitual =
        ev.actor !== perspectiveColor &&
        Boolean(ev.hiddenRitualForOpponent) &&
        gameState.mode !== 'sandbox';

      const msg = isHiddenEnemyRitual
        ? prefs.locale === 'pt-BR'
          ? `${gameState.players[ev.actor].displayName} realizou um Ritual oculto.`
          : `${gameState.players[ev.actor].displayName} performed a hidden Ritual.`
        : ev.type === 'burn' && ev.hiddenCardForOpponent && ev.actor !== perspectiveColor
          ? formatTemplate(t.hud.enemyBurnedCard, {
              name: gameState.players[ev.actor].displayName,
            })
          : prefs.locale === 'pt-BR'
            ? ev.summaryPt
            : ev.summaryEn;
      setLiveAnnouncement(msg);

      // Targeted VFX Burst & Impact Shake (NEVER leak enemy hidden Ritual square!)
      if (ev.vfxId && ev.targetPos && !isHiddenEnemyRitual) {
        setActiveVfx({ id: ev.id, vfxId: ev.vfxId, pos: ev.targetPos });
        scheduleTransient('activeVfx', () => setActiveVfx(null), 700);
      }
      if (
        !isHiddenEnemyRitual &&
        (ev.type === 'capture' ||
          ev.type === 'royal_bleed' ||
          ev.vfxId === 'belfry_collapse' ||
          ev.vfxId === 'sovereign_crown' ||
          ev.vfxId === 'iron_maiden')
      ) {
        setShakeBoard(true);
        scheduleTransient('shakeBoard', () => setShakeBoard(false), 360);
      }

      // Opponent 2D Portrait Reactions
      if (ev.actor === opponentColor && ev.type === 'card') {
        setOpponentMood('casting');
        scheduleTransient('opponentMood', () => setOpponentMood('idle'), 900);
      } else if (
        (ev.actor === perspectiveColor && (ev.bloodDamage ?? 0) > 0) ||
        (ev.type === 'omen_trigger' && ev.actor === perspectiveColor)
      ) {
        setOpponentMood('hurt');
        scheduleTransient('opponentMood', () => setOpponentMood('idle'), 750);
      } else if (ev.type === 'check' && gameState.turn === opponentColor) {
        setOpponentMood('check');
      }

      // Card Reveal Banner (for cast cards + awakened Vigils/Omens; veiled for enemy Rituals!)
      if ((ev.type === 'card' || ev.type === 'vigil_trigger' || ev.type === 'omen_trigger') && ev.cardId) {
        if (isHiddenEnemyRitual) {
          setCardRevealBanner({
            isHiddenRitual: true,
            actorName: gameState.players[ev.actor].displayName,
          });
          scheduleTransient('cardReveal', () => setCardRevealBanner(null), 2400);
        } else {
          const card = getCardById(ev.cardId);
          if (card) {
            setCardRevealBanner({
              card,
              actorName: gameState.players[ev.actor].displayName,
            });
            scheduleTransient('cardReveal', () => setCardRevealBanner(null), 2600);
          }
        }
      }

      // Explicit Vigil / Omen Awakening Toast so delayed effects are always unmistakable
      if (ev.type === 'vigil_trigger' || ev.type === 'omen_trigger') {
        setDelayedBanner({
          kind: ev.type === 'vigil_trigger' ? 'vigil' : 'omen',
          text: prefs.locale === 'pt-BR' ? ev.summaryPt : ev.summaryEn,
        });
        scheduleTransient('delayedBanner', () => setDelayedBanner(null), 3400);
      }

      // Asymmetric Overdraw Candle Burn Handling
      if (ev.type === 'burn' && ev.cardId) {
        if (ev.actor === perspectiveColor) {
          const burned = getCardById(ev.cardId);
          if (burned) {
            setOwnerBurnCard(burned);
            scheduleTransient('ownerBurn', () => setOwnerBurnCard(null), 2100);
          }
        } else {
          setOpponentBurnFlash(true);
          scheduleTransient('opponentBurn', () => setOpponentBurnFlash(false), 2100);
        }
      }

      // Era 2 Shift Banner (Round 4: O Decreto do Sangue)
      if (ev.type === 'era_shift') {
        setEraBannerVisible(true);
        scheduleTransient('eraBanner', () => setEraBannerVisible(false), 3800);
      }
    }
  }, [
    gameState,
    screen,
    perspectiveColor,
    opponentColor,
    prefs.locale,
    t.hud.enemyBurnedCard,
    scheduleTransient,
  ]);

  // Turn Notification (Centered Board Crest + Perceptible Audio Fanfare — 0.8s)
  useEffect(() => {
    if (!gameState || screen !== 'playing' || gameState.winner) return;
    const key = `${gameState.turnIndex ?? gameState.roundNumber}-${gameState.roundNumber}-${gameState.turn}`;
    if (lastTurnKeyRef.current === key) return;
    lastTurnKeyRef.current = key;

    if (gameState.mode !== 'sandbox' && gameState.turn === perspectiveColor) {
      soundEngine.playSfx('turn_notify');
      const activePlayerName = gameState.players[gameState.turn].displayName;
      const eraShort =
        gameState.era === 'blood_decree'
          ? t.hud.eraBlood
          : t.hud.eraCrown;
      const title =
        prefs.locale === 'pt-BR' ? '⚔ SEU TURNO' : '⚔ YOUR TURN';
      const subtitle =
        gameState.mode === 'local'
          ? `${activePlayerName} · ${t.hud.round} ${gameState.roundNumber} · ${eraShort}`
          : `${t.hud.round} ${gameState.roundNumber} · ${eraShort}`;
      setTurnNotifyBanner({ key, title, subtitle });
      const timer = window.setTimeout(() => setTurnNotifyBanner(null), 800);
      return () => window.clearTimeout(timer);
    }
  }, [
    gameState?.turn,
    gameState?.turnIndex,
    gameState?.roundNumber,
    gameState?.era,
    gameState?.mode,
    gameState?.winner,
    screen,
    perspectiveColor,
    prefs.locale,
    t.hud.eraBlood,
    t.hud.eraCrown,
    t.hud.round,
  ]);

  // Stable callback for TurnCountdownTimer timeout expiration
  const handleTurnTimeout = useCallback(() => {
    commitLocalAction({ type: 'PASS_TURN', reason: 'timeout' });
    clearTargeting();
    setSelectedPos(null);
  }, [commitLocalAction, clearTargeting]);

  const anyKingInCheck = useMemo(() => {
    if (!gameState) return false;
    return (
      gameState.status === 'check' ||
      isKingInCheck(gameState, perspectiveColor) ||
      isKingInCheck(gameState, opponentColor)
    );
  }, [gameState, perspectiveColor, opponentColor]);

  // Tactical Bot Turn Scheduler (~650ms per atomic step; supports White or Black Bot after P2P Bot Takeover!)
  useEffect(() => {
    if (!gameState || screen !== 'playing' || showPause || opponentLeftModalOpen) return;
    const botColor = oppositeColor(localColor);
    if (gameState.mode !== 'bot' || gameState.turn !== botColor) return;
    if (
      gameState.status === 'checkmate' ||
      gameState.status === 'blood_victory' ||
      gameState.status === 'stalemate'
    ) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        await yieldToMain();
        if (cancelled) return;
        const { chooseBotAction } = await import('./game/ai');
        if (cancelled) return;
        const botAct = chooseBotAction(gameState, gameState.botDifficulty);
        if (botAct && !cancelled) {
          setGameState((prev) => (prev ? dispatchGameAction(prev, botAct) : prev));
        }
      })();
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [gameState, screen, showPause, opponentLeftModalOpen, localColor]);

  // Compute legal moves for selected piece (shows ALL classic + castling + gold-star enchanted destinations!)
  const legalMoves = useMemo(() => {
    if (!gameState || !selectedPos || !isMyTurn || gameState.turnPhase !== 'pre_move') return [];
    if (gameState.mode === 'sandbox' && sandboxFreeMove) return [];
    const p = gameState.board[selectedPos.row][selectedPos.col];
    if (!p || p.color !== gameState.turn) return [];
    return getLegalMovesForPiece(gameState, selectedPos);
  }, [gameState, selectedPos, isMyTurn, sandboxFreeMove]);

  // Active hand/HUD sides: in Sandbox, bottom HUD/Graveyard/Deck always follow the active turn,
  // and top OpponentStage ALWAYS shows the opposite player so White & Black never duplicate!
  const activeHandColor: PlayerColor =
    gameState?.mode === 'sandbox' ? gameState.turn : perspectiveColor;
  const hudOpponentColor: PlayerColor = oppositeColor(activeHandColor);

  const targetingCard: CardDefinition | null = useMemo(() => {
    if (!gameState || selectedCardIndex === null) return null;
    const cardId = gameState.players[activeHandColor].hand[selectedCardIndex];
    return cardId ? (getCardById(cardId) ?? null) : null;
  }, [gameState, selectedCardIndex, activeHandColor]);

  // Valid board target squares for the currently selected card OR Blood Sacrifice Revive
  const validCardTargets: Pos[] = useMemo(() => {
    if (!gameState) return [];
    if (targetingStep === 'blood_sacrifice_square') {
      const open: Pos[] = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (!gameState.board[r][c] && !isSquareSealed(gameState, r, c)) {
            open.push({ row: r, col: c });
          }
        }
      }
      return open;
    }
    if (!targetingCard) return [];
    if (
      targetingStep === 'choose_graveyard' ||
      targetingStep === 'choose_discard' ||
      targetingStep === 'choose_ash_reward' ||
      targetingStep === 'none'
    ) {
      return [];
    }
    return getValidCardTargets(
      gameState,
      activeHandColor,
      targetingCard,
      targetingStep === 'second_target' ? (firstCardTarget ?? undefined) : undefined,
    );
  }, [gameState, targetingCard, targetingStep, activeHandColor, firstCardTarget]);

  const eligibleGraveyardTypes = useMemo(() => {
    if (!gameState || !targetingCard) return [];
    return getEligibleGraveyardTypes(gameState, activeHandColor, targetingCard.targetSpec.pieceTypes);
  }, [gameState, targetingCard, activeHandColor]);

  const canUseBloodSacrificeNow = useMemo(() => {
    if (!gameState || !isMyTurn || gameState.winner || gameState.pendingPromotion) return false;
    const actor = gameState.players[activeHandColor];
    if (actor.bloodSacrificeUsedThisTurn) return false;
    return actor.hp > GAME_BALANCE.bloodSacrificeDrawCost;
  }, [gameState, isMyTurn, activeHandColor]);

  // Execute card & auto-select enchanted piece so player immediately sees all unlocked moves!
  const executeCardPlay = useCallback(
    (
      card: CardDefinition,
      cardIndex: number,
      targetPos?: Pos,
      secondTargetPos?: Pos,
      revivePieceType?: PieceType,
      discardCardIndex?: number,
      discardChoice?: AshPactReward,
    ) => {
      commitLocalAction({
        type: 'PLAY_CARD',
        payload: {
          cardIndex,
          targetPos,
          secondTargetPos,
          revivePieceType,
          discardCardIndex,
          discardChoice,
        },
      });
      clearTargeting();

      // Auto-select enchanted piece if it's a pre-move Instant affecting a piece (including Sovereign King!)
      if (card.timing === 'instant' && gameState) {
        if (targetPos) {
          setSelectedPos(targetPos);
        } else if (card.id === 'sovereign_profane') {
          const kp = findKingPos(gameState.board, gameState.turn);
          if (kp) setSelectedPos(kp);
        }
      }
    },
    [commitLocalAction, clearTargeting, gameState],
  );

  // Clicking a card in the player's hand
  const handleSelectCard = useCallback(
    (idx: number) => {
      if (!gameState || !isMyTurn) return;
      if (selectedCardIndex === idx) {
        clearTargeting();
        return;
      }
      if (!canPlayCard(gameState, activeHandColor, idx)) return;
      const cardId = gameState.players[activeHandColor].hand[idx];
      const card = getCardById(cardId);
      if (!card) return;

      setSelectedPos(null);
      soundEngine.playCardSelect();

      if (card.targetSpec.scope === 'none') {
        executeCardPlay(card, idx);
        return;
      }

      setSelectedCardIndex(idx);
      setFirstCardTarget(null);
      setChosenGraveyardType(null);
      setAshPactDiscardIndex(null);
      setBloodSacrificeReviveType(null);

      if (card.targetSpec.scope === 'hand_card_and_choice') {
        setTargetingStep('choose_discard');
        return;
      }

      if (
        card.targetSpec.scope === 'graveyard_and_square' ||
        card.targetSpec.scope === 'graveyard_and_two_squares'
      ) {
        const eligible = getEligibleGraveyardTypes(
          gameState,
          activeHandColor,
          card.targetSpec.pieceTypes,
        );
        if (eligible.length === 1) {
          setChosenGraveyardType(eligible[0]);
          setTargetingStep('first_target');
        } else {
          setTargetingStep('choose_graveyard');
        }
      } else {
        setTargetingStep('first_target');
      }
    },
    [gameState, isMyTurn, selectedCardIndex, activeHandColor, clearTargeting, executeCardPlay],
  );

  const handlePickAshPactDiscard = useCallback((discardIdx: number) => {
    setAshPactDiscardIndex(discardIdx);
    setTargetingStep('choose_ash_reward');
  }, []);

  const handlePickAshPactReward = useCallback(
    (reward: AshPactReward) => {
      if (!targetingCard || selectedCardIndex === null || ashPactDiscardIndex === null) return;
      executeCardPlay(
        targetingCard,
        selectedCardIndex,
        undefined,
        undefined,
        undefined,
        ashPactDiscardIndex,
        reward,
      );
    },
    [targetingCard, selectedCardIndex, ashPactDiscardIndex, executeCardPlay],
  );

  // Clicking a square on the chessboard
  const handleSquareClick = useCallback(
    (pos: Pos) => {
      if (!gameState || !isMyTurn) return;
      if (gameState.pendingPromotion) return;
      setSandboxSelectedSquare(pos);

      // 0) Blood Sacrifice Revive Square Targeting
      if (targetingStep === 'blood_sacrifice_square' && bloodSacrificeReviveType) {
        const isValid = validCardTargets.some((sq) => posEquals(sq, pos));
        if (!isValid) return;
        commitLocalAction({
          type: 'BLOOD_SACRIFICE',
          kind: 'revive_piece',
          pieceType: bloodSacrificeReviveType,
          targetPos: pos,
        });
        clearTargeting();
        return;
      }

      // 1) Card Targeting Mode
      if (targetingCard && selectedCardIndex !== null && targetingStep !== 'none') {
        const isValid = validCardTargets.some((sq) => posEquals(sq, pos));
        if (!isValid) return;

        const scope = targetingCard.targetSpec.scope;
        if (
          scope === 'two_ally_pieces' ||
          scope === 'ranged_pair' ||
          scope === 'ally_and_king_adjacent' ||
          scope === 'two_empty_squares' ||
          scope === 'graveyard_and_two_squares'
        ) {
          if (targetingStep === 'first_target') {
            if (scope === 'graveyard_and_two_squares') {
              const secondOptions = getValidCardTargets(gameState, activeHandColor, targetingCard, pos);
              const eligibleType = chosenGraveyardType ?? targetingCard.targetSpec.pieceTypes?.[0];
              const availableInGraveyard = eligibleType
                ? gameState.players[activeHandColor].graveyard.filter((pt) => pt === eligibleType).length
                : 0;
              if (secondOptions.length === 0 || availableInGraveyard <= 1) {
                executeCardPlay(
                  targetingCard,
                  selectedCardIndex,
                  pos,
                  undefined,
                  chosenGraveyardType ?? undefined,
                );
                return;
              }
            }
            setFirstCardTarget(pos);
            setTargetingStep('second_target');
            return;
          }
          executeCardPlay(
            targetingCard,
            selectedCardIndex,
            firstCardTarget ?? undefined,
            pos,
            chosenGraveyardType ?? undefined,
          );
          return;
        }

        if (scope === 'graveyard_and_square') {
          executeCardPlay(
            targetingCard,
            selectedCardIndex,
            pos,
            undefined,
            chosenGraveyardType ?? undefined,
          );
          return;
        }

        executeCardPlay(targetingCard, selectedCardIndex, pos);
        return;
      }

      // 1.5) Sandbox God-Mode Free Move / Teleport
      if (gameState.mode === 'sandbox' && sandboxFreeMove) {
        if (selectedPos) {
          if (posEquals(selectedPos, pos)) {
            setSelectedPos(null);
            return;
          }
          if (gameState.board[selectedPos.row][selectedPos.col]) {
            commitLocalAction({
              type: 'SANDBOX_MUTATE',
              mutation: { kind: 'teleport_piece', from: selectedPos, to: pos },
            });
            setSelectedPos(null);
            return;
          }
        }
        if (gameState.board[pos.row][pos.col]) {
          setSelectedPos(pos);
        } else {
          setSelectedPos(null);
        }
        return;
      }

      // 2) Chess Move Mode (only in pre_move)
      if (gameState.turnPhase !== 'pre_move') return;

      if (selectedPos) {
        const chosenMove = legalMoves.find((m) => posEquals(m.to, pos));
        if (chosenMove) {
          commitLocalAction({
            type: 'MOVE_PIECE',
            from: chosenMove.from,
            to: chosenMove.to,
          });
          setSelectedPos(null);
          return;
        }
      }

      const clickedPiece = gameState.board[pos.row][pos.col];
      if (clickedPiece && clickedPiece.color === gameState.turn) {
        if (posEquals(selectedPos, pos)) {
          setSelectedPos(null);
        } else {
          soundEngine.playPieceSelect();
          setSelectedPos(pos);
        }
      } else {
        setSelectedPos(null);
      }
    },
    [
      gameState,
      isMyTurn,
      targetingCard,
      selectedCardIndex,
      targetingStep,
      bloodSacrificeReviveType,
      validCardTargets,
      firstCardTarget,
      chosenGraveyardType,
      selectedPos,
      legalMoves,
      sandboxFreeMove,
      activeHandColor,
      clearTargeting,
      executeCardPlay,
      commitLocalAction,
    ],
  );

  // Global keyboard shortcuts (Title Enter/Space, 1-8 Cards, E Pass, M Mute, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isTyping) return;

      if (e.key === 'Escape') {
        if (showDeckViewer) setShowDeckViewer(false);
        else if (showGlossary) setShowGlossary(false);
        else if (showCatalog) setShowCatalog(false);
        else if (showTutorial) setShowTutorial(false);
        else if (showSettings) setShowSettings(false);
        else if (showMobileHistory) setShowMobileHistory(false);
        else if (targetingCard || targetingStep !== 'none') clearTargeting();
        else if (selectedPos) setSelectedPos(null);
        else if (screen === 'playing') setShowPause((p) => !p);
        return;
      }

      if (
        screen === 'title' &&
        !showCatalog &&
        !showGlossary &&
        !showTutorial &&
        !showSettings &&
        (e.key === 'Enter' || e.key === ' ')
      ) {
        if (target?.tagName !== 'BUTTON') {
          e.preventDefault();
          startMatch({
            mode: 'bot',
            difficulty: 'occultist',
            deckPlayMode: 'random_all',
            whiteName: prefs.playerName.trim() || GAME_BALANCE.defaultPlayerBadgeName,
            blackName: '',
            whiteDeckIds: [...ALL_CARD_IDS],
            blackDeckIds: [...ALL_CARD_IDS],
          });
        }
        return;
      }

      if (
        screen !== 'playing' ||
        showPause ||
        showCatalog ||
        showGlossary ||
        showDeckViewer ||
        showTutorial ||
        showSettings
      ) {
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        setPrefs((p) => ({ ...p, audio: { ...p.audio, muted: !p.audio.muted } }));
      } else if ((e.key === 'e' || e.key === 'E') && isMyTurn && gameState?.turnPhase === 'post_move') {
        commitLocalAction({ type: 'PASS_TURN' });
        clearTargeting();
        setSelectedPos(null);
      } else if (e.key >= '1' && e.key <= '8' && isMyTurn) {
        const idx = Number(e.key) - 1;
        handleSelectCard(idx);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    showCatalog,
    showGlossary,
    showDeckViewer,
    showTutorial,
    showSettings,
    showMobileHistory,
    showPause,
    targetingCard,
    targetingStep,
    selectedPos,
    isMyTurn,
    gameState?.turnPhase,
    prefs.playerName,
    clearTargeting,
    commitLocalAction,
    handleSelectCard,
    startMatch,
  ]);

  const handleExitToMenu = () => {
    if (gameStateRef.current?.mode === 'p2p') {
      if (screenRef.current === 'playing') {
        p2pManager.send({ type: 'match_leave' });
      } else if (screenRef.current === 'gameover' && !rematchStateRef.current.declinedBy) {
        p2pManager.send({ type: 'rematch_decline', by: p2pRole });
      }
    }
    p2pManager.disconnect();
    setP2pStatus('idle');
    setOpponentLeftModalOpen(false);
    updateRematchState(createInitialRematchState());
    soundEngine.stopMusic();
    setShowPause(false);
    setShowDeckViewer(false);
    setGameState(null);
    setScreen('title');
  };

  const handleOpponentLeftBotTakeover = () => {
    setOpponentLeftModalOpen(false);
    p2pManager.disconnect();
    setP2pStatus('idle');
    setGameState((prev) => {
      if (!prev) return prev;
      const converted: GameState = {
        ...prev,
        mode: 'bot',
        botDifficulty: 'occultist',
      };
      gameStateRef.current = converted;
      return converted;
    });
  };

  const handlePlayAgain = () => {
    if (gameState?.mode === 'p2p') {
      const nextRematch = applyRematchAccept(rematchStateRef.current, p2pRole);
      updateRematchState(nextRematch);
      p2pManager.send({ type: 'rematch_accept', by: p2pRole });
      if (p2pRole === 'host' && isRematchAgreed(nextRematch)) {
        const whiteChar = pickRandomCharacterId();
        const blackChar = pickRandomCharacterId(whiteChar);
        const prevPayload = lastMatchInitPayloadRef.current;
        const payload: P2PMatchInitPayload = {
          seed: Date.now() & 0x7fffffff,
          deckPlayMode: gameState.deckPlayMode,
          whiteName: gameState.players.white.displayName,
          blackName: gameState.players.black.displayName,
          whiteCharacterId: whiteChar,
          blackCharacterId: blackChar,
          whiteDeckIds: prevPayload?.whiteDeckIds ? [...prevPayload.whiteDeckIds] : [...ALL_CARD_IDS],
          blackDeckIds: prevPayload?.blackDeckIds ? [...prevPayload.blackDeckIds] : [...ALL_CARD_IDS],
        };
        p2pManager.send({ type: 'rematch_request', payload });
        bootP2PMatch(payload, 'white');
      }
      return;
    }

    if (gameState?.mode === 'sandbox') {
      startSandbox();
      return;
    }

    if (lastStartConfigRef.current) {
      startMatch(lastStartConfigRef.current);
    } else {
      handleExitToMenu();
    }
  };

  const handleDeclineRematch = () => {
    if (gameState?.mode === 'p2p') {
      p2pManager.send({ type: 'rematch_decline', by: p2pRole });
      updateRematchState(applyRematchDecline(rematchStateRef.current, p2pRole));
      handleExitToMenu();
    }
  };

  const handleSandboxMutate = useCallback(
    (mutation: SandboxMutation) => {
      if (
        mutation.kind === 'skip_turn' ||
        mutation.kind === 'force_turn' ||
        mutation.kind === 'clear_hand' ||
        mutation.kind === 'reset_board' ||
        mutation.kind === 'remove_piece'
      ) {
        setSelectedPos(null);
        clearTargeting();
      }
      if (mutation.kind === 'reset_board') {
        setSandboxSelectedSquare(null);
        setSandboxFreeMove(false);
      }
      commitLocalAction({ type: 'SANDBOX_MUTATE', mutation });
    },
    [commitLocalAction, clearTargeting],
  );

  // Clear floating hover card inspector whenever screen transitions
  useEffect(() => {
    clearHoveredCardInfo();
  }, [screen]);

  // Quietly warm gameplay stage chunks during browser idle time after Title Screen settles
  useEffect(() => {
    if (screen !== 'title') return;
    const warm = () => {
      void loadChessBoard45();
      void loadPlayerHand();
      void loadOpponentStage();
      void loadGraveyardRail();
      void loadCardHistoryRail();
      void loadCardHoverInspectorHost();
      void loadSceneBackdrop();
      void loadTurnCountdownTimer();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 2200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(warm, 1400);
    return () => window.clearTimeout(id);
  }, [screen]);

  // Memoized King-in-Check flags so header/banner JSX never recomputes check scans inline
  const perspectiveKingInCheck = useMemo(
    () => (gameState ? isKingInCheck(gameState, perspectiveColor) : false),
    [gameState, perspectiveColor],
  );
  const opponentKingInCheck = useMemo(
    () => (gameState ? isKingInCheck(gameState, opponentColor) : false),
    [gameState, opponentColor],
  );

  // Stable callbacks preserving React.memo isolation on OpponentStage, GraveyardRail, CardHistoryRail, and PlayerHand
  const handleHoverCard = useCallback(
    (card: CardDefinition | null, note?: string, unplayableReason?: string) => {
      setHoveredCardInfo(card ? { card, contextNote: note, unplayableReason } : null);
    },
    [],
  );

  const handlePickGraveyardType = useCallback((pt: PieceType) => {
    setChosenGraveyardType(pt);
    setTargetingStep('first_target');
  }, []);

  const handlePickMobileGraveyardType = useCallback((pt: PieceType) => {
    setChosenGraveyardType(pt);
    setTargetingStep('first_target');
    setShowMobileHistory(false);
  }, []);

  const handlePassTurn = useCallback(() => {
    commitLocalAction({ type: 'PASS_TURN' });
    clearTargeting();
    setSelectedPos(null);
  }, [commitLocalAction, clearTargeting]);

  const handleOpenDeckViewer = useCallback(() => {
    setShowDeckViewer(true);
  }, []);

  const handleBloodSacrificeDraw = useCallback(() => {
    commitLocalAction({ type: 'BLOOD_SACRIFICE', kind: 'draw_card' });
  }, [commitLocalAction]);

  const handleStartBloodSacrificeRevive = useCallback(
    (pt: PieceType) => {
      if (pt === 'king') return;
      clearTargeting();
      setSelectedPos(null);
      setBloodSacrificeReviveType(pt);
      setTargetingStep('blood_sacrifice_square');
    },
    [clearTargeting],
  );

  const canPlayAtIndex = useCallback(
    (idx: number) => (gameState ? canPlayCard(gameState, activeHandColor, idx) : false),
    [gameState, activeHandColor],
  );

  const getUnplayableReasonForHand = useCallback(
    (idx: number) => {
      if (!gameState) return undefined;
      const reason = getCardUnplayableReason(gameState, activeHandColor, idx);
      return reason ? formatUnplayableReason(reason, prefs.locale) : undefined;
    },
    [gameState, activeHandColor, prefs.locale],
  );

  const isMatchScreen = screen === 'playing' || screen === 'gameover' || screen === 'lobby';

  return (
    <div
      className={`w-full bg-[#08080A] text-[#F4EFE6] font-sans relative ${
        isMatchScreen ? 'h-[100dvh] max-h-[100dvh] overflow-hidden' : 'min-h-[100dvh] overflow-x-hidden'
      }`}
    >
      <WoodcutSvgDefs />

      {/* Screen-reader live region for turn, card, check, burn & era announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* TITLE SCREEN */}
      {screen === 'title' && (
        <MainMenu
          prefs={prefs}
          customDecks={customDecks}
          initialRoomCode={initialRoomParam}
          p2pStatus={p2pStatus}
          p2pRoomCode={p2pRoomCode}
          p2pError={p2pError}
          onUpdatePrefs={setPrefs}
          onStartMatch={startMatch}
          onStartSandbox={startSandbox}
          onHostP2PRoom={handleHostP2PRoom}
          onJoinP2PRoom={handleJoinP2PRoom}
          onCancelP2P={handleCancelP2P}
          onOpenCatalog={openCatalog}
          onOpenGlossary={() => setShowGlossary(true)}
          onOpenTutorial={() => setShowTutorial(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {/* ONLINE P2P WAITING ROOM (Host creates & waits with code; Guest joins; both Ready up -> Match!) */}
      {screen === 'lobby' && p2pLobby && (
        <Suspense fallback={null}>
          <WaitingRoom
            locale={prefs.locale}
            role={p2pRole}
            p2pStatus={p2pStatus}
            p2pError={p2pError}
            lobby={p2pLobby}
            customDecks={customDecks}
            startingDuel={lobbyStartingDuel}
            onToggleReady={handleToggleLobbyReady}
            onHostSelectDeck={p2pRole === 'host' ? handleHostSelectDeck : undefined}
            onGuestSelectDeck={handleGuestSelectDeck}
            onOpenDeckBuilder={() => openCatalog('builder')}
            onRetryJoin={p2pRole === 'guest' ? handleRetryJoinP2P : undefined}
            onLeaveRoom={handleCancelP2P}
          />
        </Suspense>
      )}

      {/* ACTIVE GAMEPLAY TABLETOP — Strict Zero-Scroll Single-Viewport */}
      {(screen === 'playing' || screen === 'gameover') && gameState && (
        <Suspense fallback={<div className="h-[100dvh] w-full bg-[#08080A]" />}>
          <div className="relative h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col justify-between z-10">
            <SceneBackdrop
              activeScene={gameState.activeScene}
              locale={prefs.locale}
              isBloodDecree={gameState.era === 'blood_decree'}
            />

          {/* Compact Single-Row Top HUD Strip (Zero Website Nav) */}
          <header className="relative z-30 flex items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 bg-[#08080A]/88 border-b border-[#D4AF37]/25">
            {/* Round, Two-Era Indicator, Turn Timer & Check Badge */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="font-display text-xs sm:text-sm font-bold tracking-[0.12em] text-[#E8C96B] uppercase shrink-0">
                {t.appName}
              </span>
              <span className="text-[#4B4754]" aria-hidden="true">|</span>
              <span className="font-mono text-xs text-[#DED8CC] tabular-nums shrink-0">
                <span className="hidden sm:inline">{t.hud.round} </span>
                <span className="sm:hidden">R</span>
                {gameState.roundNumber}
              </span>
              <span
                className={`hidden sm:inline-block px-2 py-0.5 text-[10px] font-display font-bold uppercase tracking-wider border rounded-[2px] truncate ${
                  gameState.era === 'blood_decree'
                    ? 'bg-[#261014] border-[#C23B3B] text-[#F09A9A]'
                    : 'bg-[#191610] border-[#D4AF37]/50 text-[#E8C96B]'
                }`}
              >
                {gameState.era === 'blood_decree'
                  ? t.hud.eraBlood
                  : `${t.hud.eraCrown} (${Math.max(
                      0,
                      GAME_BALANCE.checkmateEraRounds - gameState.roundNumber + 1,
                    )})`}
              </span>

              {/* 200-second (03:20) Turn Countdown Timer OR Interactive Sandbox Drawer Toggle */}
              {gameState.mode === 'sandbox' ? (
                <button
                  type="button"
                  data-testid="sandbox-hud-badge"
                  onClick={() => setSandboxDrawerOpen((v) => !v)}
                  className={`px-2 sm:px-2.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider sm:tracking-widest rounded-[2px] border shrink-0 transition-colors cursor-pointer ${
                    sandboxDrawerOpen
                      ? 'bg-[#2A1F42] border-[#C4B5FD] text-[#F3E8FF] hover:bg-[#372857]'
                      : 'bg-[#1B1726] border-[#D4AF37]/70 text-[#FFE594] hover:bg-[#272038]'
                  }`}
                >
                  <span className="sm:hidden">{sandboxDrawerOpen ? '⚙ ✕' : '⚙ SBX'}</span>
                  <span className="hidden sm:inline">
                    {sandboxDrawerOpen
                      ? prefs.locale === 'pt-BR'
                        ? '⚙ SANDBOX: ABERTO ✕'
                        : '⚙ SANDBOX: OPEN ✕'
                      : prefs.locale === 'pt-BR'
                        ? '⚙ ABRIR SANDBOX'
                        : '⚙ OPEN SANDBOX'}
                  </span>
                </button>
              ) : (
                <TurnCountdownTimer
                  durationSeconds={TURN_TIMER_SECONDS}
                  turnKey={`${gameState.seed}-${gameState.turnIndex ?? gameState.roundNumber}-${gameState.roundNumber}-${gameState.turn}`}
                  paused={
                    screen !== 'playing' ||
                    showPause ||
                    opponentLeftModalOpen ||
                    Boolean(gameState.winner)
                  }
                  isMyTurn={isMyTurn}
                  locale={prefs.locale}
                  onTimeout={handleTurnTimeout}
                />
              )}

              {anyKingInCheck && (
                <span
                  data-testid="check-hud-badge"
                  className="px-2 py-0.5 bg-[#3B1015] border border-[#FF5A5A] text-[#FFE4E6] font-display text-[10px] font-bold uppercase tracking-widest rounded-[2px] animate-pulse"
                >
                  {t.hud.checkBanner}
                </span>
              )}
              {gameState.mode === 'p2p' && (p2pStatus === 'closed' || p2pStatus === 'error') && (
                <span className="px-2 py-0.5 bg-[#2B1215] border border-[#C23B3B] text-[#F09A9A] font-display text-[10px] font-bold uppercase tracking-wider rounded-[2px]">
                  {t.p2p.disconnected}
                </span>
              )}
            </div>

            {/* Center: Active Supreme Arena / Scene Indicator (never collides with Deck button!) */}
            {gameState.activeScene.sceneId !== 'candle_hall' && (
              <div
                data-testid="active-scene-badge"
                className="hidden md:flex items-center gap-1.5 px-2.5 py-0.5 border border-[#D4AF37]/45 bg-[#121017]/90 rounded-[2px] text-[10.5px] font-display font-bold tracking-[0.1em] uppercase text-[#E8C96B] truncate max-w-[260px] lg:max-w-[320px]"
              >
                <span aria-hidden="true">★</span>
                <span className="truncate">
                  {pickText(
                    (SCENE_REGISTRY[gameState.activeScene.sceneId] ?? SCENE_REGISTRY.candle_hall)
                      .name,
                    prefs.locale,
                  )}
                </span>
                <span className="font-mono text-[10px] text-[#B8B2A6] shrink-0">
                  ({gameState.activeScene.turnsRemaining}t)
                </span>
              </div>
            )}

            {/* Right Tabletop Controls: Mute, Mobile History, Glossary, Catalog 54, Settings, Pause */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setPrefs((p) => ({ ...p, audio: { ...p.audio, muted: !p.audio.muted } }))
                }
                aria-label={t.settings.muteAll}
                className="px-2.5 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/35 text-xs text-[#F4EFE6] rounded-[3px] cursor-pointer"
              >
                {prefs.audio.muted ? '✕' : '♪'}
              </button>

              <button
                type="button"
                onClick={() => setShowMobileHistory((v) => !v)}
                className="lg:hidden inline-flex items-center justify-center px-2 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/40 text-[#E8C96B] rounded-[3px] cursor-pointer"
                aria-label={t.hud.history}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 4h11a3 3 0 0 1 3 3v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 1-2z" />
                  <path d="M8 9h7M8 13h7M8 17h4" />
                </svg>
              </button>

              <button
                type="button"
                data-testid="hud-glossary-btn"
                onClick={() => setShowGlossary(true)}
                className="hidden md:inline-flex items-center px-2.5 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/35 text-[11px] font-display uppercase tracking-wider text-[#E8C96B] rounded-[3px] cursor-pointer"
              >
                {prefs.locale === 'pt-BR' ? 'Glossário' : 'Glossary'}
              </button>

              <button
                type="button"
                onClick={() => openCatalog('catalog')}
                className="hidden sm:inline-flex items-center px-2.5 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/35 text-[11px] font-display uppercase tracking-wider text-[#DED8CC] rounded-[3px] cursor-pointer"
              >
                {CARD_CATALOG.length}
              </button>

              <button
                type="button"
                onClick={() => setShowSettings(true)}
                aria-label={t.menu.settings}
                className="px-2.5 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/35 text-xs text-[#DED8CC] rounded-[3px] cursor-pointer"
              >
                ⚙
              </button>

              <button
                type="button"
                onClick={() => setShowPause(true)}
                className="px-2.5 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/40 text-[11px] font-display uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
              >
                {t.hud.pause}
              </button>
            </div>
          </header>

          {/* Mobile Active Arena Ribbon (< md only) so active scene is visible on phones without touching Deck */}
          {gameState.activeScene.sceneId !== 'candle_hall' && (
            <div
              data-testid="active-scene-badge-mobile"
              className="md:hidden relative z-30 flex items-center justify-center gap-1.5 px-2 py-0.5 bg-[#121017]/92 border-b border-[#D4AF37]/30 text-[10px] font-display font-bold tracking-[0.12em] uppercase text-[#E8C96B]"
            >
              <span aria-hidden="true">★</span>
              <span className="truncate">
                {pickText(
                  (SCENE_REGISTRY[gameState.activeScene.sceneId] ?? SCENE_REGISTRY.candle_hall).name,
                  prefs.locale,
                )}
              </span>
              <span className="font-mono text-[9.5px] text-[#B8B2A6] shrink-0">
                ({gameState.activeScene.turnsRemaining}t)
              </span>
            </div>
          )}

          {/* Main 3-Layer Single-Viewport Tabletop: Opponent -> Responsive 3-Col Board Stage -> Compact HUD + Hand + Deck */}
          <main className="relative z-20 flex-1 flex flex-col items-center justify-between py-1 gap-1 min-h-0">
            <OpponentStage
              opponent={gameState.players[hudOpponentColor]}
              locale={prefs.locale}
              isOpponentTurn={gameState.turn === hudOpponentColor}
              mood={opponentMood}
              burnFlash={opponentBurnFlash}
              isBot={gameState.mode === 'bot'}
              onHoverCard={handleHoverCard}
            />

            <div className="relative w-full max-w-[1420px] mx-auto px-2 sm:px-4 flex items-center justify-center lg:grid lg:grid-cols-[204px_minmax(0,1fr)_224px] xl:grid-cols-[224px_minmax(0,1fr)_248px] lg:items-center lg:gap-3 flex-1 min-h-0">
              {/* Non-blocking King-in-Check Warning Strip (reminds player movement stays free + Blood Decree -2 PV/+1 Mana drain!) */}
              {!gameState.winner && (perspectiveKingInCheck || opponentKingInCheck) && (
                <div
                  role="status"
                  data-testid="king-check-warning"
                  className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-30 px-3 py-1 bg-[#2C0B10]/95 border border-[#FF5A5A]/85 rounded-[3px] shadow-[0_6px_20px_rgba(0,0,0,0.85)] text-[10.5px] sm:text-[11px] font-medium text-[#FFE4E6] whitespace-nowrap max-w-[92vw] truncate"
                >
                  <span className="font-display font-bold text-[#FF8A8A] mr-1.5">
                    {t.hud.checkBanner}
                  </span>
                  <span>
                    {perspectiveKingInCheck
                      ? gameState.era === 'blood_decree'
                        ? prefs.locale === 'pt-BR'
                          ? 'Seu Rei está em xeque (-2 PV/rodada e +1 Mana p/ inimigo; movimento livre, mas Rei pode ser morto por -15 PV!)'
                          : 'Your King is in check (-2 HP/round & +1 Mana to enemy; movement stays free, but King can be slain for -15 HP!)'
                        : t.hud.checkFreeMoveHint
                      : gameState.era === 'blood_decree'
                        ? prefs.locale === 'pt-BR'
                          ? 'Rei inimigo em xeque! Sangria de -2 PV e +1 Mana por rodada (ou capture por -15 PV).'
                          : 'Enemy King in check! Draining -2 HP & +1 Mana each round (or capture for -15 HP).'
                        : t.hud.enemyCheckHint}
                  </span>
                </div>
              )}

              {/* Sandbox Free Move Status Banner */}
              {gameState.mode === 'sandbox' && sandboxFreeMove && (
                <div
                  role="status"
                  data-testid="sandbox-free-move-banner"
                  className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-30 px-3 py-1 bg-[#1F1435]/95 border border-[#C4B5FD]/85 rounded-[3px] shadow-[0_6px_20px_rgba(0,0,0,0.85)] text-[10.5px] sm:text-[11px] font-medium text-[#F3E8FF] whitespace-nowrap max-w-[92vw] truncate"
                >
                  {prefs.locale === 'pt-BR'
                    ? '✦ MOVER LIVRE ATIVO: clique em qualquer peça e depois em qualquer casa para teleportar'
                    : '✦ FREE MOVE ACTIVE: click any piece then click any square to teleport'}
                </div>
              )}

              {/* Left Column: Always-Open Symmetric Graveyard / Cemitério Panel (Desktop >= 1024px) */}
              <div className="hidden lg:flex items-center justify-start h-full min-h-0 dq-contain-layout">
                <GraveyardRail
                  state={gameState}
                  perspectiveColor={activeHandColor}
                  opponentColor={hudOpponentColor}
                  locale={prefs.locale}
                  eligibleGraveyardTypes={eligibleGraveyardTypes}
                  isPickingGraveyard={targetingStep === 'choose_graveyard'}
                  onPickGraveyardType={handlePickGraveyardType}
                />
              </div>

              {/* Center Column: Board Stage + Centered Turn Start Crest */}
              <div className="relative flex flex-col items-center justify-center min-w-0">
                <ChessBoard45
                  state={gameState}
                  perspectiveColor={perspectiveColor}
                  locale={prefs.locale}
                  selectedPos={selectedPos}
                  legalMoves={legalMoves}
                  validCardTargets={validCardTargets}
                  firstCardTarget={firstCardTarget}
                  activeVfx={activeVfx}
                  shakeBoard={shakeBoard}
                  freeMoveMode={gameState.mode === 'sandbox' && sandboxFreeMove}
                  sandboxSelectedSquare={gameState.mode === 'sandbox' ? sandboxSelectedSquare : null}
                  onSquareClick={handleSquareClick}
                />

                {/* Centered Turn Start Visual Crest right in the middle of the chessboard! */}
                {turnNotifyBanner && (
                  <div
                    key={turnNotifyBanner.key}
                    role="status"
                    data-testid="turn-notify-banner"
                    className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center px-3"
                  >
                    <div className="animate-turn-banner relative flex flex-col items-center text-center px-6 sm:px-9 py-3 sm:py-4 rounded-[5px] bg-[#120E08]/98 border-2 border-[#F6DE8D] shadow-[0_0_64px_rgba(212,175,55,0.62),0_16px_42px_rgba(0,0,0,0.96)] max-w-[92%]">
                      <span className="pointer-events-none absolute top-1 left-1 w-2.5 h-2.5 border-t border-l border-[#FFE594]" />
                      <span className="pointer-events-none absolute top-1 right-1 w-2.5 h-2.5 border-t border-r border-[#FFE594]" />
                      <span className="pointer-events-none absolute bottom-1 left-1 w-2.5 h-2.5 border-b border-l border-[#FFE594]" />
                      <span className="pointer-events-none absolute bottom-1 right-1 w-2.5 h-2.5 border-b border-r border-[#FFE594]" />
                      <div className="font-display text-lg sm:text-2xl font-bold uppercase tracking-[0.22em] text-[#FFF0B3] drop-shadow-[0_2px_14px_rgba(232,201,107,0.75)]">
                        {turnNotifyBanner.title}
                      </div>
                      <div className="mt-1 font-mono text-[10.5px] sm:text-xs font-semibold tracking-[0.12em] uppercase text-[#EFE9DC]">
                        {turnNotifyBanner.subtitle}
                      </div>
                    </div>
                  </div>
                )}

                {/* Subtle Floating Legend Strip when a piece is selected */}
                {selectedPos && legalMoves.length > 0 && (
                  <div className="pointer-events-none absolute -bottom-3.5 left-1/2 -translate-x-1/2 flex items-center gap-3 px-2.5 py-0.5 bg-[#0B0B10]/94 border border-[#D4AF37]/40 rounded-[3px] text-[10px] text-[#C8C2B6] whitespace-nowrap z-30 shadow-[0_4px_12px_rgba(0,0,0,0.8)]">
                    <span className="flex items-center gap-1">
                      <span className="inline-block w-1.5 h-1.5 rotate-45 bg-[#F4EFE6]" />
                      {t.hud.classicMoveLegend}
                    </span>
                    <span className="flex items-center gap-1 text-[#E8C96B]">
                      <span>✦</span>
                      {t.hud.enchantedMoveLegend}
                    </span>
                  </div>
                )}
              </div>

              {/* Right Column: 10-Turn Unified Match History Panel (also shown in Sandbox whenever Drawer is closed!) */}
              <div className="hidden lg:flex items-center justify-end h-full min-h-0 dq-contain-layout">
                {(gameState.mode !== 'sandbox' || !sandboxDrawerOpen) && (
                  <CardHistoryRail
                    state={gameState}
                    perspectiveColor={activeHandColor}
                    locale={prefs.locale}
                    onHoverCard={handleHoverCard}
                  />
                )}
              </div>
            </div>

            <PlayerHand
              player={gameState.players[activeHandColor]}
              era={gameState.era}
              roundNumber={gameState.roundNumber}
              locale={prefs.locale}
              isMyTurn={isMyTurn}
              turnPhase={gameState.turnPhase}
              extraMovesRemaining={gameState.players[activeHandColor].extraMovesRemaining}
              canPlayAtIndex={canPlayAtIndex}
              getUnplayableReason={getUnplayableReasonForHand}
              selectedCardIndex={selectedCardIndex}
              onSelectCard={handleSelectCard}
              onHoverCard={handleHoverCard}
              onCancelTargeting={clearTargeting}
              onPassTurn={handlePassTurn}
              onOpenDeckViewer={handleOpenDeckViewer}
              canUseBloodSacrifice={canUseBloodSacrificeNow}
              onBloodSacrificeDraw={handleBloodSacrificeDraw}
              onStartBloodSacrificeRevive={handleStartBloodSacrificeRevive}
              bloodSacrificeReviveType={bloodSacrificeReviveType}
              targetingCard={targetingCard}
              targetingStep={targetingStep}
              eligibleGraveyardTypes={eligibleGraveyardTypes}
              onPickGraveyardType={handlePickGraveyardType}
              onPickAshPactDiscard={handlePickAshPactDiscard}
              onPickAshPactReward={handlePickAshPactReward}
              ownerBurnCard={ownerBurnCard}
            />
          </main>

          {/* Developer Sandbox God-Mode Drawer */}
          {screen === 'playing' && gameState.mode === 'sandbox' && (
            <Suspense fallback={null}>
              <SandboxDrawer
                state={gameState}
                locale={prefs.locale}
                open={sandboxDrawerOpen}
                onToggleOpen={() => setSandboxDrawerOpen((v) => !v)}
                freeMoveMode={sandboxFreeMove}
                onToggleFreeMove={() => {
                  setSandboxFreeMove((v) => !v);
                  setSelectedPos(null);
                }}
                perspective={localColor}
                onFlipPerspective={() => setLocalColor((c) => oppositeColor(c))}
                selectedSquare={sandboxSelectedSquare}
                onMutate={handleSandboxMutate}
              />
            </Suspense>
          )}

          {/* Full-Detail Floating Hover Card Inspector (zero root re-renders via external store) */}
          <CardHoverInspectorHost locale={prefs.locale} />

          {/* Mobile / Tablet Slide-Over Played-Card History & Graveyard Drawer */}
          {showMobileHistory && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.hud.history}
              className="lg:hidden fixed inset-0 z-50 flex justify-end bg-[#050507]/80"
              onClick={() => setShowMobileHistory(false)}
            >
              <div
                className="w-[290px] max-w-[85vw] h-full p-2 bg-[#0B0A0F] border-l border-[#D4AF37]/45 flex flex-col gap-2 animate-drawer-in"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowMobileHistory(false)}
                    className="px-3 py-1.5 text-xs font-display uppercase tracking-wider text-[#F4EFE6] border border-[#D4AF37]/45 bg-[#15141C] rounded-[3px] cursor-pointer"
                  >
                    {t.menu.close}
                  </button>
                </div>
                <div className="flex flex-col gap-2 overflow-hidden">
                  <CardHistoryRail
                    state={gameState}
                    perspectiveColor={activeHandColor}
                    locale={prefs.locale}
                    compactDrawer
                    onHoverCard={handleHoverCard}
                  />
                  <GraveyardRail
                    state={gameState}
                    perspectiveColor={activeHandColor}
                    opponentColor={hudOpponentColor}
                    locale={prefs.locale}
                    compactDrawer
                    eligibleGraveyardTypes={eligibleGraveyardTypes}
                    isPickingGraveyard={targetingStep === 'choose_graveyard'}
                    onPickGraveyardType={handlePickMobileGraveyardType}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Turn Start Notification Crest now renders centered directly over the chessboard above */}

          {/* Transient Card Reveal Overlay (Veiled for hidden enemy Rituals!) */}
          {cardRevealBanner && (
            <div className="pointer-events-none fixed top-16 left-4 z-40 hidden sm:flex flex-col items-start gap-1 animate-card-reveal">
              <div className="px-2.5 py-1 bg-[#141218]/95 border border-[#D4AF37]/65 text-[11px] font-display uppercase tracking-widest text-[#F6DE8D]">
                {cardRevealBanner.actorName}
              </div>
              {cardRevealBanner.isHiddenRitual ? (
                <div
                  data-testid="hidden-ritual-banner"
                  className="w-[186px] p-3.5 rounded-[4px] bg-[#1B0B0F]/96 border-2 border-[#DC4444] shadow-[0_14px_38px_rgba(0,0,0,0.92)] text-center space-y-1.5"
                >
                  <div className="text-xl text-[#F87171]">⛧</div>
                  <div className="font-display text-xs font-bold uppercase tracking-widest text-[#FCA5A5]">
                    {prefs.locale === 'pt-BR' ? 'Ritual Oculto' : 'Hidden Ritual'}
                  </div>
                  <p className="text-[11px] text-[#D8CFC0] leading-snug">
                    {prefs.locale === 'pt-BR'
                      ? 'Seu adversário conjurou um Ritual em segredo. O efeito e o alvo permanecem ocultos.'
                      : 'Your opponent cast a Ritual in secret. Its effect and target remain concealed.'}
                  </p>
                </div>
              ) : (
                cardRevealBanner.card && (
                  <div className="w-[168px]">
                    <TarotCardView card={cardRevealBanner.card} locale={prefs.locale} />
                  </div>
                )
              )}
            </div>
          )}

          {/* Vigil / Omen Awakening Toast */}
          {delayedBanner && (
            <div
              role="status"
              data-testid="delayed-effect-banner"
              className="pointer-events-none fixed inset-x-4 top-24 z-50 flex justify-center"
            >
              <div
                className={`max-w-[520px] px-4 py-2 rounded-[4px] border shadow-[0_12px_36px_rgba(0,0,0,0.9)] text-xs sm:text-sm font-medium text-center animate-modal-in ${
                  delayedBanner.kind === 'vigil'
                    ? 'bg-[#0B1724]/96 border-[#56B4F5] text-[#BAE6FD]'
                    : 'bg-[#1B0D07]/96 border-[#D95D24] text-[#FDBA74]'
                }`}
              >
                {delayedBanner.kind === 'vigil' ? '✦ ' : '☠ '}
                {delayedBanner.text}
              </div>
            </div>
          )}

          {/* Dramatic Round 4 Era Shift Banner: O DECRETO DO SANGUE */}
          {eraBannerVisible && (
            <div
              role="alert"
              className="pointer-events-none fixed inset-x-4 top-1/3 z-50 flex justify-center"
            >
              <div className="max-w-[560px] px-6 py-4 bg-[#180A0D]/95 border-2 border-[#C23B3B] rounded-[4px] shadow-[0_0_60px_rgba(194,59,59,0.6)] text-center space-y-1.5 animate-modal-in">
                <div className="font-display text-xl sm:text-2xl font-bold tracking-[0.2em] text-[#F6DE8D] uppercase">
                  ✦ {t.hud.eraBlood} ✦
                </div>
                <p className="text-xs sm:text-sm text-[#F4EFE6]">{t.hud.eraShiftNotice}</p>
              </div>
            </div>
          )}

          {/* Pawn Promotion Picker Modal (4 Classic Pieces + 5th Option: Sacrifice for +4 Random Cards!) */}
          {gameState.pendingPromotion && gameState.pendingPromotion.color === activeHandColor && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.hud.promoteTitle}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050507]/85 backdrop-blur-[2px]"
            >
              <div className="bg-[#0E0E14] border border-[#D4AF37]/65 rounded-[4px] p-5 max-w-md w-full text-center space-y-4 animate-modal-in">
                <h2 className="font-display text-base font-bold uppercase tracking-widest text-[#E8C96B]">
                  {t.hud.promoteTitle}
                </h2>
                <div className="grid grid-cols-4 gap-2">
                  {(['queen', 'rook', 'bishop', 'knight'] as const).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => commitLocalAction({ type: 'PROMOTE_PAWN', pieceType: pt })}
                      className="flex flex-col items-center gap-1 p-2.5 bg-[#16151E] hover:bg-[#252232] border border-[#D4AF37]/50 rounded-[3px] cursor-pointer"
                    >
                      <span className="w-11 h-11">
                        <WoodcutChessPiece type={pt} color={activeHandColor} />
                      </span>
                      <span className="text-[11px] font-medium text-[#F4EFE6]">
                        {t.pieces[pt]}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  data-testid="promote-sacrifice-cards"
                  onClick={() =>
                    commitLocalAction({ type: 'PROMOTE_PAWN', pieceType: 'sacrifice_cards' })
                  }
                  className="w-full py-2.5 px-3 bg-gradient-to-r from-[#2D1016] via-[#3F151D] to-[#2D1016] hover:brightness-115 border border-[#E8C96B]/80 rounded-[3px] text-xs font-display font-bold uppercase tracking-wider text-[#FFE594] cursor-pointer"
                >
                  ✦{' '}
                  {prefs.locale === 'pt-BR'
                    ? 'Sacrificar Peão → +4 Cartas Aleatórias (fora do baralho)'
                    : 'Sacrifice Pawn → +4 Random Cards (outside deck)'}
                </button>
              </div>
            </div>
          )}

          {/* Opponent Left / Disconnected Mid-Match Modal (P2P -> End Match OR Bot Takeover!) */}
          {opponentLeftModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              data-testid="opponent-left-modal"
              className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#050507]/88 backdrop-blur-[2px]"
            >
              <div className="w-full max-w-[420px] bg-[#0E0E14] border-2 border-[#C23B3B] rounded-[4px] p-6 text-center space-y-4 shadow-[0_24px_70px_rgba(0,0,0,0.95)] animate-modal-in">
                <div className="text-3xl text-[#F87171]">⚠</div>
                <h2 className="font-display text-lg font-bold uppercase tracking-[0.16em] text-[#FFE4E6]">
                  {prefs.locale === 'pt-BR'
                    ? 'Adversário Saiu da Partida'
                    : 'Opponent Left the Match'}
                </h2>
                <p className="text-xs sm:text-sm text-[#CFC8BC] leading-relaxed">
                  {prefs.locale === 'pt-BR'
                    ? 'A conexão com seu oponente foi encerrada. Você pode encerrar a partida agora ou deixar um Bot assumir o controle e continuar de onde parou.'
                    : 'Your opponent disconnected from the duel. You may end the match now or let an AI Bot take over and finish from the exact current state.'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    data-testid="opponent-left-bot-btn"
                    onClick={handleOpponentLeftBotTakeover}
                    className="flex-1 py-3 min-h-[44px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-xs font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
                  >
                    {prefs.locale === 'pt-BR' ? 'Bot Assumir' : 'Let Bot Take Over'}
                  </button>
                  <button
                    type="button"
                    data-testid="opponent-left-end-btn"
                    onClick={handleExitToMenu}
                    className="flex-1 py-3 min-h-[44px] bg-[#241013] hover:bg-[#35171C] border border-[#C23B3B]/70 text-xs font-display uppercase tracking-widest text-[#FCA5A5] rounded-[3px] cursor-pointer"
                  >
                    {prefs.locale === 'pt-BR' ? 'Encerrar Partida' : 'End Match'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Pause Overlay */}
          {showPause && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.pause.title}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050507]/85 backdrop-blur-[2px]"
            >
              <div className="w-full max-w-[360px] max-h-[90dvh] overflow-y-auto bg-[#0E0E14] border border-[#D4AF37]/60 rounded-[4px] p-6 space-y-3 text-center animate-modal-in">
                <h2 className="font-display text-xl font-bold uppercase tracking-[0.18em] text-[#F6DE8D] mb-4">
                  {t.pause.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowPause(false)}
                  className="w-full py-3 min-h-[44px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-xs font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
                >
                  {t.pause.resume}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPause(false);
                    setShowGlossary(true);
                  }}
                  className="w-full py-2.5 min-h-[42px] bg-[#15141C] hover:bg-[#201E2B] border border-[#D4AF37]/40 text-xs font-display uppercase tracking-wider text-[#E8C96B] rounded-[3px] cursor-pointer"
                >
                  {prefs.locale === 'pt-BR' ? 'Glossário' : 'Glossary'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPause(false);
                    setShowTutorial(true);
                  }}
                  className="w-full py-2.5 min-h-[42px] bg-[#15141C] hover:bg-[#201E2B] border border-[#D4AF37]/40 text-xs font-display uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
                >
                  {t.menu.tutorial}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPause(false);
                    setShowSettings(true);
                  }}
                  className="w-full py-2.5 min-h-[42px] bg-[#15141C] hover:bg-[#201E2B] border border-[#D4AF37]/40 text-xs font-display uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
                >
                  {t.menu.settings}
                </button>
                <button
                  type="button"
                  onClick={handleExitToMenu}
                  className="w-full py-2.5 min-h-[42px] bg-[#221013] hover:bg-[#31161A] border border-[#C23B3B]/60 text-xs font-display uppercase tracking-wider text-[#F09A9A] rounded-[3px] cursor-pointer"
                >
                  {t.pause.exitToMenu}
                </button>
                {gameState.mode === 'p2p' && (
                  <div className="pt-2 text-left">
                    <Suspense fallback={null}>
                      <P2PLogPanel
                        locale={prefs.locale}
                        role={p2pRole}
                        roomCode={p2pRoomCode}
                        p2pStatus={p2pStatus}
                      />
                    </Suspense>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Game Over Modal (with Mutual 2/2 Rematch in P2P!) */}
          {screen === 'gameover' && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.gameover.victory}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050507]/88 backdrop-blur-[2px]"
            >
              <div className="w-full max-w-[440px] max-h-[90dvh] overflow-y-auto bg-[#0E0E14] border-2 border-[#D4AF37] rounded-[4px] p-6 text-center space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.95)] animate-modal-in">
                <div className="space-y-1.5">
                  <div className="text-3xl text-[#E8C96B]" aria-hidden="true">
                    {gameState.winner === perspectiveColor ? '♛' : gameState.winner ? '☠' : '✦'}
                  </div>
                  <h2 className="font-display text-2xl font-bold uppercase tracking-[0.18em] text-[#F6DE8D]">
                    {gameState.mode === 'local'
                      ? gameState.winner
                        ? `${gameState.players[gameState.winner].displayName} — ${t.gameover.victory}`
                        : t.gameover.draw
                      : gameState.winner === perspectiveColor
                        ? t.gameover.victory
                        : gameState.winner
                          ? t.gameover.defeat
                          : t.gameover.draw}
                  </h2>
                  <p className="text-sm text-[#C8C2B6]">
                    {gameState.winReason === 'checkmate'
                      ? t.gameover.byCheckmate
                      : gameState.winReason === 'blood_zero'
                        ? t.gameover.byBloodZero
                        : t.gameover.byStalemate}
                  </p>
                </div>

                {/* Match Summary Stats */}
                <div className="grid grid-cols-3 gap-2 p-3 bg-[#14131B] border border-[#D4AF37]/30 rounded-[3px] font-mono text-xs">
                  <div>
                    <div className="text-[#B8B2A6] text-[10px] uppercase">{t.gameover.roundsPlayed}</div>
                    <div className="text-base font-bold text-[#F4EFE6] tabular-nums">
                      {gameState.roundNumber}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#B8B2A6] text-[10px] uppercase">{t.gameover.cardsPlayed}</div>
                    <div className="text-base font-bold text-[#E8C96B] tabular-nums">
                      {gameState.players[perspectiveColor].cardsPlayedCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#B8B2A6] text-[10px] uppercase">{t.gameover.captures}</div>
                    <div className="text-base font-bold text-[#F09A9A] tabular-nums">
                      {gameState.players[perspectiveColor].capturesCount}
                    </div>
                  </div>
                </div>

                {/* P2P Mutual Rematch Status Banner */}
                {gameState.mode === 'p2p' && (
                  <div className="px-3 py-2 rounded-[3px] bg-[#14131B] border border-[#D4AF37]/35 text-xs text-[#DED8CC]">
                    {rematchState.declinedBy ? (
                      <span className="text-[#F87171]">
                        {prefs.locale === 'pt-BR'
                          ? 'Revanche recusada — encerrando e voltando ao menu...'
                          : 'Rematch declined — returning to menu...'}
                      </span>
                    ) : (
                      <span>
                        {prefs.locale === 'pt-BR'
                          ? `Revanche Mútua: ${(rematchState.hostAccepted ? 1 : 0) + (rematchState.guestAccepted ? 1 : 0)}/2 confirmados`
                          : `Mutual Rematch: ${(rematchState.hostAccepted ? 1 : 0) + (rematchState.guestAccepted ? 1 : 0)}/2 confirmed`}
                        {((p2pRole === 'host' && rematchState.guestAccepted && !rematchState.hostAccepted) ||
                          (p2pRole === 'guest' && rematchState.hostAccepted && !rematchState.guestAccepted)) &&
                          (prefs.locale === 'pt-BR'
                            ? ' — Adversário quer revanche!'
                            : ' — Opponent wants a rematch!')}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  {!(gameState.mode === 'p2p' && rematchState.declinedBy) && (() => {
                    const myAccepted =
                      gameState.mode === 'p2p' &&
                      (p2pRole === 'host' ? rematchState.hostAccepted : rematchState.guestAccepted);
                    return (
                      <button
                        type="button"
                        disabled={myAccepted}
                        onClick={handlePlayAgain}
                        className="flex-1 py-3 min-h-[46px] bg-[#D4AF37] hover:bg-[#E8C96B] disabled:opacity-60 text-[#08080A] font-display text-xs font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
                      >
                        {gameState.mode === 'p2p'
                          ? myAccepted
                            ? prefs.locale === 'pt-BR'
                              ? 'Aguardando (1/2)...'
                              : 'Waiting (1/2)...'
                            : prefs.locale === 'pt-BR'
                              ? 'Aceitar Revanche'
                              : 'Accept Rematch'
                          : t.gameover.playAgain}
                      </button>
                    );
                  })()}
                  {gameState.mode === 'p2p' && !rematchState.declinedBy && (
                    <button
                      type="button"
                      onClick={handleDeclineRematch}
                      className="px-4 py-3 min-h-[46px] bg-[#241013] hover:bg-[#35171C] border border-[#C23B3B]/60 text-xs font-display uppercase tracking-widest text-[#FCA5A5] rounded-[3px] cursor-pointer"
                    >
                      {prefs.locale === 'pt-BR' ? 'Recusar' : 'Decline'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExitToMenu}
                    className="flex-1 py-3 min-h-[46px] bg-[#15141C] hover:bg-[#201E2B] border border-[#D4AF37]/45 text-xs font-display uppercase tracking-widest text-[#F4EFE6] rounded-[3px] cursor-pointer"
                  >
                    {t.gameover.backToMenu}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Remaining Deck Viewer Modal (Anti-spoiler sorted by Cost -> Name) */}
          {showDeckViewer && (
            <Suspense fallback={null}>
              <DeckViewerModal
                deckIds={gameState.players[activeHandColor].deck}
                locale={prefs.locale}
                onClose={() => setShowDeckViewer(false)}
              />
            </Suspense>
          )}
          </div>
        </Suspense>
      )}

      {/* SHARED MODALS (lazy-loaded, accessible from Menu, Waiting Room & In-Game) */}
      <Suspense fallback={null}>
        {showCatalog && (
          <CatalogModal
            locale={prefs.locale}
            customDecks={customDecks}
            initialTab={catalogInitialTab}
            onSaveCustomDeck={(deck) =>
              setCustomDecks((prev) => {
                const exists = prev.some((d) => d.id === deck.id);
                return exists ? prev.map((d) => (d.id === deck.id ? deck : d)) : [...prev, deck];
              })
            }
            onDeleteCustomDeck={(id) => setCustomDecks((prev) => prev.filter((d) => d.id !== id))}
            onClose={() => setShowCatalog(false)}
          />
        )}

        {showGlossary && (
          <GlossaryModal locale={prefs.locale} onClose={() => setShowGlossary(false)} />
        )}

        {showTutorial && (
          <TutorialModal
            locale={prefs.locale}
            onClose={() => setShowTutorial(false)}
            onOpenGlossary={() => {
              setShowTutorial(false);
              setShowGlossary(true);
            }}
          />
        )}

        {showSettings && (
          <SettingsModal
            prefs={prefs}
            onChangePrefs={setPrefs}
            onClose={() => setShowSettings(false)}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;
