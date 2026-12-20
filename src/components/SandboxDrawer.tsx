import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eraser,
  FastForward,
  FlipVertical2,
  Move,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { CARD_CATALOG } from '../data/cards';
import { CARD_CATEGORY_DEFINITIONS } from '../data/effectsRegistry';
import { coordToAlgebraic } from '../game/engine';
import { getDict } from '../i18n';
import type { GameState, Locale, PieceType, PlayerColor, Pos, SandboxMutation } from '../game/types';

interface Props {
  state: GameState;
  locale: Locale;
  open: boolean;
  onToggleOpen: () => void;
  freeMoveMode: boolean;
  onToggleFreeMove: () => void;
  perspective: PlayerColor;
  onFlipPerspective: () => void;
  selectedSquare: Pos | null;
  onMutate: (mutation: SandboxMutation) => void;
}

const PIECE_TYPES: PieceType[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

export const SandboxDrawer: React.FC<Props> = ({
  state,
  locale,
  open,
  onToggleOpen,
  freeMoveMode,
  onToggleFreeMove,
  perspective,
  onFlipPerspective,
  selectedSquare,
  onMutate,
}) => {
  const isPt = locale === 'pt-BR';
  const t = getDict(locale);
  const [targetSide, setTargetSide] = useState<PlayerColor>(state.turn);
  const [cardQuery, setCardQuery] = useState('');
  const [spawnType, setSpawnType] = useState<PieceType>('queen');

  // Auto-sync editing side whenever the active turn changes so adding cards / editing PV & Mana
  // immediately affects the hand currently visible at the bottom of the screen!
  useEffect(() => {
    setTargetSide(state.turn);
  }, [state.turn]);

  const filteredCards = useMemo(() => {
    const q = cardQuery.trim().toLowerCase();
    if (!q) return CARD_CATALOG;
    return CARD_CATALOG.filter((c) => {
      const cat = CARD_CATEGORY_DEFINITIONS[c.timing];
      return (
        c.name['pt-BR'].toLowerCase().includes(q) ||
        c.name.en.toLowerCase().includes(q) ||
        c.description['pt-BR'].toLowerCase().includes(q) ||
        c.timing.toLowerCase().includes(q) ||
        cat.label['pt-BR'].toLowerCase().includes(q) ||
        cat.label.en.toLowerCase().includes(q) ||
        String(c.number) === q
      );
    });
  }, [cardQuery]);

  const activePlayer = state.players[targetSide];
  const pieceOnSelected = selectedSquare
    ? state.board[selectedSquare.row]?.[selectedSquare.col] ?? null
    : null;
  const selectedAlg = selectedSquare ? coordToAlgebraic(selectedSquare) : null;

  // When CLOSED, render ONLY a clean, clearly labeled vertical side-tab so the 10-Event History
  // panel on the right is completely unobstructed and reopening is 1 effortless click!
  if (!open) {
    return (
      <button
        type="button"
        data-testid="sandbox-open-tab"
        onClick={onToggleOpen}
        aria-label={isPt ? 'Abrir Painel Sandbox' : 'Open Sandbox Drawer'}
        className="hidden lg:flex fixed top-[62px] right-0 z-[46] items-center gap-1.5 pl-2.5 pr-3 py-2 rounded-l-md border border-r-0 border-[#C4B5FD]/75 bg-[#1B142C]/95 hover:bg-[#281E42] text-[#E9D5FF] shadow-[0_8px_24px_rgba(0,0,0,0.75)] transition-colors cursor-pointer"
      >
        <ChevronLeft className="w-3.5 h-3.5 text-[#F6DE8D]" />
        <Wrench className="w-3.5 h-3.5 text-[#C4B5FD]" />
        <span className="font-display text-[10.5px] font-bold uppercase tracking-[0.14em]">
          {isPt ? 'Sandbox' : 'Sandbox'}
        </span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Sandbox Developer Controls"
      data-testid="sandbox-drawer"
      className="fixed top-14 right-0 z-[46] flex items-start"
    >
      {/* Left Collapse Edge Tab */}
      <button
        type="button"
        data-testid="sandbox-collapse-tab"
        onClick={onToggleOpen}
        className="mt-3 flex flex-col items-center gap-1 px-1.5 py-3 rounded-l-md border border-r-0 border-[#D4AF37]/65 bg-[#161322]/95 text-[#f0c76e] hover:bg-[#241F38] shadow-lg cursor-pointer"
        title={isPt ? 'Recolher Painel Sandbox' : 'Collapse Sandbox Drawer'}
        aria-label={isPt ? 'Recolher Painel Sandbox' : 'Collapse Sandbox Drawer'}
      >
        <Wrench className="w-3.5 h-3.5" />
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      {/* Main Drawer Body */}
      <div className="w-[308px] max-h-[calc(100dvh-76px)] overflow-y-auto rounded-bl-md border border-[#D4AF37]/55 bg-[#100e18]/97 shadow-[0_18px_50px_rgba(0,0,0,0.9)] backdrop-blur-md p-3 space-y-2.5 text-xs text-[#E8E0D0]">
        {/* Header with Reset + Explicit Close (X) */}
        <div className="flex items-center justify-between gap-2 border-b border-[#D4AF37]/25 pb-2">
          <div className="min-w-0">
            <div className="font-display text-xs font-bold tracking-[0.15em] uppercase text-[#f0c76e]">
              {isPt ? 'MODO SANDBOX · DEUS' : 'SANDBOX · GOD MODE'}
            </div>
            <div className="text-[10px] text-[#A89E8E] truncate">
              {isPt
                ? `Turno: ${state.turn === 'white' ? 'Brancas' : 'Pretas'} · ${state.turnPhase === 'pre_move' ? 'Pré-Mov' : 'Pós-Mov'}`
                : `Turn: ${state.turn} · ${state.turnPhase === 'pre_move' ? 'Pre-Move' : 'Post-Move'}`}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onMutate({ kind: 'reset_board' })}
              className="p-1.5 rounded border border-[#D4AF37]/30 hover:bg-[#D4AF37]/15 text-[#E8E0D0] cursor-pointer"
              title={isPt ? 'Resetar mesa' : 'Reset board'}
              aria-label={isPt ? 'Resetar mesa' : 'Reset board'}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="sandbox-close-btn"
              onClick={onToggleOpen}
              className="p-1.5 rounded border border-white/20 hover:bg-white/10 text-[#E8E0D0] cursor-pointer"
              title={isPt ? 'Fechar painel Sandbox' : 'Close Sandbox drawer'}
              aria-label={isPt ? 'Fechar painel Sandbox' : 'Close Sandbox drawer'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quick Mode Toggles */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="sandbox-free-move-btn"
            onClick={onToggleFreeMove}
            className={`px-2 py-1.5 rounded border text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
              freeMoveMode
                ? 'bg-[#2E1E4A] border-[#C4B5FD] text-[#F3E8FF] shadow-[0_0_12px_rgba(167,139,250,0.4)]'
                : 'bg-[#181624] border-white/15 text-[#BFB6A6] hover:text-white'
            }`}
          >
            <Move className="w-3.5 h-3.5" />
            {freeMoveMode
              ? isPt
                ? 'Mover Livre: ON'
                : 'Free Move: ON'
              : isPt
                ? 'Mover Livre'
                : 'Free Move'}
          </button>
          <button
            type="button"
            data-testid="sandbox-skip-turn-btn"
            onClick={() => onMutate({ kind: 'skip_turn' })}
            className="px-2 py-1.5 rounded border border-[#7db4f0]/40 bg-[#182233] text-[#9ec8f5] hover:bg-[#22324a] text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <FastForward className="w-3.5 h-3.5" />
            {isPt ? 'Pular Turno' : 'Skip Turn'}
          </button>
          <button
            type="button"
            onClick={onFlipPerspective}
            className="px-2 py-1.5 rounded border border-white/15 bg-[#181624] text-[#D8D0C0] hover:bg-[#221f33] text-[11px] flex items-center justify-center gap-1 cursor-pointer"
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
            {isPt
              ? `Tabuleiro: ${perspective === 'white' ? 'Brancas' : 'Pretas'}`
              : `Board: ${perspective}`}
          </button>
          <button
            type="button"
            onClick={() =>
              onMutate({
                kind: 'set_era',
                era: state.era === 'crown_era' ? 'blood_decree' : 'crown_era',
                roundNumber: state.era === 'crown_era' ? 4 : 1,
              })
            }
            className="px-2 py-1.5 rounded border border-[#c84b52]/50 bg-[#2a1219] text-[#f0878e] hover:bg-[#3a1822] text-[11px] font-semibold cursor-pointer"
          >
            {state.era === 'crown_era'
              ? isPt
                ? 'Ir p/ Decreto (R4)'
                : 'Go Blood Decree'
              : isPt
                ? 'Voltar Era Coroa'
                : 'Go Crown Era'}
          </button>
        </div>

        {/* Turn Phase & Target Side Selector */}
        <div className="rounded border border-white/10 bg-[#151320] p-2 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] uppercase tracking-wider text-[#A89E8E]">
              {isPt ? 'Editando Jogador:' : 'Editing Side:'}
            </span>
            <div className="flex gap-1">
              {(['white', 'black'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setTargetSide(side)}
                  className={`px-2 py-0.5 rounded text-[10px] uppercase font-semibold border cursor-pointer ${
                    targetSide === side
                      ? 'bg-[#D4AF37]/25 border-[#D4AF37] text-[#ffe082]'
                      : 'border-white/15 text-[#A89E8E] hover:text-white'
                  }`}
                >
                  {side === 'white' ? (isPt ? 'Brancas' : 'White') : isPt ? 'Pretas' : 'Black'}
                  {state.turn === side ? ' •' : ''}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => onMutate({ kind: 'force_turn', color: targetSide, phase: 'pre_move' })}
              className={`px-1.5 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                state.turn === targetSide && state.turnPhase === 'pre_move'
                  ? 'border-[#F6DE8D] bg-[#362B12] text-[#FFE594]'
                  : 'border-[#f0c76e]/35 bg-[#241e12] text-[#f0c76e] hover:bg-[#302715]'
              }`}
            >
              {isPt ? 'Pré-Mov' : 'Pre-Move'}
            </button>
            <button
              type="button"
              onClick={() => onMutate({ kind: 'force_turn', color: targetSide, phase: 'post_move' })}
              className={`px-1.5 py-1 rounded border text-[10px] font-semibold cursor-pointer ${
                state.turn === targetSide && state.turnPhase === 'post_move'
                  ? 'border-[#FF8A8A] bg-[#3C141E] text-[#FFD6DC]'
                  : 'border-[#c84b52]/35 bg-[#241218] text-[#f0878e] hover:bg-[#331822]'
              }`}
            >
              {isPt ? 'Pós-Mov' : 'Post-Move'}
            </button>
            <button
              type="button"
              onClick={() =>
                onMutate({ kind: 'force_turn', color: state.turn, phase: state.turnPhase })
              }
              title={
                isPt
                  ? 'Reseta limite de 1 carta/sacrifício neste turno'
                  : 'Reset per-turn card & sacrifice limits'
              }
              className="px-1.5 py-1 rounded border border-emerald-500/35 bg-[#12241C] hover:bg-[#193327] text-emerald-300 text-[10px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              {isPt ? 'Limites' : 'Reset'}
            </button>
          </div>

          {/* HP & Mana Controls */}
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#f2747c] font-semibold tabular-nums">
              PV: {activePlayer.hp}/{activePlayer.maxHp}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onMutate({ kind: 'set_hp', color: targetSide, hp: activePlayer.hp - 5 })}
                className="px-1.5 py-0.5 rounded bg-[#2a1419] hover:bg-[#3b1c23] border border-[#c84b52]/40 text-[#f2747c] cursor-pointer"
              >
                -5
              </button>
              <button
                type="button"
                onClick={() => onMutate({ kind: 'set_hp', color: targetSide, hp: activePlayer.hp + 5 })}
                className="px-1.5 py-0.5 rounded bg-[#18261e] hover:bg-[#22362a] border border-emerald-500/35 text-emerald-300 cursor-pointer"
              >
                +5
              </button>
              <button
                type="button"
                onClick={() => onMutate({ kind: 'set_hp', color: targetSide, hp: activePlayer.maxHp })}
                className="px-1.5 py-0.5 rounded bg-[#1d241c] hover:bg-[#283327] border border-emerald-500/45 text-emerald-200 cursor-pointer"
              >
                {activePlayer.maxHp}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#7cb8f7] font-semibold tabular-nums">
              Mana: {activePlayer.mana}/{activePlayer.maxMana}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => onMutate({ kind: 'set_mana', color: targetSide, mana: 0 })}
                className="px-1.5 py-0.5 rounded bg-[#161a26] hover:bg-[#222838] border border-white/15 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() =>
                  onMutate({ kind: 'set_mana', color: targetSide, mana: activePlayer.mana + 3 })
                }
                className="px-1.5 py-0.5 rounded bg-[#162338] hover:bg-[#1f314e] border border-[#7cb8f7]/35 text-[#9ec8f5] cursor-pointer"
              >
                +3
              </button>
              <button
                type="button"
                onClick={() => onMutate({ kind: 'set_mana', color: targetSide, mana: 10 })}
                className="px-1.5 py-0.5 rounded bg-[#162338] hover:bg-[#223656] border border-[#7cb8f7]/50 text-[#7cb8f7] cursor-pointer"
              >
                10
              </button>
            </div>
          </div>
        </div>

        {/* Selected Square Piece / Effect / Graveyard Tools */}
        <div className="rounded border border-white/10 bg-[#151320] p-2 space-y-2">
          <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-[#A89E8E]">
            <span>{isPt ? 'Peças & Efeitos' : 'Pieces & Effects'}</span>
            <span className="text-[#C4B5FD] font-mono truncate">
              {selectedAlg
                ? pieceOnSelected
                  ? `${selectedAlg} · ${t.pieces[pieceOnSelected.type]}`
                  : `${selectedAlg} · ${isPt ? 'Vazia' : 'Empty'}`
                : isPt
                  ? 'Clique no tab.'
                  : 'Click square'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <select
              aria-label={isPt ? 'Tipo de peça' : 'Piece type'}
              value={spawnType}
              onChange={(e) => setSpawnType(e.target.value as PieceType)}
              className="flex-1 bg-[#0e0d14] border border-white/15 rounded px-1.5 py-1 text-[11px] text-[#F4EFE6]"
            >
              {PIECE_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {t.pieces[pt]}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedSquare}
              onClick={() =>
                selectedSquare &&
                onMutate({
                  kind: 'place_piece',
                  pos: selectedSquare,
                  pieceType: spawnType,
                  color: targetSide,
                })
              }
              className="px-2 py-1 rounded border border-[#D4AF37]/45 bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#ffe082] disabled:opacity-35 text-[10px] font-semibold cursor-pointer disabled:cursor-not-allowed"
            >
              {isPt ? 'Colocar' : 'Place'}
            </button>
            <button
              type="button"
              onClick={() =>
                onMutate({ kind: 'add_graveyard', color: targetSide, pieceType: spawnType })
              }
              className="px-2 py-1 rounded border border-white/15 bg-[#1e1b2a] hover:bg-[#2a263b] text-[#D8D0C0] text-[10px] cursor-pointer"
              title={isPt ? 'Enviar peça selecionada ao Cemitério' : 'Add piece to Graveyard'}
              aria-label={isPt ? 'Enviar ao Cemitério' : 'Add to Graveyard'}
            >
              <Skull className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1">
            <button
              type="button"
              disabled={!pieceOnSelected}
              onClick={() =>
                selectedSquare &&
                onMutate({ kind: 'apply_piece_effect', pos: selectedSquare, effect: 'aegis' })
              }
              className="px-1 py-1 rounded border border-[#59c7c1]/40 bg-[#13292a] hover:bg-[#1a3839] text-[#73e2dc] text-[9.5px] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <Shield className="w-2.5 h-2.5 mx-auto mb-0.5" />
              {isPt ? 'Égide' : 'Aegis'}
            </button>
            <button
              type="button"
              disabled={!pieceOnSelected}
              onClick={() =>
                selectedSquare &&
                onMutate({ kind: 'apply_piece_effect', pos: selectedSquare, effect: 'iron_maiden' })
              }
              className="px-1 py-1 rounded border border-[#b894d8]/40 bg-[#231730] hover:bg-[#312042] text-[#cfa9f0] text-[9.5px] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              {isPt ? 'Ferro' : 'Maiden'}
            </button>
            <button
              type="button"
              disabled={!pieceOnSelected}
              onClick={() =>
                selectedSquare &&
                onMutate({ kind: 'apply_piece_effect', pos: selectedSquare, effect: 'thorns' })
              }
              className="px-1 py-1 rounded border border-[#d95757]/40 bg-[#2c1518] hover:bg-[#3d1d21] text-[#f07c7c] text-[9.5px] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              {isPt ? 'Espinho' : 'Thorns'}
            </button>
            <button
              type="button"
              disabled={!pieceOnSelected}
              onClick={() =>
                selectedSquare &&
                onMutate({ kind: 'apply_piece_effect', pos: selectedSquare, effect: 'clear' })
              }
              title={isPt ? 'Limpar efeitos da peça' : 'Clear piece effects'}
              className="px-1 py-1 rounded border border-white/20 bg-[#1b1c26] hover:bg-[#272938] text-[#C8C2B6] text-[9.5px] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              <Eraser className="w-2.5 h-2.5 mx-auto mb-0.5" />
              {isPt ? 'Limpar' : 'Clear'}
            </button>
            <button
              type="button"
              disabled={!pieceOnSelected}
              onClick={() =>
                selectedSquare && onMutate({ kind: 'remove_piece', pos: selectedSquare })
              }
              className="px-1 py-1 rounded border border-red-400/35 bg-[#241316] hover:bg-[#361c20] text-[#FCA5A5] text-[9.5px] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
            >
              {isPt ? 'Apagar' : 'Del'}
            </button>
          </div>
        </div>

        {/* Pick ANY of the 54 Cards into Hand */}
        <div className="rounded border border-white/10 bg-[#151320] p-2 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-[#D4AF37] flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              {isPt ? 'Pegar Carta (54)' : 'Add Any Card (54)'}
            </span>
            <button
              type="button"
              onClick={() => onMutate({ kind: 'clear_hand', color: targetSide })}
              className="text-[10px] text-[#A89E8E] hover:text-white underline cursor-pointer"
            >
              {isPt ? 'Limpar mão' : 'Clear hand'}
            </button>
          </div>
          <input
            type="text"
            value={cardQuery}
            onChange={(e) => setCardQuery(e.target.value)}
            placeholder={isPt ? 'Buscar nome, # ou categoria...' : 'Search name, #, or category...'}
            className="w-full rounded bg-[#0c0b12] border border-white/15 px-2 py-1 text-[11px] text-[#F4EFE6] placeholder-[#7B7468]"
          />
          <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
            {filteredCards.map((card) => {
              const cat = CARD_CATEGORY_DEFINITIONS[card.timing];
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    onMutate({ kind: 'add_card', color: targetSide, cardId: card.id })
                  }
                  className="w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded bg-[#1b1828] hover:bg-[#272238] border border-white/10 text-left transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#F4EFE6] truncate">
                      <span className="text-[#A89E8E] mr-1">#{card.number}</span>
                      {card.name[locale]}
                    </div>
                    <div className={`text-[9px] uppercase ${cat.textClass}`}>
                      {cat.label[locale]} · {card.cost}✦
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 shrink-0 text-[#D4AF37]" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
