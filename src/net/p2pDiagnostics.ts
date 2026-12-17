/**
 * Structured P2P Diagnostic Logger for DARK QUEEN.
 * Records every connection, signaling, ICE/NAT, handshake, lobby, and in-game sync event
 * so players can immediately see (and copy) what went wrong if a match fails to connect or sync.
 */

export type P2PLogLevel = 'info' | 'ok' | 'warn' | 'error';

export type P2PLogCategory =
  | 'peer'
  | 'transport'
  | 'ice'
  | 'handshake'
  | 'lobby'
  | 'sync';

export interface P2PLogEntry {
  id: number;
  timestamp: string;
  level: P2PLogLevel;
  category: P2PLogCategory;
  code: string;
  messagePt: string;
  messageEn: string;
  detail?: string;
}

const MAX_LOG_ENTRIES = 160;

function formatClock(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

/**
 * Returns a human-friendly diagnosis for the most common P2P failure codes.
 */
export function describeP2PFailure(
  code: string,
  locale: 'pt-BR' | 'en' = 'pt-BR',
): string {
  const isPt = locale === 'pt-BR';
  switch (code) {
    case 'INVALID_CODE':
      return isPt
        ? 'Código de sala inválido. Use o formato DQ-XXXX (ou cole o link de convite completo).'
        : 'Invalid room code. Use DQ-XXXX format (or paste the full invite link).';
    case 'peer-unavailable':
      return isPt
        ? 'Sala não encontrada no servidor PeerJS. Confirme se o Anfitrião já abriu a sala e se o código está idêntico.'
        : 'Room not found on PeerJS signaling server. Confirm the Host opened the room and the code matches.';
    case 'unavailable-id':
      return isPt
        ? 'Código já em uso na rede PeerJS. Tentando gerar outro código automaticamente.'
        : 'Room code already taken on PeerJS. Retrying with a fresh code.';
    case 'CONNECTION_TIMEOUT':
      return isPt
        ? 'Tempo esgotado (25s) sem abrir canal WebRTC. Geralmente causado por firewall, NAT restrito ou sala fechada.'
        : 'Timed out (25s) opening WebRTC channel. Usually caused by firewall, strict NAT, or closed room.';
    case 'HANDSHAKE_TIMEOUT':
      return isPt
        ? 'O canal abriu, mas o Anfitrião não respondeu ao handshake (lobby_state). Peça ao Anfitrião para recriar a sala.'
        : 'Channel opened, but Host did not answer handshake (lobby_state). Ask Host to recreate the room.';
    case 'ICE_FAILED':
      return isPt
        ? 'Falha na negociação ICE/NAT (WebRTC bloqueado por firewall, VPN, Brave Shields ou rede 4G restrita). No Brave, desative o Shields para este site ou permita WebRTC.'
        : 'ICE/NAT negotiation failed (WebRTC blocked by firewall, VPN, Brave Shields, or restrictive network). On Brave, lower Shields for this site.';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return isPt
        ? 'Falha ao falar com o servidor de sinalização PeerJS (0.peerjs.com). Verifique sua internet, VPN ou Brave Shields / AdBlock.'
        : 'Could not reach PeerJS signaling server (0.peerjs.com). Check your internet, VPN, or Brave Shields / AdBlock.';
    case 'HOST_LEFT':
      return isPt
        ? 'O Anfitrião fechou a sala de espera ou saiu da partida.'
        : 'The Host closed the waiting room or left the match.';
    case 'SEND_FAILED':
      return isPt
        ? 'Não foi possível enviar a ação ao adversário — o canal P2P não está aberto.'
        : 'Could not send action to opponent — P2P channel is not open.';
    case 'ACTION_REJECTED':
      return isPt
        ? 'Ação recebida não alterou o estado local (possível dessincronia ou pacote fora de turno).'
        : 'Received action did not change local state (possible desync or out-of-turn packet).';
    default:
      return isPt
        ? `Erro P2P inesperado (${code}). Copie os logs abaixo para diagnóstico.`
        : `Unexpected P2P error (${code}). Copy the logs below for diagnosis.`;
  }
}

export class P2PDiagnosticLogger {
  private entries: P2PLogEntry[] = [];
  private nextId = 1;
  private listeners = new Set<() => void>();

  public log(
    level: P2PLogLevel,
    category: P2PLogCategory,
    code: string,
    messagePt: string,
    messageEn: string,
    detail?: string,
  ): P2PLogEntry {
    const entry: P2PLogEntry = {
      id: this.nextId++,
      timestamp: formatClock(),
      level,
      category,
      code,
      messagePt,
      messageEn,
      detail,
    };
    this.entries = [...this.entries.slice(-(MAX_LOG_ENTRIES - 1)), entry];
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        /* ignore subscriber errors */
      }
    }
    return entry;
  }

  public getEntries(): P2PLogEntry[] {
    return this.entries;
  }

  public clear(): void {
    this.entries = [];
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        /* ignore */
      }
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public formatReport(
    locale: 'pt-BR' | 'en' = 'pt-BR',
    meta?: { role?: string | null; roomCode?: string; status?: string },
  ): string {
    const header = [
      '=== DARK QUEEN P2P DIAGNOSTIC LOG ===',
      `Role: ${meta?.role ?? 'none'} | Room: ${meta?.roomCode || '-'} | Status: ${meta?.status ?? '-'}`,
      `Generated: ${new Date().toISOString()} | Entries: ${this.entries.length}`,
      '-------------------------------------',
    ];
    const lines = this.entries.map((e) => {
      const msg = locale === 'pt-BR' ? e.messagePt : e.messageEn;
      const detailStr = e.detail ? ` | ${e.detail}` : '';
      return `[${e.timestamp}] [${e.level.toUpperCase()}] [${e.category}:${e.code}] ${msg}${detailStr}`;
    });
    return [...header, ...lines].join('\n');
  }
}

export const p2pDiagnostics = new P2PDiagnosticLogger();
