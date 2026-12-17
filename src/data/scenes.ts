import type { LocalizedText, MusicMood, OpponentCharacterDef, SceneId } from '../game/types';

export interface SceneDefinition {
  id: SceneId;
  name: LocalizedText;
  tagline: LocalizedText;
  musicMood: MusicMood;
  /** Ambient canvas gradient & accent tint for the 3-layer stage */
  bgGradient: string;
  accentColor: string;
  glowColor: string;
  particleType: 'candle_sparks' | 'ashes' | 'rubble' | 'lunar_motes' | 'gold_rays' | 'crimson_petals' | 'astrolabe_rings';
}

export const SCENE_REGISTRY: Record<SceneId, SceneDefinition> = {
  candle_hall: {
    id: 'candle_hall',
    name: { 'pt-BR': 'Salão das Velas', en: 'Hall of Candles' },
    tagline: {
      'pt-BR': 'Cera derretida, silêncio e o tabuleiro de obsidiana.',
      en: 'Melting wax, quiet shadows, and the obsidian altar.',
    },
    musicMood: 'ambient',
    bgGradient: 'radial-gradient(ellipse at 50% 20%, #1d1714 0%, #0d0b0e 58%, #070709 100%)',
    accentColor: '#D4AF37',
    glowColor: 'rgba(212, 175, 55, 0.16)',
    particleType: 'candle_sparks',
  },
  ossuary_limbo: {
    id: 'ossuary_limbo',
    name: { 'pt-BR': 'Limbo do Ossuário', en: 'Ossuary Limbo' },
    tagline: {
      'pt-BR': 'Os caídos erguem-se entre cinzas e velas douradas.',
      en: 'The fallen rise amid ascending ash and golden candles.',
    },
    musicMood: 'gothic_rock',
    bgGradient: 'radial-gradient(ellipse at 50% 18%, #262329 0%, #111015 55%, #070709 100%)',
    accentColor: '#E5DEC9',
    glowColor: 'rgba(244, 239, 230, 0.2)',
    particleType: 'ashes',
  },
  belfry_ruins: {
    id: 'belfry_ruins',
    name: { 'pt-BR': 'Ruínas do Campanário', en: 'Belfry Ruins' },
    tagline: {
      'pt-BR': 'O sino rachou; pedra gravada e poeira tombam sobre o altar.',
      en: 'The great bell fractures; carved stone tumbles across the altar.',
    },
    musicMood: 'gothic_rock',
    bgGradient: 'radial-gradient(ellipse at 50% 15%, #24191b 0%, #120e12 56%, #070709 100%)',
    accentColor: '#D4AF37',
    glowColor: 'rgba(194, 59, 59, 0.24)',
    particleType: 'rubble',
  },
  lunar_shrine: {
    id: 'lunar_shrine',
    name: { 'pt-BR': 'Santuário do Eclipse Lunar', en: 'Lunar Eclipse Shrine' },
    tagline: {
      'pt-BR': 'Sob a lua de marfim, correntes emergem da escuridão.',
      en: 'Beneath the ivory moon, iron chains emerge from the dark.',
    },
    musicMood: 'gothic_rock',
    bgGradient: 'radial-gradient(ellipse at 50% 12%, #20212b 0%, #0e0e14 55%, #060609 100%)',
    accentColor: '#F4EFE6',
    glowColor: 'rgba(244, 239, 230, 0.22)',
    particleType: 'lunar_motes',
  },
  golden_altar: {
    id: 'golden_altar',
    name: { 'pt-BR': 'Altar da Coroa Dourada', en: 'Altar of the Golden Crown' },
    tagline: {
      'pt-BR': 'O vitral de ouro acende-se; a Coroa marcha para a guerra.',
      en: 'Gilded stained glass awakens; the Crown marches to war.',
    },
    musicMood: 'gothic_rock',
    bgGradient: 'radial-gradient(ellipse at 50% 18%, #2e2412 0%, #14100b 55%, #080706 100%)',
    accentColor: '#E8C96B',
    glowColor: 'rgba(232, 201, 107, 0.26)',
    particleType: 'gold_rays',
  },
  blood_cathedral: {
    id: 'blood_cathedral',
    name: { 'pt-BR': 'Catedral de Sangue', en: 'Cathedral of Blood' },
    tagline: {
      'pt-BR': 'Vitrais rubros fendidos reclamam o tributo de cada peça.',
      en: 'Fractured crimson stained glass claims the tribute of every piece.',
    },
    musicMood: 'gothic_rock',
    bgGradient: 'radial-gradient(ellipse at 50% 18%, #2d1115 0%, #14090c 55%, #070507 100%)',
    accentColor: '#E05252',
    glowColor: 'rgba(194, 59, 59, 0.28)',
    particleType: 'crimson_petals',
  },
  astrolabe_chamber: {
    id: 'astrolabe_chamber',
    name: { 'pt-BR': 'Câmara do Astrolábio', en: 'Astrolabe Chamber' },
    tagline: {
      'pt-BR': 'Engrenagens de latão e ampulhetas congelam o destino no limiar.',
      en: 'Brass gears and hourglasses suspend fate at the threshold.',
    },
    musicMood: 'gothic_rock',
    bgGradient: 'radial-gradient(ellipse at 50% 20%, #231e16 0%, #0f0e14 58%, #060609 100%)',
    accentColor: '#D4AF37',
    glowColor: 'rgba(212, 175, 55, 0.22)',
    particleType: 'astrolabe_rings',
  },
};

export const TITLE_KEY_ART_URL = './src/assets/images/dark_queen_throne_4k_1797547057602.jpg';

export const OPPONENT_CHARACTERS: OpponentCharacterDef[] = [
  {
    id: 'oracle',
    imageUrl: './src/assets/images/opponent_oracle_1797541101980.jpg',
    defaultBotName: { 'pt-BR': 'MALAKOR', en: 'MALAKOR' },
    title: { 'pt-BR': 'Oráculo do Ossuário', en: 'Ossuary Oracle' },
  },
  {
    id: 'widow',
    imageUrl: './src/assets/images/opponent_widow_1797541102892.jpg',
    defaultBotName: { 'pt-BR': 'VESPERA', en: 'VESPERA' },
    title: { 'pt-BR': 'Duquesa do Véu', en: 'Duchess of the Veil' },
  },
  {
    id: 'inquisitor',
    imageUrl: './src/assets/images/opponent_inquisitor_1797541102459.jpg',
    defaultBotName: { 'pt-BR': 'CORVUS', en: 'CORVUS' },
    title: { 'pt-BR': 'Carcereiro das Correntes', en: 'Chain Jailer' },
  },
  {
    id: 'scribe',
    imageUrl: './src/assets/images/opponent_scribe_1797541103195.jpg',
    defaultBotName: { 'pt-BR': 'SOLARIS', en: 'SOLARIS' },
    title: { 'pt-BR': 'Escriba do Astrolábio', en: 'Astrolabe Scribe' },
  },
];

export function getCharacterById(id: string): OpponentCharacterDef {
  return OPPONENT_CHARACTERS.find((c) => c.id === id) ?? OPPONENT_CHARACTERS[0];
}
