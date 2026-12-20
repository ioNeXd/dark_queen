/**
 * Concise 5-Step Illustrated Tutorial Modal for DARK QUEEN.
 * Explains: 2-phase turns, 4 card timings (Instant/Ritual/Vigil/Omen),
 * 8-card hand & asymmetric Candle Burn, Blood->Mana & 5-round Era shift,
 * and Supreme ★ Dynamic Scenes & Gothic Rock.
 */

import React, { useState } from 'react';
import { CORE_EFFECT_LIST } from '../data/effectsRegistry';
import { getDict } from '../i18n';
import type { Locale } from '../game/types';
import { EffectRichText } from './EffectRichText';

interface TutorialModalProps {
  locale: Locale;
  onClose: () => void;
  onOpenGlossary?: () => void;
}

const STEP_ICONS = ['♟', '✦', '♥', '🩸', '★'];

export const TutorialModal: React.FC<TutorialModalProps> = ({
  locale,
  onClose,
  onOpenGlossary,
}) => {
  const t = getDict(locale);
  const [step, setStep] = useState(0);
  const steps = t.tutorial.steps;
  const current = steps[step];
  const isPt = locale === 'pt-BR';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.tutorial.title}
      data-testid="tutorial-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#050507]/88 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[620px] max-h-[92dvh] overflow-y-auto bg-[#0E0E14] border border-[#D4AF37]/60 rounded-[5px] shadow-[0_24px_64px_rgba(0,0,0,0.92)] animate-modal-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#12121A]">
          <h2 className="font-display text-lg font-bold tracking-widest uppercase text-[#F4EFE6]">
            {t.tutorial.title}
          </h2>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-[#E8C96B] tabular-nums">
              {step + 1} / {steps.length}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-[#9E978E] hover:text-[#F4EFE6] cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Step progress bar */}
        <div className="flex gap-1 px-5 pt-3">
          {steps.map((s, idx) => (
            <button
              key={s.title}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={s.title}
              className={`h-1.5 flex-1 rounded-[1px] transition-colors cursor-pointer ${
                idx === step
                  ? 'bg-[#D4AF37]'
                  : idx < step
                    ? 'bg-[#D4AF37]/45'
                    : 'bg-[#252430]'
              }`}
            />
          ))}
        </div>

        {/* Step Body */}
        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-[4px] border border-[#D4AF37]/60 bg-[#181512] flex items-center justify-center text-2xl text-[#E8C96B] shrink-0">
              {STEP_ICONS[step] ?? '✦'}
            </div>
            <h3 className="font-display text-lg font-bold text-[#F6DE8D] leading-snug">
              {current.title}
            </h3>
          </div>

          <p className="text-sm text-[#DED8CC] leading-relaxed">
            <EffectRichText text={current.body} />
          </p>

          {/* Step 2: Color-coded 4 Card Categories + 3 Core Effects */}
          {step === 1 && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-[#19160E] border border-[#E8C96B]/60 rounded-[3px]">
                  <div className="font-display font-bold text-[#F6DE8D] uppercase">
                    ⚡ {t.timing.instant}
                  </div>
                  <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.instant}</div>
                </div>
                <div className="p-2.5 bg-[#1F0F12] border border-[#E04848]/65 rounded-[3px]">
                  <div className="font-display font-bold text-[#F87171] uppercase">
                    ✦ {t.timing.ritual}
                  </div>
                  <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.ritual}</div>
                </div>
                <div className="p-2.5 bg-[#0E1924] border border-[#56B4F5]/60 rounded-[3px]">
                  <div className="font-display font-bold text-[#7CC6FE] uppercase">
                    🛡 {t.timing.vigil}
                  </div>
                  <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.vigil}</div>
                </div>
                <div className="p-2.5 bg-[#22120B] border border-[#D95D1E]/65 rounded-[3px]">
                  <div className="font-display font-bold text-[#FB923C] uppercase">
                    ☠ {t.timing.omen}
                  </div>
                  <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.omen}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                {CORE_EFFECT_LIST.map((eff) => (
                  <div
                    key={eff.id}
                    className={`p-2 rounded-[3px] bg-[#14121C] border ${eff.badgeClass.split(' ').find((c) => c.startsWith('border-')) ?? 'border-[#D4AF37]/40'}`}
                  >
                    <div className={`font-display font-bold uppercase ${eff.textClass}`}>
                      {eff.name[locale]}
                    </div>
                    <div className="text-[#C8C2B6] mt-0.5 leading-snug">
                      {eff.id === 'iron_maiden'
                        ? isPt
                          ? 'Trava a peça (não pode mover nem usar).'
                          : 'Locks the piece (cannot move or act).'
                        : eff.id === 'aegis'
                          ? isPt
                            ? 'Escudo: protege a peça contra ataque.'
                            : 'Shield: protects piece from attack.'
                          : eff.id === 'candle'
                            ? isPt
                              ? 'Avança 1 casa; se bloqueada, ganha Égide.'
                              : 'Steps 1 forward; if blocked, gains Aegis.'
                            : isPt
                              ? 'Ao ser capturada, reflete o mesmo dano de Sangue no atacante.'
                              : 'When captured, reflects the exact Blood damage back to the attacker.'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 1: Era Comparison (1-3 vs 4+) */}
          {step === 0 && (
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="p-2.5 bg-[#15141C] border border-[#D4AF37]/45 rounded-[3px]">
                <div className="font-display font-bold text-[#E8C96B] uppercase">
                  {t.hud.eraCrown} (R1–R3)
                </div>
                <div className="text-[#C8C2B6] mt-0.5">
                  {isPt
                    ? '1, 2 e 3 cartas acumuladas (bloqueadas). Xeque-Mate vence na hora. Roque permitido.'
                    : '1, 2, 3 cards accumulated (locked). Checkmate wins immediately. Castling allowed.'}
                </div>
              </div>
              <div className="p-2.5 bg-[#201013] border border-[#C23B3B]/60 rounded-[3px]">
                <div className="font-display font-bold text-[#F87171] uppercase">
                  {t.hud.eraBlood} (R4+)
                </div>
                <div className="text-[#C8C2B6] mt-0.5">
                  {isPt
                    ? '4ª carta + 6 Mana! Xeque drena -2 PV/+1✦. Capturar o Rei causa -15 PV. Só 0 PV encerra!'
                    : '4th card + 6 Mana! Check drains -2 HP/+1✦. Slaying King deals -15 HP. Only 0 HP ends match!'}
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Piece Blood & Mana Values */}
          {step === 2 && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-1 text-center text-[11px] font-mono">
              {[
                { name: t.pieces.pawn, hp: 2, mana: 1 },
                { name: t.pieces.knight, hp: 4, mana: 2 },
                { name: t.pieces.bishop, hp: 4, mana: 2 },
                { name: t.pieces.rook, hp: 6, mana: 3 },
                { name: t.pieces.queen, hp: 8, mana: 4 },
                { name: t.pieces.king, hp: 15, mana: 7 },
              ].map((row) => (
                <div
                  key={row.name}
                  className="p-1.5 rounded-[3px] bg-[#14121B] border border-[#D4AF37]/30"
                >
                  <div className="font-display text-[10px] font-bold text-[#F4EFE6] truncate">
                    {row.name}
                  </div>
                  <div className="text-[#FCA5A5] font-bold">-{row.hp} PV</div>
                  <div className="text-[#F6DE8D]">+{row.mana} ◆</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-t border-[#D4AF37]/25 bg-[#111117]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-4 py-2 min-h-[40px] border border-[#D4AF37]/40 bg-[#17161F] hover:bg-[#22202E] disabled:opacity-35 text-xs font-semibold uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
          >
            {t.tutorial.prev}
          </button>

          <div className="flex items-center gap-2">
            {onOpenGlossary && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGlossary();
                }}
                className="px-3.5 py-2 min-h-[40px] border border-[#D4AF37]/45 bg-[#16141F] hover:bg-[#211E2D] text-xs font-display font-semibold uppercase tracking-wider text-[#E8C96B] rounded-[3px] cursor-pointer"
              >
                {isPt ? 'Abrir Glossário' : 'Open Glossary'}
              </button>
            )}

            {step < steps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
                className="px-5 py-2 min-h-[40px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-xs font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
              >
                {t.tutorial.next}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 min-h-[40px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-xs font-bold uppercase tracking-widest rounded-[3px] cursor-pointer"
              >
                {t.tutorial.finish}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
