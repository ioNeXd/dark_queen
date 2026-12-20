import { getPieceKillReward } from '../config/balance';
import type {
  CardTiming,
  GameState,
  Locale,
  LocalizedText,
  PieceType,
  PlayerColor,
  Pos,
} from '../game/types';

export interface CardCategoryDef {
  timing: CardTiming;
  label: LocalizedText;
  phaseLabel: LocalizedText;
  visibilityLabel: LocalizedText;
  description: LocalizedText;
  accentHex: string;
  textClass: string;
  badgeClass: string;
  borderClass: string;
}

export const CARD_CATEGORY_DEFINITIONS: Record<CardTiming, CardCategoryDef> = {
  instant: {
    timing: 'instant',
    label: { 'pt-BR': 'Súbito', en: 'Sudden' },
    phaseLabel: {
      'pt-BR': 'Jogável enquanto estiver liberado para mover peça (Pré-Movimento)',
      en: 'Playable while free to move a piece (Pre-Move)',
    },
    visibilityLabel: {
      'pt-BR': 'Efeito imediato e visível',
      en: 'Immediate & visible effect',
    },
    description: {
      'pt-BR':
        'Cartas do tipo Súbito são jogadas no momento em que você está liberado para mover uma peça. Alteram movimentos, compram cartas, revelam a mão inimiga ou preparam golpes antes do lance.',
      en: 'Sudden cards are played while you are free to move a piece. They enchant movement, draw cards, reveal enemy hands, or empower captures before you move.',
    },
    accentHex: '#e3b95c',
    textClass: 'text-[#f0c76e]',
    badgeClass: 'bg-[#e3b95c]/15 text-[#f0c76e] border-[#e3b95c]/50',
    borderClass: 'border-[#e3b95c]/55',
  },
  ritual: {
    timing: 'ritual',
    label: { 'pt-BR': 'Ritual', en: 'Ritual' },
    phaseLabel: {
      'pt-BR': 'Jogável somente DEPOIS de mover sua peça (Pós-Movimento)',
      en: 'Playable ONLY after moving your piece (Post-Move)',
    },
    visibilityLabel: {
      'pt-BR': 'SIGILO TOTAL — o adversário só sabe que um Ritual foi feito',
      en: 'TOTAL SECRECY — opponent only knows a Ritual was cast',
    },
    description: {
      'pt-BR':
        'Cartas de Ritual são jogadas após mover sua peça e costumam armar armadilhas no campo ou conjurações ocultas. O adversário é avisado de que você realizou um Ritual, mas NÃO vê qual carta foi usada nem onde ela foi armada até que seja ativada.',
      en: 'Ritual cards are played after moving and often plant traps or occult effects. The opponent is notified that you cast a Ritual, but NEVER sees which Ritual or where until it triggers.',
    },
    accentHex: '#c84b52',
    textClass: 'text-[#e56b73]',
    badgeClass: 'bg-[#9b1b24]/25 text-[#f0878e] border-[#c84b52]/55',
    borderClass: 'border-[#c84b52]/55',
  },
  vigil: {
    timing: 'vigil',
    label: { 'pt-BR': 'Vigília', en: 'Vigil' },
    phaseLabel: {
      'pt-BR': 'Jogável somente DEPOIS de mover sua peça (Pós-Movimento)',
      en: 'Playable ONLY after moving your piece (Post-Move)',
    },
    visibilityLabel: {
      'pt-BR': 'Bônus aliados despertados no início do seu próximo turno',
      en: 'Allied blessings awakened at the start of your next turn',
    },
    description: {
      'pt-BR':
        'Cartas de Vigília também são jogadas após mover sua peça e entregam bênçãos às suas peças aliadas: Égide, efeito Vela (avançar para frente), lâminas consagradas ou ressurreições.',
      en: 'Vigil cards are played after moving and grant blessings to your allied pieces: Aegis shields, Candle marches, consecrated blades, or resurrections.',
    },
    accentHex: '#4f91d8',
    textClass: 'text-[#7db4f0]',
    badgeClass: 'bg-[#2c5c94]/25 text-[#7db4f0] border-[#4f91d8]/55',
    borderClass: 'border-[#4f91d8]/55',
  },
  omen: {
    timing: 'omen',
    label: { 'pt-BR': 'Presságio', en: 'Omen' },
    phaseLabel: {
      'pt-BR': 'Jogável somente DEPOIS de mover sua peça (Pós-Movimento)',
      en: 'Playable ONLY after moving your piece (Post-Move)',
    },
    visibilityLabel: {
      'pt-BR': 'ABERTO — o inimigo é avisado exatamente do que você preparou',
      en: 'OPEN WARNING — enemy is openly warned of what you prepared',
    },
    description: {
      'pt-BR':
        'Cartas de Presságio funcionam como grandes rituais de área após o movimento, porém o adversário é avisado abertamente de qual Presságio foi lançado e qual zona será atingida no próximo turno.',
      en: 'Omen cards work like Rituals after moving, except the opponent is openly warned of which Omen was cast and which area will strike next turn.',
    },
    accentHex: '#d9843b',
    textClass: 'text-[#f0a25e]',
    badgeClass: 'bg-[#944d19]/25 text-[#f0a25e] border-[#d9843b]/55',
    borderClass: 'border-[#d9843b]/55',
  },
};

export type OfficialEffectId =
  | 'iron_maiden'
  | 'aegis'
  | 'candle'
  | 'thorns'
  | 'counter_shackle'
  | 'consecrated'
  | 'queen_mode'
  | 'castle'
  | 'check_drain';

export interface EffectRegistryEntry {
  id: OfficialEffectId;
  core: boolean;
  name: LocalizedText;
  shortTag: LocalizedText;
  description: LocalizedText;
  accentHex: string;
  textClass: string;
  badgeClass: string;
  keywords: string[];
}

export const EFFECTS_REGISTRY: Record<OfficialEffectId, EffectRegistryEntry> = {
  iron_maiden: {
    id: 'iron_maiden',
    core: true,
    name: { 'pt-BR': 'Dama de Ferro', en: 'Iron Maiden' },
    shortTag: { 'pt-BR': 'Dama de Ferro', en: 'Iron Maiden' },
    description: {
      'pt-BR':
        'Paralisa a peça dentro da Dama de Ferro: você não pode mover, capturar nem usar esta peça enquanto o efeito durar.',
      en: 'Locks the piece inside the Iron Maiden: you cannot move, capture, or use this piece while active.',
    },
    accentHex: '#b894d8',
    textClass: 'text-[#cfa9f0]',
    badgeClass: 'bg-[#6b468c]/25 text-[#cfa9f0] border-[#b894d8]/55',
    keywords: ['Dama de Ferro', 'Grilhões', 'Iron Maiden', 'shackled', 'shackle'],
  },
  aegis: {
    id: 'aegis',
    core: true,
    name: { 'pt-BR': 'Égide', en: 'Aegis' },
    shortTag: { 'pt-BR': 'Égide', en: 'Aegis' },
    description: {
      'pt-BR':
        'Protege a peça com escudo sagrado: ela não pode ser atacada ou capturada enquanto tiver carga ativa (repele o atacante e consome 1 carga).',
      en: 'Protects the piece with a sacred ward: it cannot be captured while active (repels the attacker and consumes 1 charge).',
    },
    accentHex: '#59c7c1',
    textClass: 'text-[#73e2dc]',
    badgeClass: 'bg-[#1e6a6a]/25 text-[#73e2dc] border-[#59c7c1]/55',
    keywords: ['Égide', 'Aegis'],
  },
  candle: {
    id: 'candle',
    core: true,
    name: { 'pt-BR': 'Vela', en: 'Candle' },
    shortTag: { 'pt-BR': 'Vela', en: 'Candle' },
    description: {
      'pt-BR':
        'Faz a peça que estiver segurando a Vela andar 1 casa para frente no despertar da Vigília. Se houver algo bloqueando o avanço, ela ganha Égide automaticamente.',
      en: 'Makes the piece holding the Candle march 1 square forward when the Vigil awakens. If anything blocks its path, it automatically gains Aegis.',
    },
    accentHex: '#eab554',
    textClass: 'text-[#f6cb75]',
    badgeClass: 'bg-[#8a5e18]/25 text-[#f6cb75] border-[#eab554]/55',
    keywords: ['Vela', 'velas', 'Candle', 'candles'],
  },
  thorns: {
    id: 'thorns',
    core: true,
    name: { 'pt-BR': 'Espinhos de Ferro', en: 'Iron Thorns' },
    shortTag: { 'pt-BR': 'Espinhos', en: 'Thorns' },
    description: {
      'pt-BR':
        'Se esta peça for capturada, reflete no atacante exatamente o mesmo dano de Sangue sofrido por ela (ex.: Peão -2 PV, Cavalo/Bispo -4 PV, Torre -6 PV, Dama -8 PV), convertido em Mana.',
      en: 'If this piece is captured, reflects back to the attacker the exact Blood damage suffered by it (e.g., Pawn -2 HP, Knight/Bishop -4 HP, Rook -6 HP, Queen -8 HP), converted to Mana.',
    },
    accentHex: '#d95757',
    textClass: 'text-[#f07c7c]',
    badgeClass: 'bg-[#8c2323]/25 text-[#f07c7c] border-[#d95757]/55',
    keywords: ['Espinhos de Ferro', 'Espinhos', 'Iron Thorns', 'Thorns'],
  },
  counter_shackle: {
    id: 'counter_shackle',
    core: false,
    name: { 'pt-BR': 'Voto do Espelho', en: 'Mirror Vow' },
    shortTag: { 'pt-BR': 'Contra-Maldição', en: 'Counter-Curse' },
    description: {
      'pt-BR': 'Se esta peça for capturada, o atacante fica trancado na Dama de Ferro.',
      en: 'If this piece is captured, the attacker is locked inside the Iron Maiden.',
    },
    accentHex: '#9d7fe0',
    textClass: 'text-[#c0a8f5]',
    badgeClass: 'bg-[#4f3482]/25 text-[#c0a8f5] border-[#9d7fe0]/55',
    keywords: ['Contra-Maldição', 'Voto do Espelho', 'Mirror Vow'],
  },
  consecrated: {
    id: 'consecrated',
    core: false,
    name: { 'pt-BR': 'Lâmina Consagrada', en: 'Consecrated Blade' },
    shortTag: { 'pt-BR': 'Consagrada', en: 'Consecrated' },
    description: {
      'pt-BR': 'Ao capturar neste turno, inflige +3 PV extras e converte 100% do Sangue em Mana.',
      en: 'When capturing this turn, deals +3 bonus HP and converts 100% of Blood into Mana.',
    },
    accentHex: '#f0b84c',
    textClass: 'text-[#fad17a]',
    badgeClass: 'bg-[#8c6115]/25 text-[#fad17a] border-[#f0b84c]/55',
    keywords: ['Lâmina Consagrada', 'Consecrated Blade'],
  },
  queen_mode: {
    id: 'queen_mode',
    core: false,
    name: { 'pt-BR': 'Coroa de Guerra', en: 'War Crown' },
    shortTag: { 'pt-BR': 'Rei Guerreiro', en: 'War King' },
    description: {
      'pt-BR': 'O Rei move-se e captura com todo o alcance de uma Dama.',
      en: 'The King moves and captures with the full range of a Queen.',
    },
    accentHex: '#f2c14e',
    textClass: 'text-[#ffe082]',
    badgeClass: 'bg-[#8f6610]/30 text-[#ffe082] border-[#f2c14e]/60',
    keywords: ['Soberano', 'Coroa de Sangue', 'War King'],
  },
  castle: {
    id: 'castle',
    core: false,
    name: { 'pt-BR': 'Roque', en: 'Castling' },
    shortTag: { 'pt-BR': 'Roque (O-O / O-O-O)', en: 'Castling' },
    description: {
      'pt-BR':
        'Manobra oficial do xadrez (disponível na Era da Coroa e no Decreto de Sangue): troca o Rei com uma Torre que ainda não se moveu, com caminho livre e seguro.',
      en: 'Official chess maneuver (available in both Era of the Crown and Blood Decree): castles King with an unmoved Rook along a clear, safe path.',
    },
    accentHex: '#d4b46c',
    textClass: 'text-[#ebd296]',
    badgeClass: 'bg-[#735c29]/25 text-[#ebd296] border-[#d4b46c]/55',
    keywords: ['Roque', 'Castling'],
  },
  check_drain: {
    id: 'check_drain',
    core: false,
    name: { 'pt-BR': 'Xeque Sangrento', en: 'Blood Check' },
    shortTag: { 'pt-BR': 'Xeque (-2 PV / +1 Mana)', en: 'Check (-2 HP / +1 Mana)' },
    description: {
      'pt-BR':
        'No Decreto de Sangue, manter o Rei inimigo em Xeque suga -2 PV da vítima e dá +1 Mana ao atacante a cada rodada. O Rei não trava seus outros movimentos, mas se não for salvo pode ser capturado (-15 PV)!',
      en: 'In the Blood Decree, keeping the enemy King in Check drains -2 HP and grants +1 Mana to the attacker every round. Your moves stay unlocked, but an unsaved King can be captured (-15 HP)!',
    },
    accentHex: '#d43a44',
    textClass: 'text-[#f2747c]',
    badgeClass: 'bg-[#8c1820]/30 text-[#f2747c] border-[#d43a44]/60',
    keywords: ['Xeque', 'Check'],
  },
};

export const CORE_EFFECT_LIST: EffectRegistryEntry[] = [
  EFFECTS_REGISTRY.iron_maiden,
  EFFECTS_REGISTRY.aegis,
  EFFECTS_REGISTRY.candle,
  EFFECTS_REGISTRY.thorns,
];

export const AUX_EFFECT_LIST: EffectRegistryEntry[] = [
  EFFECTS_REGISTRY.counter_shackle,
  EFFECTS_REGISTRY.consecrated,
  EFFECTS_REGISTRY.queen_mode,
  EFFECTS_REGISTRY.castle,
  EFFECTS_REGISTRY.check_drain,
];

export interface PieceActiveEffectView {
  id: OfficialEffectId;
  name: string;
  description: string;
  turnsLabel?: string;
  textClass: string;
  badgeClass: string;
}

export interface PieceInspectionData {
  pieceType: PieceType;
  color: PlayerColor;
  pieceName: string;
  colorLabel: string;
  roleSummary: string;
  bloodReward: number;
  manaReward: number;
  isKingCapturable: boolean;
  isInCheck: boolean;
  hasMoved: boolean;
  activeEffects: PieceActiveEffectView[];
}

const PIECE_NAMES: Record<PieceType, LocalizedText> = {
  pawn: { 'pt-BR': 'Peão', en: 'Pawn' },
  knight: { 'pt-BR': 'Cavalo', en: 'Knight' },
  bishop: { 'pt-BR': 'Bispo', en: 'Bishop' },
  rook: { 'pt-BR': 'Torre', en: 'Rook' },
  queen: { 'pt-BR': 'Dama', en: 'Queen' },
  king: { 'pt-BR': 'Rei', en: 'King' },
};

const PIECE_ROLES: Record<PieceType, LocalizedText> = {
  pawn: {
    'pt-BR': 'Avança 1 casa (2 no início), captura na diagonal. Ao promover, vira peça ou +4 cartas aleatórias.',
    en: 'Advances 1 square (2 initially), captures diagonally. On promotion, becomes a piece or +4 random cards.',
  },
  knight: {
    'pt-BR': 'Salta em formato de "L", passando por cima de outras peças.',
    en: 'Jumps in an L-shape, leaping over other pieces.',
  },
  bishop: {
    'pt-BR': 'Desliza livremente pelas diagonais abertas do tabuleiro.',
    en: 'Slides freely along open diagonals.',
  },
  rook: {
    'pt-BR': 'Domina fileiras e colunas retas. Pode fazer Roque com o Rei.',
    en: 'Controls straight ranks and files. Can Castle with the King.',
  },
  queen: {
    'pt-BR': 'Peça mais poderosa em combate: combina Torre e Bispo. Vale 8 PV de Sangue!',
    en: 'Mightiest combat piece: combines Rook and Bishop. Worth 8 Blood HP!',
  },
  king: {
    'pt-BR': 'Pode fazer Roque. Na Era da Coroa é sagrado; no Decreto de Sangue pode ser capturado por -15 PV!',
    en: 'Can Castle. Sacred in Era of the Crown; in Blood Decree can be captured for -15 HP!',
  },
};

/**
 * Reusable pure inspector for ANY piece on the board (used by 0.5s hover tooltip in Match & Sandbox).
 * Strictly respects Ritual secrecy: NEVER leaks hidden enemy floor traps or secret Ritual cards!
 */
export function inspectPieceAt(
  state: GameState,
  pos: Pos,
  perspectiveColor: PlayerColor,
  locale: Locale,
): PieceInspectionData | null {
  const piece = state.board[pos.row]?.[pos.col];
  if (!piece) return null;

  const reward = getPieceKillReward(piece.type);
  const activeEffects: PieceActiveEffectView[] = [];
  const tTurn = locale === 'pt-BR' ? 'turno(s)' : 'turn(s)';
  const tCharge = locale === 'pt-BR' ? 'carga(s)' : 'charge(s)';

  if (piece.shackledTurns > 0) {
    const def = EFFECTS_REGISTRY.iron_maiden;
    activeEffects.push({
      id: 'iron_maiden',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel: `${piece.shackledTurns} ${tTurn}`,
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  if (piece.shieldCharges > 0) {
    const def = EFFECTS_REGISTRY.aegis;
    activeEffects.push({
      id: 'aegis',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel: `${piece.shieldCharges} ${tCharge}`,
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  // Check if a Candle (Vela) vigil is pending on this piece's side (e.g. Vigília da Coroa on pawns)
  const hasCandleVigil =
    piece.type === 'pawn' &&
    state.pendingDelayed.some(
      (d) =>
        d.kind === 'vigil' &&
        d.effectKey === 'pawn_march' &&
        d.owner === piece.color &&
        (piece.color === perspectiveColor || state.mode === 'sandbox'),
    );
  if (hasCandleVigil) {
    const def = EFFECTS_REGISTRY.candle;
    activeEffects.push({
      id: 'candle',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel: locale === 'pt-BR' ? 'próx. turno' : 'next turn',
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  if (piece.queenModeTurns > 0) {
    const def = EFFECTS_REGISTRY.queen_mode;
    activeEffects.push({
      id: 'queen_mode',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel: `${piece.queenModeTurns} ${tTurn}`,
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  if (piece.consecratedTurns > 0) {
    const def = EFFECTS_REGISTRY.consecrated;
    activeEffects.push({
      id: 'consecrated',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel: `${piece.consecratedTurns} ${tTurn}`,
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  // Thorns & Counter-Shackle are visible on own pieces (and in Sandbox);
  // on enemy pieces, show only when visibly cast (instant cards are public; never leak hidden rituals!)
  if (piece.thornTurns > 0) {
    const def = EFFECTS_REGISTRY.thorns;
    activeEffects.push({
      id: 'thorns',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel:
        locale === 'pt-BR'
          ? `Reflete -${reward.bloodDamage} PV`
          : `Reflects -${reward.bloodDamage} HP`,
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  if (piece.counterShackleTurns > 0) {
    const def = EFFECTS_REGISTRY.counter_shackle;
    activeEffects.push({
      id: 'counter_shackle',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel: `${piece.counterShackleTurns} ${tTurn}`,
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  // Check if this piece is a King currently in check
  const isInCheck =
    piece.type === 'king' &&
    state.status === 'check' &&
    state.turn === piece.color;
  if (isInCheck && state.era === 'blood_decree') {
    const def = EFFECTS_REGISTRY.check_drain;
    activeEffects.push({
      id: 'check_drain',
      name: def.name[locale],
      description: def.description[locale],
      turnsLabel: '-2 PV / +1 Mana',
      textClass: def.textClass,
      badgeClass: def.badgeClass,
    });
  }

  return {
    pieceType: piece.type,
    color: piece.color,
    pieceName: PIECE_NAMES[piece.type][locale],
    colorLabel:
      piece.color === 'white'
        ? locale === 'pt-BR'
          ? 'Brancas'
          : 'White'
        : locale === 'pt-BR'
          ? 'Pretas'
          : 'Black',
    roleSummary: PIECE_ROLES[piece.type][locale],
    bloodReward: reward.bloodDamage,
    manaReward: reward.manaGain,
    isKingCapturable: piece.type === 'king' && state.era === 'blood_decree',
    isInCheck,
    hasMoved: piece.hasMoved,
    activeEffects,
  };
}

/**
 * Extracts official effect IDs mentioned inside a card description so the hover inspector
 * can automatically show color-coded Glossary mini-explanations!
 */
export function extractMentionedEffectIds(text: string): OfficialEffectId[] {
  const lower = text.toLowerCase();
  const found: OfficialEffectId[] = [];
  const order: OfficialEffectId[] = [
    'iron_maiden',
    'aegis',
    'candle',
    'thorns',
    'counter_shackle',
    'consecrated',
  ];
  for (const id of order) {
    const entry = EFFECTS_REGISTRY[id];
    if (entry.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      found.push(id);
    }
  }
  return found;
}
