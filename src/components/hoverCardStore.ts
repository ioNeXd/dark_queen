/**
 * Zero-Re-Render External Hover Card Store for DARK QUEEN.
 * Keeps card hover inspection completely outside App.tsx state so hovering cards
 * across Hand, Opponent Stage, and History Rail ONLY re-renders CardHoverInspectorHost
 * without touching the chessboard, hand, or rails.
 */

import { useSyncExternalStore } from 'react';
import type { CardDefinition } from '../game/types';

export interface HoveredCardPayload {
  card: CardDefinition;
  contextNote?: string;
  unplayableReason?: string;
}

let currentHover: HoveredCardPayload | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function setHoveredCardInfo(next: HoveredCardPayload | null): void {
  if (
    currentHover === next ||
    (currentHover !== null &&
      next !== null &&
      currentHover.card.id === next.card.id &&
      currentHover.contextNote === next.contextNote &&
      currentHover.unplayableReason === next.unplayableReason)
  ) {
    return;
  }
  currentHover = next;
  notify();
}

export function clearHoveredCardInfo(): void {
  if (currentHover === null) return;
  currentHover = null;
  notify();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): HoveredCardPayload | null {
  return currentHover;
}

export function useHoveredCardInfo(): HoveredCardPayload | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
