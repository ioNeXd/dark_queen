import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import type { Locale } from '../game/types';

export interface TurnCountdownTimerProps {
  durationSeconds: number;
  turnKey: string;
  paused: boolean;
  isMyTurn: boolean;
  locale: Locale;
  onTimeout: () => void;
}

export function formatTimerMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Isolated 1-second Turn Countdown Timer.
 * Keeps per-second timer state completely out of the root App tree so the
 * chessboard, cards, backdrop, and rails never re-render every second.
 */
export const TurnCountdownTimer: React.FC<TurnCountdownTimerProps> = React.memo(
  ({ durationSeconds, turnKey, paused, isMyTurn, locale, onTimeout }) => {
    const [secondsLeft, setSecondsLeft] = useState<number>(durationSeconds);
    const onTimeoutRef = useRef(onTimeout);
    const isMyTurnRef = useRef(isMyTurn);
    const firedForKeyRef = useRef<string | null>(null);

    useEffect(() => {
      onTimeoutRef.current = onTimeout;
    }, [onTimeout]);

    useEffect(() => {
      isMyTurnRef.current = isMyTurn;
    }, [isMyTurn]);

    // Reset countdown whenever the active turn changes
    useEffect(() => {
      firedForKeyRef.current = null;
      setSecondsLeft(durationSeconds);
    }, [turnKey, durationSeconds]);

    // Tick at 1Hz while match is active and unpaused
    useEffect(() => {
      if (paused) return;

      const interval = window.setInterval(() => {
        setSecondsLeft((prev) => {
          const next = prev - 1;
          if (next <= 10 && next > 0 && isMyTurnRef.current) {
            soundEngine.playSfx('timer_tick');
          }
          if (next <= 0) {
            if (isMyTurnRef.current && firedForKeyRef.current !== turnKey) {
              firedForKeyRef.current = turnKey;
              window.setTimeout(() => onTimeoutRef.current(), 0);
            }
            return 0;
          }
          return next;
        });
      }, 1000);

      return () => window.clearInterval(interval);
    }, [paused, turnKey]);

    const isUrgent = secondsLeft <= 30;
    const isCritical = secondsLeft <= 10;

    return (
      <span
        data-testid="turn-timer"
        title={
          locale === 'pt-BR'
            ? 'Tempo restante do turno (máx. 03:20)'
            : 'Remaining turn timer (max 03:20)'
        }
        className={`inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums border rounded-[2px] shrink-0 transition-colors duration-200 ${
          isCritical
            ? 'bg-[#480E16] border-[#FF5A5A] text-[#FFE4E6] animate-pulse shadow-[0_0_12px_rgba(255,90,90,0.5)]'
            : isUrgent
              ? 'bg-[#380E14] border-[#FF5A5A]/85 text-[#FFE4E6] animate-pulse'
              : 'bg-[#13121A] border-[#D4AF37]/40 text-[#F4EFE6]'
        }`}
      >
        <span aria-hidden="true">⏱</span>
        <span>{formatTimerMMSS(secondsLeft)}</span>
      </span>
    );
  },
);

TurnCountdownTimer.displayName = 'TurnCountdownTimer';
