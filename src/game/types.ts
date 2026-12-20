/**
 * Core plug-and-play type contracts for DARK QUEEN.
 * Shared across Balance Config, 54-Card Catalog, Effects Registry, Pure Engine, AI, P2P, Audio, and UI.
 */

export type Locale = 'pt-BR' | 'en';

export type PlayerColor = 'white' | 'black';

export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

export type PromotionChoice = Exclude<PieceType, 'pawn' | 'king'> | 'sacrifice_cards';

export type DiscardChoiceOption = 'heal_hp' | 'gain_mana' | 'extra_move';
export type AshPactReward = DiscardChoiceOption;

export type GameMode = 'bot' | 'local' | 'p2p' | 'sandbox';

export type BotDifficulty = 'apprentice' | 'occultist' | 'grandmaster';

export type DeckPlayMode = 'random_all' | 'decks';

export type CardFamily =
  | 'movement'
  | 'resurrection'
  | 'defense'
  | 'attack'
  | 'control';

/**
 * 4 distinct card categories:
 * - instant (Súbito): Played BEFORE moving a piece (while free to move); resolves immediately.
 * - ritual (Ritual): Played AFTER moving a piece; HIDDEN from opponent (they only know a Ritual was cast!).
 * - vigil (Vigília): Played AFTER moving a piece; buffs/shields/actions on YOUR allied pieces.
 * - omen (Presságio): Played AFTER moving a piece; field/curse effect where the ENEMY IS WARNED of what was done.
 */
export type CardTiming = 'instant' | 'ritual' | 'vigil' | 'omen';

export type TurnPhase = 'pre_move' | 'post_move';

/**
 * Two-Era victory system:
 * - crown_era (Rounds 1..3): Checkmate wins immediately; players accumulate 1/2/3 dimmed cards for strategy.
 * - blood_decree (Round 4+): Cards unlock with 6 Mana; Checkmate dies; King in Check drains -2 HP / +1 Mana
 *   per round; capturing exposed King deals -15 HP & removes King without ending match; win only at 0 HP.
 */
export type MatchEra = 'crown_era' | 'blood_decree';
export type Era = MatchEra;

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
  | 'castle_march'
  | 'check_bell'
  | 'blood_decree_bell'
  | 'turn_notify'
  | 'timer_tick'
  | 'blood_sacrifice'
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
  | 'world'
  | 'ash_pact'
  | 'clairvoyant_eye';

export interface Pos {
  row: number; // 0 = rank 8 (black back rank), 7 = rank 1 (white back rank)
  col: number; // 0 = file a, 7 = file h
}

export interface Piece {
  id: string;
  type: PieceType;
  color: PlayerColor;
  hasMoved: boolean;
  /** Iron Maiden (Dama de Ferro): cannot move or act for N turns */
  shackledTurns: number;
  /** Aegis (Égide): blocks N captures and repels attacker */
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
  | 'ally_and_king_adjacent' // Select 1 allied piece + 1 chosen empty square adjacent to King
  | 'enemy_piece' // Select 1 enemy non-king piece
  | 'empty_square' // Select an empty square on the board
  | 'two_empty_squares' // Select 2 empty squares on the board (2-piece summons/vigils)
  | 'enemy_half_square' // Any square on enemy half
  | 'ally_area_square' // Any square on ally half
  | 'graveyard_and_square' // Pick a graveyard piece type + empty spawn square
  | 'graveyard_and_two_squares' // Pick a graveyard piece type + up to 2 empty spawn squares
  | 'ranged_pair' // Pick allied shooter + enemy target within range
  | 'hand_card_and_choice'; // Pick another card in hand to discard + 1 of 3 rewards

export interface TargetSpec {
  scope: TargetScope;
  pieceTypes?: PieceType[];
  excludeKing?: boolean;
  /** Optional relative home-side rank restriction (omitted = entire board open!) */
  spawnRanks?: number[];
  maxRange?: number;
  enemyTargetTypes?: PieceType[];
}

/**
 * Reusable Effect Primitives composing all 54 cards.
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
    }
  | {
      kind: 'discard_and_choose';
      healHp: number;
      gainMana: number;
      extraMove: boolean;
    }
  | {
      kind: 'reveal_opponent_card';
      count: number;
    };

export interface LocalizedText {
  'pt-BR': string;
  en: string;
}

export interface CardDefinition {
  id: string;
  number: number; // 1..54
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
  cardIds: string[]; // 40 cards (or 54 for full grimoire)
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
  secondRow?: number;
  secondCol?: number;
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
  /** Current Hearthstone-style mana reserve delivered on turns (R4=2, R6=3, R8=4...) */
  manaReserve: number;
  pendingNextTurnMana: number;
  hand: string[]; // card IDs, max 8
  /** Indices in THIS player's hand currently revealed to the opponent until played/discarded */
  revealedHandIndices: number[];
  deck: string[];
  discard: string[];
  graveyard: PieceType[];
  instantPlayedThisTurn: boolean;
  postMoveCardPlayedThisTurn: boolean;
  bloodSacrificeUsedThisTurn: boolean;
  extraMovesRemaining: number;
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
  turnIndex?: number;
  turnOwner?: PlayerColor;
  actor: PlayerColor;
  type:
    | 'move'
    | 'capture'
    | 'king_captured'
    | 'promotion_sacrifice'
    | 'blood_sacrifice'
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
    | 'timeout'
    | 'game_over';
  cardId?: string;
  pieceType?: PieceType;
  isCastle?: 'kingside' | 'queenside';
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
  /** Hide Ritual card identity, artwork, VFX, and target from opponent (they only know a Ritual was cast) */
  hiddenRitualForOpponent?: boolean;
}

export interface GameState {
  seq: number;
  seed: number;
  mode: GameMode;
  botDifficulty: BotDifficulty;
  deckPlayMode: DeckPlayMode;
  turn: PlayerColor;
  turnPhase: TurnPhase;
  turnIndex: number; // Monotonic per-turn counter so all actions in a turn stay in 1 log block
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
    isHiddenRitual?: boolean;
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
  discardCardIndex?: number;
  discardChoice?: DiscardChoiceOption;
}

export type BloodSacrificeAction =
  | { type: 'BLOOD_SACRIFICE'; kind: 'draw_card' }
  | {
      type: 'BLOOD_SACRIFICE';
      kind: 'revive_piece';
      pieceType: Exclude<PieceType, 'king'>;
      targetPos: Pos;
    };

export type SandboxMutation =
  | { kind: 'set_era'; era: MatchEra; roundNumber?: number }
  | { kind: 'set_hp'; color: PlayerColor; hp: number }
  | { kind: 'set_mana'; color: PlayerColor; mana: number; maxMana?: number }
  | { kind: 'add_card'; color: PlayerColor; cardId: string }
  | { kind: 'clear_hand'; color: PlayerColor }
  | { kind: 'place_piece'; pos: Pos; pieceType: PieceType; color: PlayerColor }
  | { kind: 'remove_piece'; pos: Pos }
  | { kind: 'teleport_piece'; from: Pos; to: Pos }
  | { kind: 'add_graveyard'; color: PlayerColor; pieceType: PieceType }
  | { kind: 'apply_piece_effect'; pos: Pos; effect: 'aegis' | 'iron_maiden' | 'thorns' | 'clear' }
  | { kind: 'force_turn'; color: PlayerColor; phase?: TurnPhase }
  | { kind: 'skip_turn' }
  | { kind: 'reset_board' };

export type GameAction =
  | { type: 'MOVE_PIECE'; from: Pos; to: Pos; promotion?: PromotionChoice }
  | { type: 'PROMOTE_PAWN'; pieceType: PromotionChoice }
  | { type: 'PLAY_CARD'; payload: CardPlayPayload }
  | BloodSacrificeAction
  | { type: 'PASS_TURN'; reason?: 'manual' | 'timeout' }
  | { type: 'SANDBOX_MUTATE'; mutation: SandboxMutation };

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
