import React from 'react';
import type { PieceInspectionData } from '../data/effectsRegistry';
import type { Locale } from '../game/types';
import { EffectRichText } from './EffectRichText';
import { WoodcutChessPiece } from './WoodcutArt';

interface Props {
  inspection: PieceInspectionData;
  anchorRect: { x: number; y: number };
  locale: Locale;
}

/**
 * Reusable 0.5s hover piece inspector tooltip (used in active Match and Sandbox).
 * Shows piece identity, Blood HP & Mana kill rewards, and full descriptions of any active effects.
 */
export const PieceInspectorTooltip: React.FC<Props> = ({ inspection, anchorRect, locale }) => {
  const isPt = locale === 'pt-BR';

  // Keep tooltip safely inside viewport bounds
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
  const width = 286;
  const left = Math.min(Math.max(12, anchorRect.x + 18), vw - width - 12);
  const top = Math.min(Math.max(58, anchorRect.y - 24), vh - 250);

  return (
    <div
      role="tooltip"
      aria-live="polite"
      style={{ left, top, width }}
      className="fixed z-[92] pointer-events-none rounded-md border border-[#D4AF37]/70 bg-[#0d0c13]/96 shadow-[0_18px_46px_rgba(0,0,0,0.88)] p-3 text-left backdrop-blur-md animate-in fade-in duration-150"
    >
      {/* Header: Piece engraving + Name + Side */}
      <div className="flex items-center gap-2.5 border-b border-[#D4AF37]/25 pb-2">
        <div className="w-10 h-10 shrink-0 rounded bg-[#181622] border border-[#D4AF37]/35 p-1 flex items-center justify-center">
          <WoodcutChessPiece type={inspection.pieceType} color={inspection.color} className="w-full h-full" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-sm tracking-[0.12em] uppercase text-[#F4EFE6] truncate">
              {inspection.pieceName}
            </span>
            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border border-[#D4AF37]/30 bg-[#1a1824] text-[#D4AF37]">
              {inspection.colorLabel}
            </span>
          </div>
          <p className="text-[11px] text-[#BFB6A6] leading-snug mt-0.5">
            <EffectRichText text={inspection.roleSummary} />
          </p>
        </div>
      </div>

      {/* Kill Reward Row: Blood HP + Mana */}
      <div className="mt-2 rounded bg-[#161420] border border-[#D4AF37]/20 px-2.5 py-1.5">
        <div className="text-[9px] uppercase tracking-[0.16em] text-[#A89E8E] mb-1">
          {isPt ? 'Recompensa ao Abater esta Peça' : 'Reward Upon Slaying'}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="text-[#f2747c]">
            {isPt ? 'Sangue:' : 'Blood:'} -{inspection.bloodReward} PV
          </span>
          <span className="text-[#7cb8f7]">
            Mana: +{inspection.manaReward}
          </span>
        </div>
        {inspection.pieceType === 'king' && (
          <div className="text-[10px] mt-1 text-[#f0c76e]">
            {inspection.isKingCapturable
              ? isPt
                ? 'Decreto de Sangue: pode ser capturado (-15 PV) sem encerrar a partida.'
                : 'Blood Decree: can be captured (-15 HP) without ending the match.'
              : isPt
                ? 'Era da Coroa: Rei sagrado (Xeque-Mate encerra a partida).'
                : 'Era of the Crown: Sacred King (Checkmate wins immediately).'}
          </div>
        )}
      </div>

      {/* Active Effects Section */}
      <div className="mt-2">
        <div className="text-[9px] uppercase tracking-[0.16em] text-[#A89E8E] mb-1">
          {isPt ? 'Efeitos Ativos na Peça' : 'Active Effects on Piece'}
        </div>
        {inspection.activeEffects.length === 0 ? (
          <div className="text-[11px] italic text-[#8D8578]">
            {isPt ? 'Nenhum efeito ativo no momento.' : 'No active effects right now.'}
          </div>
        ) : (
          <div className="space-y-1.5">
            {inspection.activeEffects.map((eff) => (
              <div
                key={eff.id}
                className={`rounded border px-2 py-1.5 text-[11px] leading-snug ${eff.badgeClass}`}
              >
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>{eff.name}</span>
                  {eff.turnsLabel && (
                    <span className="text-[9px] uppercase opacity-90">{eff.turnsLabel}</span>
                  )}
                </div>
                <div className="text-[10px] text-[#E6DFD2] opacity-90 mt-0.5">
                  <EffectRichText text={eff.description} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
