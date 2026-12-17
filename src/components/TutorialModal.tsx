/**
 * Concise 5-Step Illustrated Tutorial Modal for DARK QUEEN.
 * Explains: 2-phase turns, 4 card timings (Instant/Ritual/Vigil/Omen),
 * 8-card hand & asymmetric Candle Burn, Blood->Mana & 5-round Era shift,
 * and Supreme ★ Dynamic Scenes & Gothic Rock.
 */

import React, { useState } from 'react';
import { getDict } from '../i18n';
import type { Locale } from '../game/types';

interface TutorialModalProps {
  locale: Locale;
  onClose: () => void;
}

const STEP_ICONS = ['♟', '✦', '🕯', '♥', '★'];

export const TutorialModal: React.FC<TutorialModalProps> = ({ locale, onClose }) => {
  const t = getDict(locale);
  const [step, setStep] = useState(0);
  const steps = t.tutorial.steps;
  const current = steps[step];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.tutorial.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050507]/88"
    >
      <div className="w-full max-w-[580px] bg-[#0E0E14] border border-[#D4AF37]/60 rounded-[4px] shadow-[0_24px_64px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#12121A]">
          <h2 className="font-display text-lg font-bold tracking-widest uppercase text-[#F4EFE6]">
            {t.tutorial.title}
          </h2>
          <span className="font-mono text-xs text-[#E8C96B] tabular-nums">
            {step + 1} / {steps.length}
          </span>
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
              {STEP_ICONS[step]}
            </div>
            <h3 className="font-display text-lg font-bold text-[#F6DE8D] leading-snug">
              {current.title}
            </h3>
          </div>

          <p className="text-sm text-[#DED8CC] leading-relaxed">{current.body}</p>

          {/* Compact visual legend on Step 2 (4 timings) */}
          {step === 1 && (
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="p-2.5 bg-[#171410] border border-[#D4AF37]/45 rounded-[3px]">
                <div className="font-display font-bold text-[#E8C96B] uppercase">{t.timing.instant}</div>
                <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.instant}</div>
              </div>
              <div className="p-2.5 bg-[#1D1013] border border-[#C23B3B]/45 rounded-[3px]">
                <div className="font-display font-bold text-[#F09A9A] uppercase">{t.timing.ritual}</div>
                <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.ritual}</div>
              </div>
              <div className="p-2.5 bg-[#1A170E] border border-[#E8C96B]/50 rounded-[3px]">
                <div className="font-display font-bold text-[#F6DE8D] uppercase">{t.timing.vigil}</div>
                <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.vigil}</div>
              </div>
              <div className="p-2.5 bg-[#201115] border border-[#D46A6A]/50 rounded-[3px]">
                <div className="font-display font-bold text-[#F5B0B0] uppercase">{t.timing.omen}</div>
                <div className="text-[#C8C2B6] mt-0.5">{t.timingDesc.omen}</div>
              </div>
            </div>
          )}

          {/* Compact Era Comparison on Step 4 */}
          {step === 3 && (
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="p-2.5 bg-[#15141C] border border-[#D4AF37]/45 rounded-[3px]">
                <div className="font-display font-bold text-[#E8C96B] uppercase">
                  {t.hud.eraCrown} (1–5)
                </div>
                <div className="text-[#C8C2B6] mt-0.5">
                  {locale === 'pt-BR'
                    ? 'Xeque-Mate vence na hora (ou zerar 30 PV).'
                    : 'Checkmate wins immediately (or draining 30 HP).'}
                </div>
              </div>
              <div className="p-2.5 bg-[#201013] border border-[#C23B3B]/60 rounded-[3px]">
                <div className="font-display font-bold text-[#F09A9A] uppercase">
                  {t.hud.eraBlood} (6+)
                </div>
                <div className="text-[#C8C2B6] mt-0.5">
                  {locale === 'pt-BR'
                    ? 'Xeque-Mate morre; encurralar drena 10 PV. Só 0 PV vence!'
                    : 'Checkmate dies; cornering drains 10 HP. Only 0 HP wins!'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer navigation */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[#D4AF37]/25 bg-[#111117]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="px-4 py-2 min-h-[40px] border border-[#D4AF37]/40 bg-[#17161F] hover:bg-[#22202E] disabled:opacity-35 text-xs font-semibold uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
          >
            {t.tutorial.prev}
          </button>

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
  );
};
