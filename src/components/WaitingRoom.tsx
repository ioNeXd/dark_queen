/**
 * Dedicated Online P2P Waiting Room (Sala de Espera) for DARK QUEEN.
 * - Host opens the room and waits here with a prominent Room Code (DQ-XXXX), Copy Code & Copy Invite Link.
 * - Guest joins with the code (or invite link) and enters this exact same Waiting Room.
 * - Both players see each other's Tarot nameplate, portrait, card mode/deck, and live Ready status.
 * - Only when BOTH players click "ESTOU PRONTO" (2/2) does the synchronized duel launch!
 */

import React, { useMemo, useState } from 'react';
import { CLASS_DECK_PRESETS } from '../data/cards';
import { getCharacterById, TITLE_KEY_ART_URL } from '../data/scenes';
import { validateDeckCardIds } from '../game/deckValidation';
import { getDict, pickText } from '../i18n';
import { buildInviteUrl, type P2PLobbySnapshot, type P2PStatus } from '../net/p2p';
import type { CustomDeck, Locale } from '../game/types';
import { DarkQueenCrownLogo } from './WoodcutArt';
import { P2PLogPanel } from './P2PLogPanel';

interface WaitingRoomProps {
  locale: Locale;
  role: 'host' | 'guest';
  p2pStatus: P2PStatus;
  p2pError: string | null;
  lobby: P2PLobbySnapshot;
  customDecks: CustomDeck[];
  startingDuel: boolean;
  onToggleReady: () => void;
  onHostSelectDeck?: (deck: { deckId: string; deckName: string; deckIds: string[] }) => void;
  onGuestSelectDeck: (deck: { deckId: string; deckName: string; deckIds: string[] }) => void;
  onOpenDeckBuilder?: () => void;
  onRetryJoin?: () => void;
  onLeaveRoom: () => void;
}

export const WaitingRoom: React.FC<WaitingRoomProps> = ({
  locale,
  role,
  p2pStatus,
  p2pError,
  lobby,
  customDecks,
  startingDuel,
  onToggleReady,
  onHostSelectDeck,
  onGuestSelectDeck,
  onOpenDeckBuilder,
  onRetryJoin,
  onLeaveRoom,
}) => {
  const t = getDict(locale);
  const [copiedType, setCopiedType] = useState<'none' | 'code' | 'link'>('none');

  const deckOptions = useMemo(() => {
    const presets = CLASS_DECK_PRESETS.map((p) => ({
      id: p.id,
      name: pickText(p.name, locale),
      cardIds: p.cardIds,
    }));
    const customs = customDecks
      .filter((d) => validateDeckCardIds(d.cardIds).valid)
      .map((d) => ({
        id: d.id,
        name: `★ ${d.name} (${d.cardIds.length})`,
        cardIds: d.cardIds,
      }));
    return [...presets, ...customs];
  }, [customDecks, locale]);

  const isPt = locale === 'pt-BR';
  const myReady = role === 'host' ? lobby.hostReady : lobby.guestReady;
  const readyCount = (lobby.hostReady ? 1 : 0) + (lobby.guestConnected && lobby.guestReady ? 1 : 0);
  const bothReady = lobby.guestConnected && lobby.hostReady && lobby.guestReady;

  const hostChar = getCharacterById(lobby.hostCharacterId);
  const guestChar = getCharacterById(lobby.guestCharacterId);

  const modeLabel =
    lobby.deckPlayMode === 'random_all' ? t.setup.modeRandomAll : t.setup.modeDecks;

  const canClickReady =
    !startingDuel &&
    ((role === 'host' && (p2pStatus === 'waiting' || p2pStatus === 'connected')) ||
      (role === 'guest' && p2pStatus === 'connected' && lobby.guestConnected));

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!lobby.roomCode) return;
    const text = kind === 'code' ? lobby.roomCode : buildInviteUrl(lobby.roomCode);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType('none'), 2000);
    } catch {
      /* clipboard fallback ignored */
    }
  };

  const formatErrorMessage = (err: string): string => {
    if (err === 'peer-unavailable') {
      return isPt
        ? 'Sala não encontrada. Verifique o código e confirme se o anfitrião já abriu a sala.'
        : 'Room not found. Check the code and make sure the host has opened the room.';
    }
    if (err === 'INVALID_CODE') {
      return isPt
        ? 'Código inválido. Use o formato DQ-XXXX.'
        : 'Invalid code. Use the DQ-XXXX format.';
    }
    if (err === 'HOST_LEFT') {
      return isPt
        ? 'O anfitrião fechou a sala de espera.'
        : 'The host closed the waiting room.';
    }
    if (err === 'CONNECTION_TIMEOUT' || err === 'HANDSHAKE_TIMEOUT') {
      return isPt
        ? 'Tempo esgotado ao conectar. Confirme se o anfitrião está com a sala aberta e tente novamente.'
        : 'Connection timed out. Make sure the host room is open and try again.';
    }
    if (err === 'ICE_FAILED') {
      return isPt
        ? 'Falha de rede P2P (NAT/Firewall). Tente novamente ou troque de rede.'
        : 'P2P network traversal failed (NAT/Firewall). Try again or switch networks.';
    }
    if (err === 'network' || err === 'server-error' || err === 'socket-error') {
      return isPt
        ? 'Servidor de sinalização P2P indisponível no momento. Tente novamente em instantes.'
        : 'P2P signaling server temporarily unavailable. Please try again in a moment.';
    }
    return `${t.p2p.connectionError} (${err})`;
  };

  const statusHeadline = (() => {
    if (startingDuel || bothReady) {
      return isPt
        ? 'Ambos prontos! Iniciando o duelo...'
        : 'Both players ready! Starting the duel...';
    }
    if (p2pStatus === 'error') {
      return role === 'guest'
        ? isPt
          ? `Não foi possível entrar na sala ${lobby.roomCode} como Desafiante.`
          : `Could not join room ${lobby.roomCode} as Challenger.`
        : isPt
          ? 'Erro ao manter a sala aberta na rede P2P.'
          : 'Error keeping the room open on the P2P network.';
    }
    if (p2pStatus === 'closed') {
      return role === 'guest'
        ? isPt
          ? 'Conexão com o Anfitrião encerrada.'
          : 'Connection to the Host was closed.'
        : isPt
          ? 'Conexão encerrada.'
          : 'Connection closed.';
    }
    if (role === 'guest') {
      if (p2pStatus === 'connecting') {
        return isPt
          ? `Conectando à sala ${lobby.roomCode} como Desafiante (Pretas)...`
          : `Connecting to room ${lobby.roomCode} as Challenger (Black)...`;
      }
      if (!lobby.guestConnected) {
        return isPt
          ? 'Conectado! Recebendo regras e estado da sala do Anfitrião...'
          : 'Connected! Receiving rules and lobby state from the Host...';
      }
      return isPt
        ? 'Você entrou como Desafiante (Pretas)! Ambos devem clicar em ESTOU PRONTO para começar.'
        : 'Joined as Challenger (Black)! Both players must click READY to start.';
    }
    // Host status messages
    if (p2pStatus === 'creating') {
      return isPt
        ? 'Abrindo sala como Anfitrião (Brancas) na rede P2P...'
        : 'Opening room as Host (White) on the P2P network...';
    }
    if (p2pStatus === 'waiting' || !lobby.guestConnected) {
      return isPt
        ? 'Sala aberta! Passe o código abaixo ao seu amigo e aguarde o Desafiante entrar.'
        : 'Room open! Share the code below with your friend and wait for the Challenger to join.';
    }
    if (p2pStatus === 'connected') {
      return isPt
        ? 'Desafiante na sala! Ambos devem clicar em ESTOU PRONTO para começar.'
        : 'Challenger joined! Both players must click READY to start.';
    }
    return isPt ? 'Aguardando conexão...' : 'Waiting for connection...';
  })();

  return (
    <main
      data-testid="waiting-room"
      className="relative h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-[#08080A] text-[#F4EFE6] flex flex-col justify-between"
    >
      {/* Dimmed Cathedral Backdrop */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={TITLE_KEY_ART_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center scale-[1.06] opacity-25"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 30%, rgba(28,22,16,0.65) 0%, rgba(8,8,10,0.96) 72%)',
          }}
        />
      </div>

      {/* Top Bar */}
      <header className="relative z-20 flex items-center justify-between px-4 sm:px-6 py-2.5 border-b border-[#D4AF37]/30 bg-[#08080A]/90">
        <div className="flex items-center gap-2.5">
          <DarkQueenCrownLogo className="w-7 h-7 shrink-0" />
          <span className="font-display text-sm sm:text-base font-bold tracking-[0.14em] text-[#E8C96B] uppercase">
            {t.appName}
          </span>
          <span className="text-[#4B4754]" aria-hidden="true">|</span>
          <span className="font-display text-xs sm:text-sm uppercase tracking-widest text-[#DED8CC]">
            {isPt ? 'Sala de Espera' : 'Waiting Room'}
          </span>
          <span
            data-testid="waiting-room-role-badge"
            className={`hidden sm:inline-block px-2 py-0.5 text-[10px] font-display font-bold uppercase tracking-wider rounded-[2px] border ${
              role === 'host'
                ? 'bg-[#211B11] border-[#E8C96B]/60 text-[#F6DE8D]'
                : 'bg-[#241216] border-[#E59898]/60 text-[#F3B4B4]'
            }`}
          >
            {role === 'host'
              ? isPt
                ? 'Anfitrião · Brancas'
                : 'Host · White'
              : isPt
                ? 'Desafiante · Pretas'
                : 'Challenger · Black'}
          </span>
        </div>

        <button
          type="button"
          data-testid="leave-waiting-room"
          onClick={onLeaveRoom}
          className="px-3.5 py-1.5 min-h-[36px] bg-[#201013] hover:bg-[#31161A] border border-[#C23B3B]/60 text-xs font-display font-semibold uppercase tracking-wider text-[#F09A9A] rounded-[3px] cursor-pointer"
        >
          {isPt ? 'Sair da Sala' : 'Leave Room'}
        </button>
      </header>

      {/* Center Waiting Room Stage (internally scrollable on mobile/tablet so Ready CTA never clips) */}
      <div className="relative z-20 flex-1 overflow-y-auto w-full px-3.5 sm:px-4 py-3 sm:py-4">
        <div className="min-h-full flex flex-col items-center justify-center gap-3.5 sm:gap-4 max-w-[820px] w-full mx-auto animate-modal-in">
        {/* Room Code & Share Strip */}
        <section className="w-full p-4 bg-gradient-to-b from-[#15131B]/95 to-[#0C0B10]/95 border border-[#D4AF37]/55 rounded-[5px] shadow-[0_18px_48px_rgba(0,0,0,0.8)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-display uppercase tracking-[0.18em] text-[#B8B2A6]">
                {t.p2p.roomCodeLabel} · {modeLabel}
              </div>
              <div
                data-testid="waiting-room-code"
                className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.22em] text-[#F6DE8D] mt-0.5"
              >
                {lobby.roomCode || 'DQ-....'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {role === 'host' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleCopy('code')}
                    className="px-3.5 py-2 min-h-[38px] bg-[#181620] hover:bg-[#23202E] border border-[#D4AF37]/50 text-[#F4EFE6] font-display text-xs font-semibold uppercase tracking-wider rounded-[3px] cursor-pointer"
                  >
                    {copiedType === 'code' ? t.p2p.copied : t.p2p.copyCode}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy('link')}
                    className="px-3.5 py-2 min-h-[38px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-xs font-bold uppercase tracking-wider rounded-[3px] cursor-pointer"
                  >
                    {copiedType === 'link' ? t.p2p.copied : t.p2p.copyInvite}
                  </button>
                </>
              ) : (
                (p2pStatus === 'error' || p2pStatus === 'closed') &&
                onRetryJoin && (
                  <button
                    type="button"
                    data-testid="retry-join-btn"
                    onClick={onRetryJoin}
                    className="px-3.5 py-2 min-h-[38px] bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] font-display text-xs font-bold uppercase tracking-wider rounded-[3px] cursor-pointer"
                  >
                    {isPt ? 'Tentar Novamente' : 'Retry Connection'}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#D4AF37]/20 flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                bothReady
                  ? 'bg-[#6EE7B7]'
                  : p2pStatus === 'connected'
                    ? 'bg-[#E8C96B]'
                    : p2pStatus === 'waiting'
                      ? 'bg-[#D4AF37] animate-pulse'
                      : p2pStatus === 'error' || p2pStatus === 'closed'
                        ? 'bg-[#E05252]'
                        : 'bg-[#9E978E] animate-pulse'
              }`}
              aria-hidden="true"
            />
            <span className="text-[#DED8CC]">{statusHeadline}</span>
          </div>
        </section>

        {/* Two Player Altar Slots (Host White vs Guest Black) */}
        <section className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Host Slot (White) */}
          <div
            data-testid="lobby-host-card"
            className={`relative p-4 rounded-[5px] border transition-all bg-gradient-to-b from-[#16141D]/95 to-[#0B0A0F]/95 ${
              lobby.hostReady
                ? 'border-[#6EE7B7]/80 shadow-[0_0_24px_rgba(110,231,183,0.16)]'
                : 'border-[#D4AF37]/45'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <div className="relative w-16 h-16 rounded-[4px] overflow-hidden border border-[#D4AF37]/60 bg-[#0A090E] shrink-0">
                <img
                  src={hostChar.imageUrl}
                  alt={lobby.hostName}
                  className="w-full h-full object-cover object-top scale-[1.08]"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-display uppercase tracking-widest text-[#E8C96B]">
                  {isPt ? 'Brancas · Anfitrião' : 'White · Host'}
                  {role === 'host' ? (isPt ? ' (Você)' : ' (You)') : ''}
                </div>
                <div className="font-display text-lg font-bold tracking-wider uppercase text-[#F4EFE6] truncate">
                  {role === 'guest' && !lobby.guestConnected
                    ? isPt
                      ? 'Conectando...'
                      : 'Connecting...'
                    : lobby.hostName}
                </div>
                <div className="text-[11px] text-[#A29BA8] truncate">
                  {lobby.deckPlayMode === 'random_all'
                    ? isPt
                      ? 'Todas as 54 cartas'
                      : 'All 54 cards'
                    : lobby.hostDeckName}
                </div>
              </div>
            </div>

            {role === 'host' && lobby.deckPlayMode === 'decks' && onHostSelectDeck && (
              <div className="mt-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-display uppercase tracking-wider text-[#B8B2A6]">
                    {isPt ? 'Seu Baralho (30–54)' : 'Your Deck (30–54)'}
                  </span>
                  {onOpenDeckBuilder && (
                    <button
                      type="button"
                      onClick={onOpenDeckBuilder}
                      className="text-[10px] font-display font-semibold uppercase text-[#F6DE8D] hover:underline cursor-pointer"
                    >
                      + {isPt ? 'Montar' : 'Build'}
                    </button>
                  )}
                </div>
                <select
                  data-testid="host-waiting-deck-select"
                  disabled={startingDuel}
                  value={deckOptions.find((d) => d.name === lobby.hostDeckName)?.id ?? deckOptions[0]?.id ?? ''}
                  onChange={(e) => {
                    const found = deckOptions.find((d) => d.id === e.target.value);
                    if (!found) return;
                    onHostSelectDeck({
                      deckId: found.id,
                      deckName: found.name,
                      deckIds: [...found.cardIds],
                    });
                  }}
                  className="w-full px-2.5 py-1.5 min-h-[34px] bg-[#09090D] border border-[#D4AF37]/45 rounded-[3px] text-[11px] text-[#F4EFE6] disabled:opacity-50"
                >
                  {deckOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-3 pt-2.5 border-t border-[#D4AF37]/20 flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider text-[#9E978E]">
                {isPt ? 'Status' : 'Status'}
              </span>
              <span
                className={`px-2.5 py-0.5 text-[11px] font-display font-bold uppercase tracking-wider rounded-[2px] border ${
                  lobby.hostReady
                    ? 'bg-[#0F241B] border-[#6EE7B7]/70 text-[#A7F3D0]'
                    : 'bg-[#1A1710] border-[#D4AF37]/40 text-[#E8C96B]'
                }`}
              >
                {lobby.hostReady
                  ? isPt
                    ? '✓ PRONTO'
                    : '✓ READY'
                  : isPt
                    ? 'Aguardando OK'
                    : 'Not Ready'}
              </span>
            </div>
          </div>

          {/* Guest Slot (Black) */}
          <div
            data-testid="lobby-guest-card"
            className={`relative p-4 rounded-[5px] border transition-all bg-gradient-to-b from-[#16141D]/95 to-[#0B0A0F]/95 ${
              !lobby.guestConnected
                ? 'border-dashed border-[#D4AF37]/35'
                : lobby.guestReady
                  ? 'border-[#6EE7B7]/80 shadow-[0_0_24px_rgba(110,231,183,0.16)]'
                  : 'border-[#D4AF37]/45'
            }`}
          >
            {lobby.guestConnected ? (
              <>
                <div className="flex items-center gap-3.5">
                  <div className="relative w-16 h-16 rounded-[4px] overflow-hidden border border-[#D4AF37]/60 bg-[#0A090E] shrink-0">
                    <img
                      src={guestChar.imageUrl}
                      alt={lobby.guestName}
                      className="w-full h-full object-cover object-top scale-[1.08]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-display uppercase tracking-widest text-[#E59898]">
                      {isPt ? 'Pretas · Desafiante' : 'Black · Challenger'}
                      {role === 'guest' ? (isPt ? ' (Você)' : ' (You)') : ''}
                    </div>
                    <div className="font-display text-lg font-bold tracking-wider uppercase text-[#F4EFE6] truncate">
                      {lobby.guestName}
                    </div>
                    <div className="text-[11px] text-[#A29BA8] truncate">
                      {lobby.deckPlayMode === 'random_all'
                        ? isPt
                          ? 'Todas as 54 cartas (Aleatório)'
                          : 'All 54 cards (Random)'
                        : lobby.guestDeckName || deckOptions[0]?.name}
                    </div>
                  </div>
                </div>

                {/* Only when the Host created a "Com Baralhos" room may the Guest pick/build their deck inside the Waiting Room */}
                {role === 'guest' && lobby.deckPlayMode === 'decks' && (
                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-display uppercase tracking-wider text-[#B8B2A6]">
                        {isPt ? 'Seu Baralho (30–54)' : 'Your Deck (30–54)'}
                      </span>
                      {onOpenDeckBuilder && (
                        <button
                          type="button"
                          onClick={onOpenDeckBuilder}
                          className="text-[10px] font-display font-semibold uppercase text-[#F6DE8D] hover:underline cursor-pointer"
                        >
                          + {isPt ? 'Montar' : 'Build'}
                        </button>
                      )}
                    </div>
                    <select
                      data-testid="guest-waiting-deck-select"
                      disabled={startingDuel}
                      value={lobby.guestDeckId || deckOptions[0]?.id || ''}
                      onChange={(e) => {
                        const found = deckOptions.find((d) => d.id === e.target.value);
                        if (!found) return;
                        onGuestSelectDeck({
                          deckId: found.id,
                          deckName: found.name,
                          deckIds: [...found.cardIds],
                        });
                      }}
                      className="w-full px-2.5 py-1.5 min-h-[34px] bg-[#09090D] border border-[#D4AF37]/45 rounded-[3px] text-[11px] text-[#F4EFE6] disabled:opacity-50"
                    >
                      {deckOptions.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="mt-3 pt-2.5 border-t border-[#D4AF37]/20 flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-wider text-[#9E978E]">
                    {isPt ? 'Status' : 'Status'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 text-[11px] font-display font-bold uppercase tracking-wider rounded-[2px] border ${
                      lobby.guestReady
                        ? 'bg-[#0F241B] border-[#6EE7B7]/70 text-[#A7F3D0]'
                        : 'bg-[#1A1710] border-[#D4AF37]/40 text-[#E8C96B]'
                    }`}
                  >
                    {lobby.guestReady
                      ? isPt
                        ? '✓ PRONTO'
                        : '✓ READY'
                      : isPt
                        ? 'Aguardando OK'
                        : 'Not Ready'}
                  </span>
                </div>
              </>
            ) : (
              <div className="h-full min-h-[112px] flex flex-col items-center justify-center text-center gap-1.5 py-2">
                <div className="text-[10px] font-display uppercase tracking-widest text-[#E59898]">
                  {isPt ? 'Pretas · Desafiante' : 'Black · Challenger'}
                  {role === 'guest' ? (isPt ? ' (Você)' : ' (You)') : ''}
                </div>
                <div className="font-display text-sm font-semibold text-[#C8C2B6]">
                  {role === 'guest'
                    ? p2pStatus === 'error' || p2pStatus === 'closed'
                      ? isPt
                        ? `${lobby.guestName} · Desconectado`
                        : `${lobby.guestName} · Disconnected`
                      : isPt
                        ? `${lobby.guestName} · Entrando na sala...`
                        : `${lobby.guestName} · Entering room...`
                    : isPt
                      ? 'Aguardando desafiante entrar...'
                      : 'Waiting for challenger to join...'}
                </div>
                <div className="text-[11px] text-[#857F8D]">
                  {role === 'guest'
                    ? p2pStatus === 'error' || p2pStatus === 'closed'
                      ? isPt
                        ? 'Clique em "Tentar Novamente" ou verifique o código.'
                        : 'Click "Retry Connection" or verify the room code.'
                      : isPt
                        ? `Conectando ao anfitrião da sala ${lobby.roomCode}...`
                        : `Connecting to room ${lobby.roomCode} host...`
                    : isPt
                      ? `Envie o código ${lobby.roomCode} para seu amigo`
                      : `Send code ${lobby.roomCode} to your friend`}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Error Box if any */}
        {p2pError && (
          <div className="w-full p-3 bg-[#241013] border border-[#C23B3B] rounded-[4px] text-xs text-[#F09A9A] text-center">
            {formatErrorMessage(p2pError)}
          </div>
        )}

        {/* Ready Check Bar */}
        <section className="w-full flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 bg-[#121118]/95 border border-[#D4AF37]/40 rounded-[5px]">
          <div className="text-xs text-[#C8C2B6]">
            <span className="font-display uppercase tracking-wider text-[#E8C96B] font-bold">
              {isPt ? `Prontos: ${readyCount}/2` : `Ready: ${readyCount}/2`}
            </span>
            <span className="mx-2 text-[#4B4754]">·</span>
            <span>
              {bothReady
                ? isPt
                  ? 'Preparando o tabuleiro...'
                  : 'Preparing the board...'
                : !lobby.guestConnected
                  ? role === 'guest'
                    ? isPt
                      ? 'Conectando à sala de espera...'
                      : 'Connecting to waiting room...'
                    : isPt
                      ? 'Você já pode marcar Pronto enquanto aguarda.'
                      : 'You can mark Ready while waiting.'
                  : isPt
                    ? 'A partida começa quando os dois derem Pronto.'
                    : 'Match starts as soon as both players are Ready.'}
            </span>
          </div>

          <button
            type="button"
            data-testid="toggle-ready-btn"
            disabled={!canClickReady}
            onClick={onToggleReady}
            className={`w-full sm:w-auto px-6 py-2.5 min-h-[44px] font-display text-xs sm:text-sm font-bold uppercase tracking-[0.15em] rounded-[3px] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              myReady
                ? 'bg-[#13291F] hover:bg-[#193629] border border-[#6EE7B7] text-[#A7F3D0]'
                : 'bg-[#D4AF37] hover:bg-[#E8C96B] text-[#08080A] shadow-[0_6px_22px_rgba(212,175,55,0.3)]'
            }`}
          >
            {startingDuel
              ? isPt
                ? 'Iniciando...'
                : 'Starting...'
              : myReady
                ? isPt
                  ? '✓ Pronto (Cancelar)'
                  : '✓ Ready (Cancel)'
                : isPt
                  ? '✓ Estou Pronto'
                  : '✓ Ready Up'}
          </button>
        </section>

        {/* Live P2P Diagnostic Logs (auto-opens on error, copyable for troubleshooting) */}
        <P2PLogPanel
          locale={locale}
          role={role}
          roomCode={lobby.roomCode}
          p2pStatus={p2pStatus}
        />
        </div>
      </div>

      {/* Footer note */}
      <footer className="relative z-20 px-4 py-2 text-center text-[11px] text-[#857F8D]">
        {t.p2p.syncNote}
      </footer>
    </main>
  );
};
