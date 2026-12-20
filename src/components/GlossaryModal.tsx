import React, { useState } from 'react';
import { BookOpen, Flame, Shield, Sparkles, X } from 'lucide-react';
import {
  AUX_EFFECT_LIST,
  CARD_CATEGORY_DEFINITIONS,
  CORE_EFFECT_LIST,
} from '../data/effectsRegistry';
import type { CardTiming, Locale } from '../game/types';
import { EffectRichText } from './EffectRichText';

interface Props {
  locale: Locale;
  onClose: () => void;
}

const TIMING_ORDER: CardTiming[] = ['instant', 'ritual', 'vigil', 'omen'];

export const GlossaryModal: React.FC<Props> = ({ locale, onClose }) => {
  const isPt = locale === 'pt-BR';
  const [tab, setTab] = useState<'categories' | 'effects'>('categories');

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-md border border-[#D4AF37]/50 bg-[#100f16] shadow-[0_24px_80px_rgba(0,0,0,0.92)] overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#D4AF37]/25 bg-[#15131f]">
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h2 className="font-display text-lg tracking-[0.16em] uppercase text-[#F4EFE6]">
                {isPt ? 'Glossário de Cartas & Efeitos' : 'Glossary of Cards & Effects'}
              </h2>
              <p className="text-xs text-[#B5AB99]">
                {isPt
                  ? 'Categorias oficiais, sigilo de Rituais e efeitos que cada carta entrega em campo.'
                  : 'Official card categories, Ritual secrecy rules, and active board effects.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isPt ? 'Fechar glossário' : 'Close glossary'}
            className="p-2 rounded border border-[#D4AF37]/30 text-[#E5DEC9] hover:bg-[#D4AF37]/15 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-[#D4AF37]/20 bg-[#12101a]">
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`px-3.5 py-1.5 rounded text-xs font-display tracking-[0.14em] uppercase border transition ${
              tab === 'categories'
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F4EFE6]'
                : 'border-[#D4AF37]/20 text-[#A89E8E] hover:text-[#F4EFE6]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 inline mr-1.5" />
            {isPt ? '4 Categorias de Cartas' : '4 Card Categories'}
          </button>
          <button
            type="button"
            onClick={() => setTab('effects')}
            className={`px-3.5 py-1.5 rounded text-xs font-display tracking-[0.14em] uppercase border transition ${
              tab === 'effects'
                ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#F4EFE6]'
                : 'border-[#D4AF37]/20 text-[#A89E8E] hover:text-[#F4EFE6]'
            }`}
          >
            <Shield className="w-3.5 h-3.5 inline mr-1.5" />
            {isPt ? 'Efeitos Oficiais & Mecânicas' : 'Official Effects & Mechanics'}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'categories' ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {TIMING_ORDER.map((timing) => {
                  const def = CARD_CATEGORY_DEFINITIONS[timing];
                  return (
                    <div
                      key={timing}
                      className={`rounded-md border ${def.borderClass} bg-[#161420]/90 p-4 flex flex-col gap-2`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-display text-base tracking-[0.14em] uppercase ${def.textClass}`}
                        >
                          {def.label[locale]}
                        </span>
                        <span
                          className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${def.badgeClass}`}
                        >
                          {timing === 'instant'
                            ? isPt
                              ? 'Pré-Movimento'
                              : 'Pre-Move'
                            : isPt
                              ? 'Pós-Movimento'
                              : 'Post-Move'}
                        </span>
                      </div>
                      <div className="text-[11px] font-medium text-[#E8DFCE]">
                        {def.phaseLabel[locale]}
                      </div>
                      <p className="text-xs text-[#C6BDAC] leading-relaxed">
                        <EffectRichText text={def.description[locale]} />
                      </p>
                      <div className="mt-auto pt-2 border-t border-white/10 text-[11px] text-[#A89E8E]">
                        <span className="font-semibold text-[#F4EFE6]">
                          {isPt ? 'Visibilidade: ' : 'Visibility: '}
                        </span>
                        {def.visibilityLabel[locale]}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-md border border-[#D4AF37]/30 bg-[#181522] p-3.5 text-xs text-[#D6CEBE] leading-relaxed">
                <strong className="text-[#f0c76e] uppercase tracking-wider font-display mr-2">
                  {isPt ? 'Feedback Visual na Mão:' : 'Hand Visual Feedback:'}
                </strong>
                {isPt
                  ? 'Sempre que uma carta não puder ser jogada — seja durante a Era da Coroa (Rodadas 1–3), por falta de Mana, ou por estar na fase errada do turno — ela fica ofuscada/apagada na sua mão, indicando imediatamente o que está disponível agora.'
                  : 'Whenever a card cannot be played — during Era of the Crown (Rounds 1–3), lacking Mana, or in the wrong turn phase — it appears dimmed in your hand so playable options stand out immediately.'}
              </div>

              <div className="rounded-md border border-[#C23B3B]/40 bg-[#1A1014] p-3.5 text-xs text-[#D6CEBE] leading-relaxed">
                <strong className="text-[#F87171] uppercase tracking-wider font-display mr-2">
                  {isPt ? 'Condições de Vitória:' : 'Win Conditions:'}
                </strong>
                {isPt
                  ? 'Era da Coroa (Rodadas 1–3): Xeque-Mate encerra a partida imediatamente. O Decreto do Sangue (Rodada 4+): o Xeque-Mate deixa de encerrar o jogo — capture peças (incluindo o Rei, -15 PV) e use cartas até zerar os 45 PV do adversário!'
                  : 'Era of the Crown (Rounds 1–3): Checkmate wins immediately. The Blood Decree (Round 4+): Checkmate no longer ends the match — capture pieces (including the King, -15 HP) and play cards to drain the opponent from 45 HP to 0 HP!'}
              </div>
            </>
          ) : (
            <>
              <div>
                <h3 className="font-display text-xs tracking-[0.2em] uppercase text-[#D4AF37] mb-2.5 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5" />
                  {isPt ? 'Efeitos Principais das Cartas' : 'Core Card Effects'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {CORE_EFFECT_LIST.map((eff) => (
                    <div
                      key={eff.id}
                      className={`rounded-md border p-3.5 bg-[#161420] ${eff.badgeClass.split(' ').find((c) => c.startsWith('border-')) ?? 'border-[#D4AF37]/40'}`}
                    >
                      <div className={`font-display text-sm tracking-[0.12em] uppercase mb-1.5 ${eff.textClass}`}>
                        {eff.name[locale]}
                      </div>
                      <p className="text-xs text-[#D6CEBE] leading-relaxed">
                        <EffectRichText text={eff.description[locale]} />
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-display text-xs tracking-[0.2em] uppercase text-[#A89E8E] mb-2.5">
                  {isPt ? 'Outros Efeitos & Regras de Campo' : 'Additional Board Effects & Rules'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {AUX_EFFECT_LIST.map((eff) => (
                    <div
                      key={eff.id}
                      className="rounded-md border border-white/12 bg-[#14121d] p-3"
                    >
                      <div className={`font-display text-xs tracking-[0.14em] uppercase mb-1 ${eff.textClass}`}>
                        {eff.name[locale]}
                      </div>
                      <p className="text-xs text-[#C6BDAC] leading-relaxed">
                        <EffectRichText text={eff.description[locale]} />
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#D4AF37]/25 bg-[#15131f] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 rounded border border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#F4EFE6] font-display text-xs tracking-[0.16em] uppercase hover:bg-[#D4AF37]/25 transition"
          >
            {isPt ? 'Fechar Glossário' : 'Close Glossary'}
          </button>
        </div>
      </div>
    </div>
  );
};
