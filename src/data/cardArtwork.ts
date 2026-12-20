/**
 * Curated Woodcut Tarot Art Plate Registry for all 52 DARK QUEEN Cards.
 * Maps every card to one of our 11 bespoke Gothic woodcut engravings with precise
 * margin-cropping scales, bespoke focal crops, and subtle chiaroscuro tinting so every
 * card looks like a museum-grade collector's Tarot print with zero paper margins.
 */

import type { CardDefinition } from '../game/types';

export interface CardArtPlate {
  imageUrl: string;
  /** Scale crops out any antique paper edge from the raw engraving */
  scale: number;
  objectPosition: string;
  /** Subtle CSS filter differentiating cards within the same dark-tarot palette */
  filter?: string;
}

const ART_MOVEMENT = './src/assets/images/card_art_movement_1797543039974.webp';
const ART_RESURRECTION = './src/assets/images/card_art_resurrection_1797543041973.webp';
const ART_DEFENSE = './src/assets/images/card_art_defense_1797543043769.webp';
const ART_ATTACK = './src/assets/images/card_art_attack_1797543044193.webp';
const ART_CONTROL = './src/assets/images/card_art_control_1797543045180.webp';
const ART_SUPREME = './src/assets/images/card_art_supreme_1797543044171.webp';
const ART_QUEEN = './src/assets/images/title_dark_queen_1797541100087.webp';
const ART_ORACLE = './src/assets/images/opponent_oracle_1797541101980.webp';
const ART_WIDOW = './src/assets/images/opponent_widow_1797541102892.webp';
const ART_INQUISITOR = './src/assets/images/opponent_inquisitor_1797541102459.webp';
const ART_SCRIBE = './src/assets/images/opponent_scribe_1797541103195.webp';

const MOTIF_PLATES: Partial<Record<CardDefinition['artwork'], CardArtPlate>> = {
  // Movement family
  magician: { imageUrl: ART_SCRIBE, scale: 1.24, objectPosition: '50% 24%', filter: 'contrast(1.08)' },
  chariot: { imageUrl: ART_MOVEMENT, scale: 1.28, objectPosition: '52% 40%' },
  star: { imageUrl: ART_MOVEMENT, scale: 1.32, objectPosition: '48% 18%', filter: 'brightness(1.06) sepia(0.18)' },
  wheel: { imageUrl: ART_CONTROL, scale: 1.24, objectPosition: '50% 24%', filter: 'sepia(0.28) brightness(1.06)' },
  crown_blood: { imageUrl: ART_SUPREME, scale: 1.08, objectPosition: '50% 26%', filter: 'contrast(1.1) saturate(1.15)' },
  horse_pale: { imageUrl: ART_MOVEMENT, scale: 1.34, objectPosition: '62% 48%', filter: 'saturate(0.65) contrast(1.12)' },
  penitent: { imageUrl: ART_WIDOW, scale: 1.24, objectPosition: '50% 25%', filter: 'contrast(1.06)' },
  squire: { imageUrl: ART_MOVEMENT, scale: 1.3, objectPosition: '40% 56%', filter: 'sepia(0.15)' },
  ossuary_wind: { imageUrl: ART_RESURRECTION, scale: 1.12, objectPosition: '50% 35%', filter: 'saturate(0.7) contrast(1.1)' },
  queen_waltz: { imageUrl: ART_QUEEN, scale: 1.22, objectPosition: '76% 30%', filter: 'contrast(1.1)' },
  vigil_crown: { imageUrl: ART_DEFENSE, scale: 1.34, objectPosition: '64% 66%', filter: 'brightness(1.05)' },

  // Resurrection & Summon family
  empress: { imageUrl: ART_RESURRECTION, scale: 1.08, objectPosition: '50% 42%' },
  fool: { imageUrl: ART_ORACLE, scale: 1.24, objectPosition: '50% 28%', filter: 'contrast(1.1)' },
  judgement: { imageUrl: ART_RESURRECTION, scale: 1.1, objectPosition: '50% 52%', filter: 'brightness(1.08) sepia(0.18)' },
  bone_legion: { imageUrl: ART_RESURRECTION, scale: 1.16, objectPosition: '50% 78%', filter: 'contrast(1.12)' },
  pale_queen: { imageUrl: ART_QUEEN, scale: 1.25, objectPosition: '78% 24%', filter: 'saturate(0.55) contrast(1.15)' },
  ash_harvest: { imageUrl: ART_RESURRECTION, scale: 1.14, objectPosition: '28% 58%', filter: 'sepia(0.22)' },
  fallen_breath: { imageUrl: ART_RESURRECTION, scale: 1.15, objectPosition: '72% 45%' },
  ink_golem: { imageUrl: ART_ORACLE, scale: 1.26, objectPosition: '50% 45%', filter: 'contrast(1.18) brightness(0.95)' },
  crypt_steed: { imageUrl: ART_MOVEMENT, scale: 1.32, objectPosition: '58% 36%', filter: 'saturate(0.4) contrast(1.16)' },
  reliquary_sentinels: { imageUrl: ART_RESURRECTION, scale: 1.1, objectPosition: '50% 26%', filter: 'sepia(0.2)' },

  // Defense & HP family
  hermit: { imageUrl: ART_DEFENSE, scale: 1.28, objectPosition: '50% 30%' },
  emperor: { imageUrl: ART_SUPREME, scale: 1.12, objectPosition: '50% 35%', filter: 'sepia(0.18) contrast(1.06)' },
  priestess: { imageUrl: ART_WIDOW, scale: 1.22, objectPosition: '50% 22%', filter: 'sepia(0.16) brightness(1.04)' },
  lovers: { imageUrl: ART_DEFENSE, scale: 1.3, objectPosition: '46% 62%', filter: 'saturate(1.18)' },
  chalice: { imageUrl: ART_DEFENSE, scale: 1.34, objectPosition: '40% 62%', filter: 'contrast(1.08) saturate(1.18)' },
  thorns: { imageUrl: ART_DEFENSE, scale: 1.34, objectPosition: '54% 76%', filter: 'contrast(1.12)' },
  bell_absolution: { imageUrl: ART_ATTACK, scale: 1.26, objectPosition: '50% 28%', filter: 'sepia(0.24) brightness(1.05)' },
  hierophant: { imageUrl: ART_DEFENSE, scale: 1.28, objectPosition: '50% 44%', filter: 'sepia(0.15)' },
  cathedral_aegis: { imageUrl: ART_DEFENSE, scale: 1.26, objectPosition: '50% 38%', filter: 'brightness(1.08)' },
  sun: { imageUrl: ART_DEFENSE, scale: 1.32, objectPosition: '50% 26%', filter: 'brightness(1.12) saturate(1.2)' },

  // Attack & Blood family
  strength: { imageUrl: ART_ATTACK, scale: 1.36, objectPosition: '50% 62%', filter: 'contrast(1.08)' },
  death: { imageUrl: ART_ATTACK, scale: 1.38, objectPosition: '62% 66%', filter: 'contrast(1.14) saturate(1.12)' },
  devil: { imageUrl: ART_ATTACK, scale: 1.36, objectPosition: '44% 56%', filter: 'saturate(1.25) contrast(1.1)' },
  justice: { imageUrl: ART_ATTACK, scale: 1.36, objectPosition: '52% 52%' },
  tower: { imageUrl: ART_ATTACK, scale: 1.36, objectPosition: '50% 42%', filter: 'contrast(1.1) saturate(1.18)' },
  vampire: { imageUrl: ART_QUEEN, scale: 1.26, objectPosition: '82% 48%', filter: 'saturate(1.28) contrast(1.1)' },
  crossbow: { imageUrl: ART_ATTACK, scale: 1.38, objectPosition: '40% 64%', filter: 'contrast(1.12)' },
  blood_tribute: { imageUrl: ART_DEFENSE, scale: 1.38, objectPosition: '42% 56%', filter: 'hue-rotate(-10deg) saturate(1.35)' },
  vigil_blade: { imageUrl: ART_SUPREME, scale: 1.16, objectPosition: '56% 24%', filter: 'contrast(1.12)' },
  crimson_tithe: { imageUrl: ART_ATTACK, scale: 1.38, objectPosition: '50% 48%', filter: 'saturate(1.3)' },
  blood_cathedral: { imageUrl: ART_SUPREME, scale: 1.08, objectPosition: '56% 32%', filter: 'saturate(1.32) contrast(1.1)' },

  // Control & Iron Maiden family
  hanged_man: { imageUrl: ART_CONTROL, scale: 1.24, objectPosition: '50% 64%' },
  moon: { imageUrl: ART_CONTROL, scale: 1.26, objectPosition: '50% 24%', filter: 'contrast(1.1) brightness(1.06)' },
  temperance: { imageUrl: ART_RESURRECTION, scale: 1.12, objectPosition: '50% 60%', filter: 'sepia(0.12)' },
  sigil_shackles: { imageUrl: ART_CONTROL, scale: 1.28, objectPosition: '50% 72%', filter: 'contrast(1.15)' },
  sigil_thorns: { imageUrl: ART_INQUISITOR, scale: 1.24, objectPosition: '50% 26%', filter: 'contrast(1.12)' },
  vigil_hourglass: { imageUrl: ART_SCRIBE, scale: 1.24, objectPosition: '50% 32%', filter: 'sepia(0.22)' },
  reliquary_cage: { imageUrl: ART_CONTROL, scale: 1.26, objectPosition: '50% 58%', filter: 'contrast(1.12)' },
  siphon: { imageUrl: ART_INQUISITOR, scale: 1.24, objectPosition: '50% 38%', filter: 'saturate(1.15)' },
  folio: { imageUrl: ART_SCRIBE, scale: 1.26, objectPosition: '50% 44%', filter: 'sepia(0.18) brightness(1.05)' },
  world: { imageUrl: ART_CONTROL, scale: 1.26, objectPosition: '50% 30%', filter: 'sepia(0.26) brightness(1.08)' },
  ash_pact: { imageUrl: ART_DEFENSE, scale: 1.32, objectPosition: '46% 52%', filter: 'sepia(0.24) contrast(1.12) saturate(1.15)' },
  clairvoyant_eye: { imageUrl: ART_ORACLE, scale: 1.26, objectPosition: '50% 22%', filter: 'brightness(1.08) contrast(1.14) hue-rotate(-14deg)' },
};

const FAMILY_FALLBACKS: Record<CardDefinition['family'], CardArtPlate> = {
  movement: { imageUrl: ART_MOVEMENT, scale: 1.32, objectPosition: '50% 45%' },
  resurrection: { imageUrl: ART_RESURRECTION, scale: 1.1, objectPosition: '50% 45%' },
  defense: { imageUrl: ART_DEFENSE, scale: 1.32, objectPosition: '50% 45%' },
  attack: { imageUrl: ART_ATTACK, scale: 1.36, objectPosition: '50% 48%' },
  control: { imageUrl: ART_CONTROL, scale: 1.24, objectPosition: '50% 50%' },
};

export function getCardArtPlate(card: CardDefinition): CardArtPlate {
  if (card.id === 'sovereign_profane') {
    return { imageUrl: ART_SUPREME, scale: 1.06, objectPosition: '50% 24%' };
  }
  return MOTIF_PLATES[card.artwork] ?? FAMILY_FALLBACKS[card.family];
}
