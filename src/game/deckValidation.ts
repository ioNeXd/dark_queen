import { GAME_BALANCE } from '../config/balance';
import { getCardById } from '../data/cards';
import type { CardDefinition, Locale } from './types';

export interface DeckValidationResult {
  valid: boolean;
  reason?: 'too_few' | 'too_many' | 'unknown_card' | 'too_many_copies' | 'too_many_supreme';
  messagePt?: string;
  messageEn?: string;
  sanitizedIds: string[];
}

/**
 * Pure deck validator shared across Deckbuilder UI, Local Setup, and P2P Host/Guest Handshake.
 * Rules:
 * - Size between 30 and 54 cards
 * - Every card ID must exist in the 54-card catalog
 * - Max 2 copies of standard cards, max 1 copy of Supreme ★ cards
 */
export function validateDeckCardIds(cardIds: readonly string[]): DeckValidationResult {
  if (!Array.isArray(cardIds)) {
    return {
      valid: false,
      reason: 'too_few',
      messagePt: `Baralho inválido (mínimo ${GAME_BALANCE.minCustomDeckSize} cartas).`,
      messageEn: `Invalid deck (minimum ${GAME_BALANCE.minCustomDeckSize} cards).`,
      sanitizedIds: [],
    };
  }

  const sanitizedIds: string[] = [];
  const counts = new Map<string, number>();

  for (const id of cardIds) {
    const card = getCardById(id);
    if (!card) {
      return {
        valid: false,
        reason: 'unknown_card',
        messagePt: `Carta desconhecida no baralho: ${id}`,
        messageEn: `Unknown card in deck: ${id}`,
        sanitizedIds,
      };
    }
    const nextCount = (counts.get(id) ?? 0) + 1;
    const maxCopies = card.isSupreme
      ? GAME_BALANCE.maxCopiesSupremeCard
      : GAME_BALANCE.maxCopiesStandardCard;
    if (nextCount > maxCopies) {
      return {
        valid: false,
        reason: card.isSupreme ? 'too_many_supreme' : 'too_many_copies',
        messagePt: card.isSupreme
          ? `Apenas 1 cópia permitida da Carta Suprema ★ ${card.name['pt-BR']}.`
          : `Máximo de ${maxCopies} cópias de ${card.name['pt-BR']}.`,
        messageEn: card.isSupreme
          ? `Only 1 copy allowed of Supreme Card ★ ${card.name.en}.`
          : `Maximum ${maxCopies} copies of ${card.name.en}.`,
        sanitizedIds,
      };
    }
    counts.set(id, nextCount);
    sanitizedIds.push(id);
  }

  if (sanitizedIds.length < GAME_BALANCE.minCustomDeckSize) {
    return {
      valid: false,
      reason: 'too_few',
      messagePt: `Mínimo de ${GAME_BALANCE.minCustomDeckSize} cartas (atual: ${sanitizedIds.length}).`,
      messageEn: `Minimum ${GAME_BALANCE.minCustomDeckSize} cards (current: ${sanitizedIds.length}).`,
      sanitizedIds,
    };
  }

  if (sanitizedIds.length > GAME_BALANCE.maxCustomDeckSize) {
    return {
      valid: false,
      reason: 'too_many',
      messagePt: `Máximo de ${GAME_BALANCE.maxCustomDeckSize} cartas (atual: ${sanitizedIds.length}).`,
      messageEn: `Maximum ${GAME_BALANCE.maxCustomDeckSize} cards (current: ${sanitizedIds.length}).`,
      sanitizedIds,
    };
  }

  return {
    valid: true,
    sanitizedIds,
  };
}

export interface DeckPreviewEntry {
  card: CardDefinition;
  count: number;
}

/**
 * Anti-spoiler remaining deck viewer:
 * Groups remaining cards and sorts STRICTLY by Mana Cost ascending → Name alphabetical.
 * NEVER reveals draw order!
 */
export function getSortedDeckPreview(
  deckIds: readonly string[],
  locale: Locale,
): DeckPreviewEntry[] {
  const counts = new Map<string, number>();
  for (const id of deckIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const entries: DeckPreviewEntry[] = [];
  for (const [id, count] of counts.entries()) {
    const card = getCardById(id);
    if (card) {
      entries.push({ card, count });
    }
  }

  entries.sort((a, b) => {
    if (a.card.cost !== b.card.cost) return a.card.cost - b.card.cost;
    return a.card.name[locale].localeCompare(b.card.name[locale], locale);
  });

  return entries;
}
