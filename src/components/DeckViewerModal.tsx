import React, { useMemo } from 'react';
import { Layers, X } from 'lucide-react';
import { CARD_CATEGORY_DEFINITIONS } from '../data/effectsRegistry';
import { getSortedDeckPreview } from '../game/deckValidation';
import type { Locale } from '../game/types';
import { EffectRichText } from './EffectRichText';
import { CardMotifIllustration } from './WoodcutArt';

interface Props {
  deckIds: string[];
  locale: Locale;
  onClose: () => void;
}

/**
 * Remaining Deck Viewer Modal (opened by clicking the bottom-right Deck icon).
 * Shows all cards still remaining in your deck sorted strictly by Mana Cost -> Alphabetical Name
 * so you see what CAN still come, NEVER the upcoming draw order.
 */
export const DeckViewerModal: React.FC<Props> = ({ deckIds, locale, onClose }) => {
  const isPt = locale === 'pt-BR';
  const entries = useMemo(() => getSortedDeckPreview(deckIds, locale), [deckIds, locale]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[88dvh] flex flex-col rounded-md border border-[#D4AF37]/50 bg-[#100f16] shadow-[0_24px_80px_rgba(0,0,0,0.92)] overflow-hidden animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#D4AF37]/25 bg-[#161421]">
          <div className="flex items-center gap-3">
            <Layers className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h2 className="font-display text-base tracking-[0.16em] uppercase text-[#F4EFE6]">
                {isPt
                  ? `Cartas Restantes no Baralho (${deckIds.length})`
                  : `Remaining Cards in Deck (${deckIds.length})`}
              </h2>
              <p className="text-[11px] text-[#B5AB99]">
                {isPt
                  ? 'Ordenadas por Custo de Mana e Nome — mostra o que ainda pode vir, nunca a ordem de saque.'
                  : 'Sorted by Mana Cost & Name — shows what can still be drawn, never the upcoming draw order.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isPt ? 'Fechar baralho' : 'Close deck viewer'}
            className="p-2 rounded border border-[#D4AF37]/30 text-[#E5DEC9] hover:bg-[#D4AF37]/15 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grid of Remaining Cards */}
        <div className="flex-1 overflow-y-auto p-4">
          {entries.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#A89E8E] italic">
              {isPt
                ? 'Seu monte está vazio — ao comprar novamente, seu descarte será reembaralhado.'
                : 'Your deck is empty — your discard pile will shuffle back on next draw.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {entries.map(({ card, count }) => {
                const cat = CARD_CATEGORY_DEFINITIONS[card.timing];
                return (
                  <div
                    key={card.id}
                    className={`rounded border ${cat.borderClass} bg-[#161420] p-2.5 flex gap-2.5 items-start`}
                  >
                    <div className="w-11 h-14 shrink-0 rounded bg-[#0e0d14] border border-[#D4AF37]/30 p-1 flex flex-col items-center justify-between">
                      <span className="text-[10px] font-bold text-[#7cb8f7] leading-none">
                        {card.cost}✦
                      </span>
                      <CardMotifIllustration motif={card.artwork} className="w-8 h-8" />
                      <span className="text-[8px] text-[#D4AF37] leading-none">
                        {card.isSupreme ? '★' : `#${card.number}`}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display text-xs uppercase tracking-wider text-[#F4EFE6] truncate">
                          {card.name[locale]}
                        </span>
                        {count > 1 && (
                          <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#f0c76e] border border-[#D4AF37]/40">
                            ×{count}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded border ${cat.badgeClass}`}
                        >
                          {cat.label[locale]}
                        </span>
                        {card.isSupreme && (
                          <span className="text-[9px] uppercase tracking-wider text-[#ffe082] font-semibold">
                            ★ {isPt ? 'Suprema' : 'Supreme'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#C8BFB0] leading-snug mt-1">
                        <EffectRichText text={card.description[locale]} />
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
