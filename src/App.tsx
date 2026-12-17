/**
 * DARK QUEEN — Root Application Shell.
 * Wires Pure Deterministic Engine, 52-Card Catalog, Tactical Bot AI, Static PeerJS P2P Sync,
 * Procedural 4-Channel Web Audio (with Castlevania-style Gothic Rock), 7 Dynamic Scenes,
 * 45°/90° Tabletop Chessboard, Animated 2D Opponent + Chest Badge, and Retractable Hand.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { CardHistoryRail } from './components/CardHistoryRail';
import { CardHoverInspector } from './components/CardHoverInspector';
import { CatalogModal } from './components/CatalogModal';
import { ChessBoard45, type ActiveVfxBurst } from './components/ChessBoard45';
import { GraveyardRail } from './components/GraveyardRail';
import { MainMenu, type StartMatchConfig } from './components/MainMenu';
import { OpponentStage, type OpponentMood } from './components/OpponentStage';
import { PlayerHand } from './components/PlayerHand';
import { SceneBackdrop } from './components/SceneBackdrop';
import { SettingsModal } from './components/SettingsModal';
import { TarotCardView } from './components/TarotCardView';
import { TutorialModal } from './components/TutorialModal';
import { WaitingRoom } from './components/WaitingRoom';
import { P2PLogPanel } from './components/P2PLogPanel';
import { WoodcutChessPiece, WoodcutSvgDefs } from './components/WoodcutArt';
import { GAME_BALANCE } from './config/balance';
import { ALL_52_CARD_IDS, getCardById } from './data/cards';
import { OPPONENT_CHARACTERS, SCENE_REGISTRY } from './data/scenes';
import { chooseBotAction } from './game/ai';
import {
  canPlayCard,
  createInitialGameState,
  dispatchGameAction,
  findKingPos,
  getEligibleGraveyardTypes,
  getLegalMovesForPiece,
  getValidCardTargets,
  isKingInCheck,
  oppositeColor,
  posEquals,
} from './game/engine';
import type {
  CardDefinition,
  CustomDeck,
  DeckPlayMode,
  GameAction,
  GameState,
  MusicMood,
  PieceType,
  PlayerColor,
  Pos,
  UserPreferences,
} from './game/types';
import { formatTemplate, getDict, pickText } from './i18n';
import {
  applyGuestDeckChange,
  applyGuestDisconnect,
  applyGuestHello,
  applyLobbyReadyToggle,
  buildMatchInitPayload,
  createGuestConnectingLobby,
  createHostLobby,
  generateRoomCode,
  isLobbyReadyToLaunch,
  type HostRoomConfig,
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

export function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(loadPreferences);
  const [customDecks, setCustomDecks] = useState<CustomDeck[]>(loadCustomDecks);

  const [screen, setScreen] = useState<'title' | 'lobby' | 'playing' | 'gameover'>('title');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const gameStateRef = useRef<GameState | null>(null);
  const [localColor, setLocalColor] = useState<PlayerColor>('white');

  // Modals & Drawers
  const [showCatalog, setShowCatalog] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showPause, setShowPause] = useState(false);
  const [showMobileHistory, setShowMobileHistory] = useState(false);

  // Full-Detail Card Hover Inspector State
  const [hoveredCardInfo, setHoveredCardInfo] = useState<{
    card: CardDefinition;
    contextNote?: string;
  } | null>(null);

  // Tabletop interaction state
  const [selectedPos, setSelectedPos] = useState<Pos | null>(null);
  const [selectedCardIndex, setSelectedCardIndex] = useState<number | null>(null);
  const [targetingStep, setTargetingStep] = useState<
    'none' | 'choose_graveyard' | 'first_target' | 'second_target'
  >('none');
  const [firstCardTarget, setFirstCardTarget] = useState<Pos | null>(null);
  const [chosenGraveyardType, setChosenGraveyardType] = useState<PieceType | null>(null);

  // Transient Visual Feedback State
  const [opponentMood, setOpponentMood] = useState<OpponentMood>('idle');
  const [activeVfx, setActiveVfx] = useState<ActiveVfxBurst | null>(null);
  const [shakeBoard, setShakeBoard] = useState(false);
  const [ownerBurnCard, setOwnerBurnCard] = useState<CardDefinition | null>(null);
  const [opponentBurnFlash, setOpponentBurnFlash] = useState(false);
  const [cardRevealBanner, setCardRevealBanner] = useState<{
    card: CardDefinition;
    actorName: string;
  } | null>(null);
  const [delayedBanner, setDelayedBanner] = useState<{
    kind: 'vigil' | 'omen';
    text: string;
  } | null>(null);
  const [eraBannerVisible, setEraBannerVisible] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // P2P State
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
  const p2pLobbyRef = useRef<P2PLobbySnapshot | null>(null);
  const launchTimerRef = useRef<number | null>(null);
  const hostP2PConfigRef = useRef<HostRoomConfig | null>(null);
  const guestDeckIdsRef = useRef<string[]>([...ALL_52_CARD_IDS]);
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

  // Keep gameStateRef synchronized for side-effect-safe P2P action dispatch
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  // Determine active board perspective:
  // - Bot / P2P: fixed to localColor
  // - Local 2P: rotates to current turn so each player views from bottom
  const perspectiveColor: PlayerColor = useMemo(() => {
    if (!gameState) return 'white';
    if (gameState.mode === 'local') return gameState.turn;
    return localColor;
  }, [gameState, localColor]);

  const opponentColor: PlayerColor = oppositeColor(perspectiveColor);

  const isMyTurn = useMemo(() => {
    if (!gameState || screen !== 'playing') return false;
    if (gameState.mode === 'local') return true;
    return gameState.turn === localColor;
  }, [gameState, screen, localColor]);

  const clearTargeting = useCallback(() => {
    setSelectedCardIndex(null);
    setTargetingStep('none');
    setFirstCardTarget(null);
    setChosenGraveyardType(null);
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
      setLocalColor('white');
      setGameState(initial);
      setScreen('playing');
      setShowPause(false);
      setSelectedPos(null);
      clearTargeting();
      soundEngine.startMusic('ambient');
      soundEngine.playSfx('card_draw');
    },
    [prefs.locale, clearTargeting],
  );

  // ?autostart=1 verification hook (launches immediately into active Bot match)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && screen === 'title') {
      startMatch({
        mode: 'bot',
        difficulty: 'occultist',
        deckPlayMode: 'random_all',
        whiteName: prefs.playerName || GAME_BALANCE.defaultPlayerBadgeName,
        blackName: '',
        whiteDeckIds: [...ALL_52_CARD_IDS],
        blackDeckIds: [...ALL_52_CARD_IDS],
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
      gameStateRef.current = initial;
      setLocalColor(myColor);
      setGameState(initial);
      setScreen('playing');
      setShowPause(false);
      setSelectedPos(null);
      clearTargeting();
      soundEngine.startMusic('ambient');
      soundEngine.playSfx('card_draw');
    },
    [clearTargeting],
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
    [bootP2PMatch, checkBothReadyAndLaunch, clearLobbyLaunchTimer, updateLobby],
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
      guestDeckIdsRef.current = [...ALL_52_CARD_IDS];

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

    // 2. Game over transition
    if (
      (gameState.status === 'checkmate' ||
        gameState.status === 'blood_victory' ||
        gameState.status === 'stalemate') &&
      screen === 'playing'
    ) {
      setScreen('gameover');
    }

    // 3. Process newly added history events
    const newEvents = gameState.history.filter((ev) => ev.seq > lastProcessedSeqRef.current);
    if (newEvents.length === 0) return;
    lastProcessedSeqRef.current = gameState.seq;

    for (const ev of newEvents) {
      if (ev.sfxId) {
        soundEngine.playSfx(ev.sfxId);
      }

      // Announce latest summary cleanly to screen readers (redacting hidden enemy burn!)
      const msg =
        ev.type === 'burn' && ev.hiddenCardForOpponent && ev.actor !== perspectiveColor
          ? formatTemplate(t.hud.enemyBurnedCard, {
              name: gameState.players[ev.actor].displayName,
            })
          : prefs.locale === 'pt-BR'
            ? ev.summaryPt
            : ev.summaryEn;
      setLiveAnnouncement(msg);

      // Targeted VFX Burst & Impact Shake
      if (ev.vfxId && ev.targetPos) {
        setActiveVfx({ id: ev.id, vfxId: ev.vfxId, pos: ev.targetPos });
        window.setTimeout(() => setActiveVfx(null), 700);
      }
      if (
        ev.type === 'capture' ||
        ev.type === 'royal_bleed' ||
        ev.vfxId === 'belfry_collapse' ||
        ev.vfxId === 'sovereign_crown' ||
        ev.vfxId === 'iron_maiden'
      ) {
        setShakeBoard(true);
        window.setTimeout(() => setShakeBoard(false), 360);
      }

      // Opponent 2D Portrait Reactions
      if (ev.actor === opponentColor && ev.type === 'card') {
        setOpponentMood('casting');
        window.setTimeout(() => setOpponentMood('idle'), 900);
      } else if (
        (ev.actor === perspectiveColor && (ev.bloodDamage ?? 0) > 0) ||
        (ev.type === 'omen_trigger' && ev.actor === perspectiveColor)
      ) {
        setOpponentMood('hurt');
        window.setTimeout(() => setOpponentMood('idle'), 750);
      } else if (ev.type === 'check' && gameState.turn === opponentColor) {
        setOpponentMood('check');
      }

      // Card Reveal Banner (for cast cards + awakened Vigils/Omens!)
      if ((ev.type === 'card' || ev.type === 'vigil_trigger' || ev.type === 'omen_trigger') && ev.cardId) {
        const card = getCardById(ev.cardId);
        if (card) {
          setCardRevealBanner({
            card,
            actorName: gameState.players[ev.actor].displayName,
          });
          window.setTimeout(() => setCardRevealBanner(null), 2600);
        }
      }

      // Explicit Vigil / Omen Awakening Toast so delayed effects are always unmistakable
      if (ev.type === 'vigil_trigger' || ev.type === 'omen_trigger') {
        setDelayedBanner({
          kind: ev.type === 'vigil_trigger' ? 'vigil' : 'omen',
          text: prefs.locale === 'pt-BR' ? ev.summaryPt : ev.summaryEn,
        });
        window.setTimeout(() => setDelayedBanner(null), 3400);
      }

      // Asymmetric Overdraw Candle Burn Handling
      if (ev.type === 'burn' && ev.cardId) {
        if (ev.actor === perspectiveColor) {
          const burned = getCardById(ev.cardId);
          if (burned) {
            setOwnerBurnCard(burned);
            window.setTimeout(() => setOwnerBurnCard(null), 2100);
          }
        } else {
          setOpponentBurnFlash(true);
          window.setTimeout(() => setOpponentBurnFlash(false), 2100);
        }
      }

      // Era 2 Shift Banner (Round 6: O Decreto do Sangue)
      if (ev.type === 'era_shift') {
        setEraBannerVisible(true);
        window.setTimeout(() => setEraBannerVisible(false), 3800);
      }
    }
  }, [gameState, screen, perspectiveColor, opponentColor, prefs.locale, t.hud.enemyBurnedCard]);

  // Tactical Bot Turn Scheduler (~650ms per atomic step: Instant -> Move -> Ritual/Vigil/Omen -> Pass)
  useEffect(() => {
    if (!gameState || screen !== 'playing' || showPause) return;
    if (gameState.mode !== 'bot' || gameState.turn !== 'black') return;
    if (
      gameState.status === 'checkmate' ||
      gameState.status === 'blood_victory' ||
      gameState.status === 'stalemate'
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const botAct = chooseBotAction(gameState, gameState.botDifficulty);
      if (botAct) {
        setGameState((prev) => (prev ? dispatchGameAction(prev, botAct) : prev));
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [gameState, screen, showPause]);

  // Compute legal moves for selected piece (shows ALL classic + gold-star enchanted destinations!)
  const legalMoves = useMemo(() => {
    if (!gameState || !selectedPos || !isMyTurn || gameState.turnPhase !== 'pre_move') return [];
    const p = gameState.board[selectedPos.row][selectedPos.col];
    if (!p || p.color !== gameState.turn) return [];
    return getLegalMovesForPiece(gameState, selectedPos);
  }, [gameState, selectedPos, isMyTurn]);

  // Active card currently being targeted
  const targetingCard: CardDefinition | null = useMemo(() => {
    if (!gameState || selectedCardIndex === null) return null;
    const cardId = gameState.players[perspectiveColor].hand[selectedCardIndex];
    return cardId ? (getCardById(cardId) ?? null) : null;
  }, [gameState, selectedCardIndex, perspectiveColor]);

  // Valid board target squares for the currently selected card
  const validCardTargets: Pos[] = useMemo(() => {
    if (!gameState || !targetingCard) return [];
    if (targetingStep === 'choose_graveyard' || targetingStep === 'none') return [];
    return getValidCardTargets(
      gameState,
      perspectiveColor,
      targetingCard,
      targetingStep === 'second_target' ? (firstCardTarget ?? undefined) : undefined,
    );
  }, [gameState, targetingCard, targetingStep, perspectiveColor, firstCardTarget]);

  const eligibleGraveyardTypes = useMemo(() => {
    if (!gameState || !targetingCard) return [];
    return getEligibleGraveyardTypes(gameState, perspectiveColor, targetingCard.targetSpec.pieceTypes);
  }, [gameState, targetingCard, perspectiveColor]);

  // Execute card & auto-select enchanted piece so player immediately sees all unlocked moves!
  const executeCardPlay = useCallback(
    (
      card: CardDefinition,
      cardIndex: number,
      targetPos?: Pos,
      secondTargetPos?: Pos,
      revivePieceType?: PieceType,
    ) => {
      commitLocalAction({
        type: 'PLAY_CARD',
        payload: { cardIndex, targetPos, secondTargetPos, revivePieceType },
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
      if (!canPlayCard(gameState, perspectiveColor, idx)) return;
      const cardId = gameState.players[perspectiveColor].hand[idx];
      const card = getCardById(cardId);
      if (!card) return;

      setSelectedPos(null);

      if (card.targetSpec.scope === 'none') {
        executeCardPlay(card, idx);
        return;
      }

      setSelectedCardIndex(idx);
      setFirstCardTarget(null);
      setChosenGraveyardType(null);

      if (card.targetSpec.scope === 'graveyard_and_square') {
        const eligible = getEligibleGraveyardTypes(
          gameState,
          perspectiveColor,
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
    [gameState, isMyTurn, selectedCardIndex, perspectiveColor, clearTargeting, executeCardPlay],
  );

  // Clicking a square on the chessboard
  const handleSquareClick = useCallback(
    (pos: Pos) => {
      if (!gameState || !isMyTurn) return;
      if (gameState.pendingPromotion) return;

      // 1) Card Targeting Mode
      if (targetingCard && selectedCardIndex !== null && targetingStep !== 'none') {
        const isValid = validCardTargets.some((sq) => posEquals(sq, pos));
        if (!isValid) return;

        const scope = targetingCard.targetSpec.scope;
        if (scope === 'two_ally_pieces' || scope === 'ranged_pair') {
          if (targetingStep === 'first_target') {
            setFirstCardTarget(pos);
            setTargetingStep('second_target');
            return;
          }
          executeCardPlay(targetingCard, selectedCardIndex, firstCardTarget ?? undefined, pos);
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
      validCardTargets,
      firstCardTarget,
      chosenGraveyardType,
      selectedPos,
      legalMoves,
      executeCardPlay,
      commitLocalAction,
    ],
  );

  // Global keyboard shortcuts (Title Enter/Space, 1-8 Cards, C Hand, V Camera, E Pass, M Mute, Esc)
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
        if (showCatalog) setShowCatalog(false);
        else if (showTutorial) setShowTutorial(false);
        else if (showSettings) setShowSettings(false);
        else if (showMobileHistory) setShowMobileHistory(false);
        else if (targetingCard) clearTargeting();
        else if (selectedPos) setSelectedPos(null);
        else if (screen === 'playing') setShowPause((p) => !p);
        return;
      }

      if (
        screen === 'title' &&
        !showCatalog &&
        !showTutorial &&
        !showSettings &&
        (e.key === 'Enter' || e.key === ' ')
      ) {
        // Only hijack Enter/Space if focus isn't already on a button
        if (target?.tagName !== 'BUTTON') {
          e.preventDefault();
          startMatch({
            mode: 'bot',
            difficulty: 'occultist',
            deckPlayMode: 'random_all',
            whiteName: prefs.playerName.trim() || GAME_BALANCE.defaultPlayerBadgeName,
            blackName: '',
            whiteDeckIds: [...ALL_52_CARD_IDS],
            blackDeckIds: [...ALL_52_CARD_IDS],
          });
        }
        return;
      }

      if (screen !== 'playing' || showPause || showCatalog || showTutorial || showSettings) return;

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
    showTutorial,
    showSettings,
    showPause,
    targetingCard,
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
    p2pManager.disconnect();
    setP2pStatus('idle');
    soundEngine.stopMusic();
    setShowPause(false);
    setGameState(null);
    setScreen('title');
  };

  const handlePlayAgain = () => {
    if (gameState?.mode === 'p2p') {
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
        whiteDeckIds: prevPayload?.whiteDeckIds ? [...prevPayload.whiteDeckIds] : [...ALL_52_CARD_IDS],
        blackDeckIds: prevPayload?.blackDeckIds ? [...prevPayload.blackDeckIds] : [...ALL_52_CARD_IDS],
      };
      p2pManager.send({ type: 'rematch_request', payload });
      bootP2PMatch(payload, localColor);
      return;
    }

    if (lastStartConfigRef.current) {
      startMatch(lastStartConfigRef.current);
    } else {
      handleExitToMenu();
    }
  };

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
          onHostP2PRoom={handleHostP2PRoom}
          onJoinP2PRoom={handleJoinP2PRoom}
          onCancelP2P={handleCancelP2P}
          onOpenCatalog={() => setShowCatalog(true)}
          onOpenTutorial={() => setShowTutorial(true)}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {/* ONLINE P2P WAITING ROOM (Host creates & waits with code; Guest joins; both Ready up -> Match!) */}
      {screen === 'lobby' && p2pLobby && (
        <WaitingRoom
          locale={prefs.locale}
          role={p2pRole}
          p2pStatus={p2pStatus}
          p2pError={p2pError}
          lobby={p2pLobby}
          customDecks={customDecks}
          startingDuel={lobbyStartingDuel}
          onToggleReady={handleToggleLobbyReady}
          onGuestSelectDeck={handleGuestSelectDeck}
          onRetryJoin={p2pRole === 'guest' ? handleRetryJoinP2P : undefined}
          onLeaveRoom={handleCancelP2P}
        />
      )}

      {/* ACTIVE GAMEPLAY TABLETOP — Strict Zero-Scroll Single-Viewport */}
      {(screen === 'playing' || screen === 'gameover') && gameState && (
        <div className="relative h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col justify-between z-10">
          <SceneBackdrop
            activeScene={gameState.activeScene}
            locale={prefs.locale}
            isBloodDecree={gameState.era === 'blood_decree'}
          />

          {/* Compact Single-Row Top HUD Strip (Zero Website Nav) */}
          <header className="relative z-30 flex items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 bg-[#08080A]/88 border-b border-[#D4AF37]/25">
            {/* Round & Two-Era Indicator */}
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
              {(gameState.status === 'check' ||
                isKingInCheck(gameState, perspectiveColor) ||
                isKingInCheck(gameState, opponentColor)) && (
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

            {/* Right Tabletop Controls: Mute, Mobile History, Catalog, Settings, Pause */}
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
                onClick={() => setShowCatalog(true)}
                className="hidden sm:inline-flex items-center px-2.5 py-1 min-h-[34px] bg-[#14131B] hover:bg-[#1E1C28] border border-[#D4AF37]/35 text-[11px] font-display uppercase tracking-wider text-[#DED8CC] rounded-[3px] cursor-pointer"
              >
                52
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

          {/* Main 3-Layer Single-Viewport Tabletop: Opponent -> 90° Equal-Square Board + History -> Compact HUD + Centered Hand */}
          <main className="relative z-20 flex-1 flex flex-col items-center justify-between py-1 gap-1">
            <OpponentStage
              opponent={gameState.players[opponentColor]}
              locale={prefs.locale}
              isOpponentTurn={gameState.turn === opponentColor}
              mood={opponentMood}
              burnFlash={opponentBurnFlash}
              isBot={gameState.mode === 'bot'}
            />

            <div className="relative w-full max-w-[1380px] mx-auto px-2 sm:px-4 flex items-center justify-center flex-1 min-h-0">
              {/* Non-blocking King-in-Check Warning Strip (reminds player movement stays free!) */}
              {!gameState.winner &&
                (isKingInCheck(gameState, perspectiveColor) ||
                  isKingInCheck(gameState, opponentColor)) && (
                  <div
                    role="status"
                    data-testid="king-check-warning"
                    className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-30 px-3 py-1 bg-[#2C0B10]/95 border border-[#FF5A5A]/85 rounded-[3px] shadow-[0_6px_20px_rgba(0,0,0,0.85)] text-[11px] font-medium text-[#FFE4E6] whitespace-nowrap max-w-[92vw] truncate"
                  >
                    <span className="font-display font-bold text-[#FF8A8A] mr-1.5">
                      {t.hud.checkBanner}
                    </span>
                    <span>
                      {isKingInCheck(gameState, perspectiveColor)
                        ? t.hud.checkFreeMoveHint
                        : t.hud.enemyCheckHint}
                    </span>
                  </div>
                )}

              {/* Center Board Stage */}
              <div className="relative flex flex-col items-center justify-center">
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
                  onSquareClick={handleSquareClick}
                />

                {/* Subtle Floating Legend Strip when a piece is selected (never pushes layout taller!) */}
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

              {/* Left Side Graveyard / Cemitério Panel (Desktop >= 1024px) */}
              <div className="hidden lg:block fixed left-4 top-[148px] z-30">
                <GraveyardRail
                  state={gameState}
                  perspectiveColor={perspectiveColor}
                  opponentColor={opponentColor}
                  locale={prefs.locale}
                  eligibleGraveyardTypes={eligibleGraveyardTypes}
                  isPickingGraveyard={targetingStep === 'choose_graveyard'}
                  onPickGraveyardType={(pt) => {
                    setChosenGraveyardType(pt);
                    setTargetingStep('first_target');
                  }}
                />
              </div>

              {/* Right Corner Played-Card History Panel (Max 3 cards, positioned near Opponent HUD) */}
              <div className="hidden lg:block fixed right-4 top-[148px] z-30">
                <CardHistoryRail
                  state={gameState}
                  perspectiveColor={perspectiveColor}
                  locale={prefs.locale}
                  onHoverCard={(card, note) =>
                    setHoveredCardInfo(card ? { card, contextNote: note } : null)
                  }
                />
              </div>
            </div>

            <PlayerHand
              player={gameState.players[perspectiveColor]}
              locale={prefs.locale}
              isMyTurn={isMyTurn}
              turnPhase={gameState.turnPhase}
              canPlayAtIndex={(idx) => canPlayCard(gameState, perspectiveColor, idx)}
              selectedCardIndex={selectedCardIndex}
              onSelectCard={handleSelectCard}
              onHoverCard={(card) =>
                setHoveredCardInfo(card ? { card } : null)
              }
              onCancelTargeting={clearTargeting}
              onPassTurn={() => {
                commitLocalAction({ type: 'PASS_TURN' });
                clearTargeting();
                setSelectedPos(null);
              }}
              targetingCard={targetingCard}
              targetingStep={targetingStep}
              eligibleGraveyardTypes={eligibleGraveyardTypes}
              onPickGraveyardType={(pt) => {
                setChosenGraveyardType(pt);
                setTargetingStep('first_target');
              }}
              ownerBurnCard={ownerBurnCard}
            />
          </main>

          {/* Full-Detail Floating Hover Card Inspector */}
          <CardHoverInspector
            card={hoveredCardInfo?.card ?? null}
            locale={prefs.locale}
            contextNote={hoveredCardInfo?.contextNote}
          />

          {/* Mobile / Tablet Slide-Over Played-Card History Drawer */}
          {showMobileHistory && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.hud.history}
              className="lg:hidden fixed inset-0 z-50 flex justify-end bg-[#050507]/80"
              onClick={() => setShowMobileHistory(false)}
            >
              <div
                className="w-[290px] max-w-[85vw] h-full p-2 bg-[#0B0A0F] border-l border-[#D4AF37]/45 flex flex-col gap-2"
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
                    perspectiveColor={perspectiveColor}
                    locale={prefs.locale}
                    compactDrawer
                    onHoverCard={(card, note) =>
                      setHoveredCardInfo(card ? { card, contextNote: note } : null)
                    }
                  />
                  <GraveyardRail
                    state={gameState}
                    perspectiveColor={perspectiveColor}
                    opponentColor={opponentColor}
                    locale={prefs.locale}
                    compactDrawer
                    eligibleGraveyardTypes={eligibleGraveyardTypes}
                    isPickingGraveyard={targetingStep === 'choose_graveyard'}
                    onPickGraveyardType={(pt) => {
                      setChosenGraveyardType(pt);
                      setTargetingStep('first_target');
                      setShowMobileHistory(false);
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Transient Card Reveal Overlay (when a card is cast) */}
          {cardRevealBanner && (
            <div className="pointer-events-none fixed top-16 left-4 z-40 hidden sm:flex flex-col items-start gap-1">
              <div className="px-2.5 py-1 bg-[#141218]/95 border border-[#D4AF37]/65 text-[11px] font-display uppercase tracking-widest text-[#F6DE8D]">
                {cardRevealBanner.actorName}
              </div>
              <div className="w-[168px]">
                <TarotCardView card={cardRevealBanner.card} locale={prefs.locale} />
              </div>
            </div>
          )}

          {/* Vigil / Omen Awakening Toast */}
          {delayedBanner && (
            <div
              role="status"
              data-testid="delayed-effect-banner"
              className="pointer-events-none fixed inset-x-4 top-14 z-50 flex justify-center"
            >
              <div
                className={`max-w-[520px] px-4 py-2 rounded-[4px] border shadow-[0_12px_36px_rgba(0,0,0,0.9)] text-xs sm:text-sm font-medium text-center ${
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

          {/* Dramatic Round 6 Era Shift Banner: O DECRETO DO SANGUE */}
          {eraBannerVisible && (
            <div
              role="alert"
              className="pointer-events-none fixed inset-x-4 top-1/3 z-50 flex justify-center"
            >
              <div className="max-w-[560px] px-6 py-4 bg-[#180A0D]/95 border-2 border-[#C23B3B] rounded-[4px] shadow-[0_0_60px_rgba(194,59,59,0.6)] text-center space-y-1.5">
                <div className="font-display text-xl sm:text-2xl font-bold tracking-[0.2em] text-[#F6DE8D] uppercase">
                  ✦ {t.hud.eraBlood} ✦
                </div>
                <p className="text-xs sm:text-sm text-[#F4EFE6]">{t.hud.eraShiftNotice}</p>
              </div>
            </div>
          )}

          {/* Pawn Promotion Picker Modal */}
          {gameState.pendingPromotion && gameState.pendingPromotion.color === perspectiveColor && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.hud.promoteTitle}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050507]/85"
            >
              <div className="bg-[#0E0E14] border border-[#D4AF37]/65 rounded-[4px] p-5 max-w-sm w-full text-center space-y-4">
                <h2 className="font-display text-base font-bold uppercase tracking-widest text-[#E8C96B]">
                  {t.hud.promoteTitle}
                </h2>
                <div className="grid grid-cols-4 gap-2">
                  {(['queen', 'rook', 'bishop', 'knight'] as PieceType[]).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => commitLocalAction({ type: 'PROMOTE_PAWN', pieceType: pt })}
                      className="flex flex-col items-center gap-1 p-2.5 bg-[#16151E] hover:bg-[#252232] border border-[#D4AF37]/50 rounded-[3px] cursor-pointer"
                    >
                      <span className="w-11 h-11">
                        <WoodcutChessPiece type={pt} color={perspectiveColor} />
                      </span>
                      <span className="text-[11px] font-medium text-[#F4EFE6]">
                        {t.pieces[pt]}
                      </span>
                    </button>
                  ))}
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
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050507]/85"
            >
              <div className="w-full max-w-[360px] bg-[#0E0E14] border border-[#D4AF37]/60 rounded-[4px] p-6 space-y-3 text-center">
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
                    <P2PLogPanel
                      locale={prefs.locale}
                      role={p2pRole}
                      roomCode={p2pRoomCode}
                      p2pStatus={p2pStatus}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Game Over Modal */}
          {screen === 'gameover' && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={t.gameover.victory}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050507]/88"
            >
              <div className="w-full max-w-[440px] bg-[#0E0E14] border-2 border-[#D4AF37] rounded-[4px] p-6 text-center space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.95)]">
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

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={handlePlayAgain}
                    className="flex-1 py-3 min-h-[46px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-xs font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
                  >
                    {t.gameover.playAgain}
                  </button>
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
        </div>
      )}

      {/* SHARED MODALS (accessible from Menu & In-Game) */}
      {showCatalog && (
        <CatalogModal
          locale={prefs.locale}
          customDecks={customDecks}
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

      {showTutorial && (
        <TutorialModal locale={prefs.locale} onClose={() => setShowTutorial(false)} />
      )}

      {showSettings && (
        <SettingsModal
          prefs={prefs}
          onChangePrefs={setPrefs}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;
