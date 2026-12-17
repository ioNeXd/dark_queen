/**
 * Core plug-and-play type contracts for DARK QUEEN.
 * Shared across Balance Config, 52-Card Catalog, Pure Engine, AI, P2P, Audio, and UI.
 */

export type Locale = 'pt-BR' | 'en';

export type PlayerColor = 'white' | 'black';

export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

export type GameMode = 'bot' | 'local' | 'p2p';

export type BotDifficulty = 'apprentice' | 'occultist' | 'grandmaster';

export type DeckPlayMode = 'random_all' | 'decks';

export type CardFamily =
  | 'movement'
  | 'resurrection'
  | 'defense'
  | 'attack'
  | 'control';

/**
 * 4 distinct card timings:
 * - instant: Played BEFORE moving a piece; resolves immediately.
 * - ritual: Played AFTER moving a piece; resolves immediately.
 * - vigil: Played AFTER moving a piece; marks YOUR allies/field & awakens at the start of your NEXT turn.
 * - omen: Played AFTER moving a piece; curses ENEMY field & detonates at the start of your NEXT turn.
 */
export type CardTiming = 'instant' | 'ritual' | 'vigil' | 'omen';

export type TurnPhase = 'pre_move' | 'post_move';

/**
 * Two-Era victory system:
 * - crown_era (Rounds 1..checkmateEraRounds): Checkmate wins immediately (0 HP also wins).
 * - blood_decree (Round > checkmateEraRounds): Checkmate no longer ends the match;
 *   only draining enemy Blood HP to 0 wins (checkmate positions inflict Royal Bleed).
 */
export type MatchEra = 'crown_era' | 'blood_decree';

export type SceneId =
  | 'candle_hall'
  | 'ossuary_limbo'
  | 'belfry_ruins'
  | 'lunar_shrine'
  | 'golden_altar'
  | 'blood_cathedral'
  | 'astrolabe_chamber';

export type MusicMood = 'ambient' | 'tension' | 'gothic_rock';

export type SfxId =
  | 'piece_move'
  | 'piece_capture'
  | 'check_bell'
  | 'blood_decree_bell'
  | 'card_draw'
  | 'card_burn'
  | 'spectral_whoosh'
  | 'iron_gallop'
  | 'star_chime'
  | 'wheel_harp'
  | 'sovereign_march'
  | 'ossuary_rise'
  | 'aegis_chime'
  | 'mirror_curse'
  | 'blood_chalice'
  | 'sword_cleave'
  | 'reaper_slash'
  | 'crossbow_bolt'
  | 'belfry_crash'
  | 'iron_maiden'
  | 'ritual_sigil'
  | 'hourglass_siphon'
  | 'eclipse_chord';

export type VfxId =
  | 'spectral_step'
  | 'gold_charge'
  | 'star_leap'
  | 'arcane_swap'
  | 'sovereign_crown'
  | 'crypt_rise'
  | 'ink_summon'
  | 'aegis_dome'
  | 'mirror_shatter'
  | 'blood_chalice'
  | 'crimson_cleave'
  | 'reaper_scythe'
  | 'crossbow_bolt'
  | 'belfry_collapse'
  | 'iron_maiden'
  | 'midnight_shroud'
  | 'ritual_seal'
  | 'blood_harvest'
  | 'golden_eclipse'
  | 'astrolabe_stasis'
  | 'candle_vigil'
  | 'candle_burn';

export type CardArtworkMotif =
  | 'magician'
  | 'chariot'
  | 'star'
  | 'wheel'
  | 'crown_blood'
  | 'horse_pale'
  | 'penitent'
  | 'squire'
  | 'ossuary_wind'
  | 'queen_waltz'
  | 'vigil_crown'
  | 'empress'
  | 'fool'
  | 'judgement'
  | 'bone_legion'
  | 'pale_queen'
  | 'ash_harvest'
  | 'fallen_breath'
  | 'ink_golem'
  | 'crypt_steed'
  | 'reliquary_sentinels'
  | 'hermit'
  | 'emperor'
  | 'priestess'
  | 'lovers'
  | 'chalice'
  | 'thorns'
  | 'bell_absolution'
  | 'hierophant'
  | 'cathedral_aegis'
  | 'sun'
  | 'strength'
  | 'death'
  | 'devil'
  | 'justice'
  | 'tower'
  | 'vampire'
  | 'crossbow'
  | 'blood_tribute'
  | 'vigil_blade'
  | 'crimson_tithe'
  | 'blood_cathedral'
  | 'hanged_man'
  | 'moon'
  | 'temperance'
  | 'sigil_shackles'
  | 'sigil_thorns'
  | 'vigil_hourglass'
  | 'reliquary_cage'
  | 'siphon'
  | 'folio'
  | 'world';

export interface Pos {
  row: number; // 0 = rank 8 (black back rank), 7 = rank 1 (white back rank)
  col: number; // 0 = file a, 7 = file h
}

export interface Piece {
  id: string;
  type: PieceType;
  color: PlayerColor;
  hasMoved: boolean;
  /** Iron Maiden / Shackles: cannot move for N turns */
  shackledTurns: number;
  /** Aegis: blocks N captures and repels attacker */
  shieldCharges: number;
  shieldTurns: number;
  /** Counter-shackle: if captured, attacker is locked in Iron Maiden */
  counterShackleTurns: number;
  counterShackleDuration: number;
  /** Thorns: if captured, reflects blood damage back to capturer */
  thornTurns: number;
  thornDamage: number;
  /** Sovereign King-as-Queen mode remaining turns */
  queenModeTurns: number;
  /** Consecrated Blade vigil buff active on this turn */
  consecratedTurns: number;
}

export type MovePattern =
  | 'orthogonal'
  | 'diagonal'
  | 'knight'
  | 'king_step'
  | 'backward_pawn'
  | 'forward_2'
  | 'queen';

export type TargetScope =
  | 'none' // Auto-resolves on self/board without target click
  | 'ally_piece' // Select 1 allied piece (optionally filtered by pieceTypes)
  | 'two_ally_pieces' // Select 2 allied non-king pieces (Swap)
  | 'enemy_piece' // Select 1 enemy non-king piece
  | 'empty_square' // Select an empty square (optionally row-restricted)
  | 'enemy_half_square' // Any square on enemy half (rows 0..3 for white, 4..7 for black)
  | 'ally_area_square' // Any square on ally half
  | 'graveyard_and_square' // Pick a graveyard piece type + empty spawn square
  | 'ranged_pair'; // Pick allied shooter + enemy target within range

export interface TargetSpec {
  scope: TargetScope;
  pieceTypes?: PieceType[];
  excludeKing?: boolean;
  /** Relative to player's home side: 1 = back rank, 2 = pawn rank, 3 = 3rd rank */
  spawnRanks?: number[];
  maxRange?: number;
  enemyTargetTypes?: PieceType[];
}

/**
 * All 18 documented reusable Effect Primitives.
 * Every one of the 52 cards composes 1 or more of these pure primitives.
 */
export type CardEffectPrimitive =
  | { kind: 'phase_through'; count: number }
  | {
      kind: 'grant_pattern';
      pattern: MovePattern;
      maxRange: number;
      canCapture: boolean;
      durationTurns?: number;
    }
  | { kind: 'swap_allies' }
  | { kind: 'teleport_near_king' }
  | { kind: 'push_enemy'; steps: number }
  | {
      kind: 'revive_piece';
      allowedTypes: PieceType[];
      count?: number;
      withShield?: boolean;
      shackledTurns?: number;
      healHp?: number;
    }
  | {
      kind: 'summon_piece';
      pieceType: PieceType;
      count?: number;
      withShield?: boolean;
      shackledTurns?: number;
    }
  | {
      kind: 'apply_shield';
      charges: number;
      durationRounds: number;
      includeAdjacentPawns?: boolean;
      autoSelectBestAndPawn?: boolean;
    }
  | { kind: 'apply_counter_shackle'; shieldDuration: number; shackleDuration: number }
  | { kind: 'apply_thorns'; durationRounds: number; damage: number }
  | { kind: 'cleanse_shackles' }
  | { kind: 'heal_hp'; amount: number; perGraveyardNonPawn?: boolean; maxAmount?: number }
  | { kind: 'direct_blood_damage'; damage: number; bloodToManaRatio?: number; drainMana?: number }
  | { kind: 'cleave_adjacent'; targetTypes: PieceType[]; maxTargets: number }
  | { kind: 'ranged_snipe'; targetTypes: PieceType[]; maxRange: number }
  | {
      kind: 'capture_modifiers';
      overrideBloodRatio?: number;
      bonusBloodDamage?: number;
      bonusMana?: number;
      healOnCapture?: number;
    }
  | {
      kind: 'economy_shift';
      gainMana?: number;
      nextTurnMana?: number;
      drawCards?: number;
      drainEnemyMana?: number;
      manaPerTwoGraveyard?: boolean;
      maxManaGain?: number;
      sacrificeTargetPawn?: boolean;
    }
  | { kind: 'shackle_target'; turns: number; targetHighestValueEnemy?: boolean }
  | { kind: 'seal_square'; durationRounds: number; includeRightNeighbor?: boolean }
  | { kind: 'plant_ritual_trap'; trapType: 'shackle' | 'thorns'; durationRounds: number }
  | {
      kind: 'schedule_vigil';
      vigilType:
        | 'pawn_march'
        | 'consecrated_blade'
        | 'center_offering'
        | 'candle_sanctuary'
        | 'royal_resurrection'
        | 'pale_queen_return'
        | 'reliquary_sentinels';
      allowedReviveTypes?: PieceType[];
      healHp?: number;
      bonusMana?: number;
      drawCards?: number;
    }
  | {
      kind: 'schedule_omen';
      omenType: 'belfry_collapse' | 'midnight_shroud' | 'crimson_harvest';
      radius: number;
    };

export interface LocalizedText {
  'pt-BR': string;
  en: string;
}

export interface CardDefinition {
  id: string;
  number: number; // 1..52
  romanNumeral?: string;
  name: LocalizedText;
  subtitle?: LocalizedText;
  description: LocalizedText;
  family: CardFamily;
  timing: CardTiming;
  cost: number;
  targetSpec: TargetSpec;
  effects: CardEffectPrimitive[];
  vfxId: VfxId;
  sfxId: SfxId;
  artwork: CardArtworkMotif;
  /** Supreme ★ cards transform the global 7-scene backdrop and launch Gothic Rock music */
  isSupreme?: boolean;
  sceneId?: SceneId;
}

export interface ClassDeckPreset {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  emblem: CardArtworkMotif;
  cardIds: string[]; // 40 cards (or 52 for full grimoire)
}

export interface CustomDeck {
  id: string;
  name: string;
  cardIds: string[];
}

export interface SealedSquare {
  row: number;
  col: number;
  owner: PlayerColor;
  turnsRemaining: number;
  motif: 'ossuary' | 'rubble';
}

export interface RitualTrap {
  id: string;
  row: number;
  col: number;
  owner: PlayerColor;
  trapType: 'shackle' | 'thorns';
  turnsRemaining: number;
}

export interface PendingDelayedEffect {
  id: string;
  kind: 'vigil' | 'omen';
  cardId: string;
  owner: PlayerColor;
  row?: number;
  col?: number;
  targetPieceId?: string;
  revivePieceType?: PieceType;
  effectKey: string;
  radius?: number;
  healHp?: number;
  bonusMana?: number;
  drawCards?: number;
}

export interface ActiveTurnBuff {
  cardId: string;
  pieceId?: string;
  phaseThroughCount: number;
  extraPatterns: Array<{
    pattern: MovePattern;
    maxRange: number;
    canCapture: boolean;
  }>;
  cleaveTypes?: PieceType[];
  cleaveMax?: number;
  overrideBloodRatio?: number;
  bonusBloodDamage?: number;
  bonusManaOnCapture?: number;
  healOnCapture?: number;
}

export interface PlayerState {
  color: PlayerColor;
  displayName: string;
  characterId: string;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  pendingNextTurnMana: number;
  hand: string[]; // card IDs, max 8
  deck: string[];
  discard: string[];
  graveyard: PieceType[];
  instantPlayedThisTurn: boolean;
  postMoveCardPlayedThisTurn: boolean;
  cardsPlayedCount: number;
  capturesCount: number;
}

export type LegalMoveKind =
  | 'classic_move'
  | 'classic_capture'
  | 'enchanted_move'
  | 'enchanted_capture';

export interface LegalMove {
  from: Pos;
  to: Pos;
  kind: LegalMoveKind;
  isCastle?: 'kingside' | 'queenside';
  isEnPassant?: boolean;
  isPromotion?: boolean;
  phasedOver?: Pos;
  enchantedByCardId?: string;
}

export interface BurnEvent {
  id: string;
  owner: PlayerColor;
  cardId: string;
  timestamp: number;
}

export interface ActiveSceneState {
  sceneId: SceneId;
  triggeredByCardId?: string;
  triggeredBy?: PlayerColor;
  turnsRemaining: number;
}

export interface GameEventLog {
  id: string;
  seq: number;
  round: number;
  actor: PlayerColor;
  type:
    | 'move'
    | 'capture'
    | 'card'
    | 'burn'
    | 'vigil_trigger'
    | 'omen_trigger'
    | 'trap_trigger'
    | 'aegis_block'
    | 'check'
    | 'royal_bleed'
    | 'era_shift'
    | 'pass'
    | 'game_over';
  cardId?: string;
  vfxId?: VfxId;
  sfxId?: SfxId;
  targetPos?: Pos;
  fromPos?: Pos;
  bloodDamage?: number;
  manaGained?: number;
  sceneChangedTo?: SceneId;
  summaryPt: string;
  summaryEn: string;
  /** Hide specific card identity from opponent on overdraw burns */
  hiddenCardForOpponent?: boolean;
}

export interface GameState {
  seq: number;
  seed: number;
  mode: GameMode;
  botDifficulty: BotDifficulty;
  deckPlayMode: DeckPlayMode;
  turn: PlayerColor;
  turnPhase: TurnPhase;
  roundNumber: number; // Full round counter: increments after Black passes
  era: MatchEra;
  board: (Piece | null)[][];
  enPassantTarget: Pos | null;
  players: Record<PlayerColor, PlayerState>;
  activeBuff: ActiveTurnBuff | null;
  sealedSquares: SealedSquare[];
  ritualTraps: RitualTrap[];
  pendingDelayed: PendingDelayedEffect[];
  activeScene: ActiveSceneState;
  status: 'playing' | 'check' | 'checkmate' | 'blood_victory' | 'stalemate';
  winner: PlayerColor | null;
  winReason: 'checkmate' | 'blood_zero' | 'stalemate' | null;
  pendingPromotion: { from: Pos; to: Pos; color: PlayerColor } | null;
  lastMove: { from: Pos; to: Pos } | null;
  lastBurnEvent: BurnEvent | null;
  lastCardReveal: {
    id: string;
    cardId: string;
    actor: PlayerColor;
    targetPos?: Pos;
    timestamp: number;
  } | null;
  eraShiftBanner: boolean;
  history: GameEventLog[];
}

export interface CardPlayPayload {
  cardIndex: number;
  targetPos?: Pos;
  secondTargetPos?: Pos;
  revivePieceType?: PieceType;
}

export type GameAction =
  | { type: 'MOVE_PIECE'; from: Pos; to: Pos; promotion?: PieceType }
  | { type: 'PROMOTE_PAWN'; pieceType: PieceType }
  | { type: 'PLAY_CARD'; payload: CardPlayPayload }
  | { type: 'PASS_TURN' };

export interface AudioSettings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  cardVolume: number; // 0..1
  boardVolume: number; // 0..1
  muted: boolean;
}

export interface UserPreferences {
  locale: Locale;
  playerName: string;
  cameraMode: '45deg' | '90deg';
  highContrast: boolean;
  reducedMotion: boolean;
  audio: AudioSettings;
}

export interface OpponentCharacterDef {
  id: string;
  imageUrl: string;
  defaultBotName: LocalizedText;
  title: LocalizedText;
}
