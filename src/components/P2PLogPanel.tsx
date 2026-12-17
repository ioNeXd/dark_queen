/**
 * Collapsible P2P Connection & Sync Diagnostic Log Panel for DARK QUEEN.
 * Shows live timestamped PeerJS, ICE/NAT, Handshake, Lobby, and Action Sync events,
 * auto-highlights errors/warnings, and provides one-click Copy Logs for troubleshooting.
 */

import React, { useEffect, useRef, useState } from 'react';
import type { Locale } from '../game/types';
import { p2pDiagnostics, type P2PLogEntry } from '../net/p2pDiagnostics';

interface P2PLogPanelProps {
  locale: Locale;
  role: 'host' | 'guest' | null;
  roomCode: string;
  p2pStatus: string;
  defaultOpen?: boolean;
}

export const P2PLogPanel: React.FC<P2PLogPanelProps> = ({
  locale,
  role,
  roomCode,
  p2pStatus,
  defaultOpen = false,
}) => {
  const isPt = locale === 'pt-BR';
  const [entries, setEntries] = useState<P2PLogEntry[]>(() => p2pDiagnostics.getEntries());
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEntries(p2pDiagnostics.getEntries());
    return p2pDiagnostics.subscribe(() => {
      setEntries(p2pDiagnostics.getEntries());
    });
  }, []);

  // Auto-open on error so players immediately see what failed
  useEffect(() => {
    if (p2pStatus === 'error') {
      setOpen(true);
    }
  }, [p2pStatus]);

  // Auto-scroll to latest log entry when open
  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [entries, open]);

  const errorCount = entries.filter((e) => e.level === 'error').length;
  const warnCount = entries.filter((e) => e.level === 'warn').length;

  const handleCopyLogs = async () => {
    const report = p2pDiagnostics.formatReport(locale, {
      role,
      roomCode,
      status: p2pStatus,
    });
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard fallback ignored */
    }
  };

  const levelBadgeClass = (level: P2PLogEntry['level']): string => {
    switch (level) {
      case 'ok':
        return 'text-[#6EE7B7]';
      case 'warn':
        return 'text-[#F6DE8D]';
      case 'error':
        return 'text-[#FF7A7A] font-semibold';
      default:
        return 'text-[#B8B2A6]';
    }
  };

  return (
    <section
      data-testid="p2p-log-panel"
      className="w-full bg-[#0D0C12]/95 border border-[#D4AF37]/35 rounded-[4px] overflow-hidden"
    >
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#13121A] border-b border-[#D4AF37]/20">
        <button
          type="button"
          data-testid="toggle-p2p-logs"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-[11px] font-display uppercase tracking-wider text-[#DED8CC] hover:text-[#F6DE8D] cursor-pointer"
        >
          <span>{open ? '▾' : '▸'}</span>
          <span>{isPt ? 'Logs de Conexão P2P' : 'P2P Connection Logs'}</span>
          <span className="font-mono text-[10px] text-[#8E8898]">({entries.length})</span>
          {errorCount > 0 && (
            <span className="px-1.5 py-0.2 bg-[#3A1216] border border-[#E05252] text-[#FF9B9B] rounded-[2px] text-[9px] font-mono">
              {errorCount} {isPt ? 'erro(s)' : 'err'}
            </span>
          )}
          {warnCount > 0 && errorCount === 0 && (
            <span className="px-1.5 py-0.2 bg-[#2B2210] border border-[#D4AF37]/60 text-[#F6DE8D] rounded-[2px] text-[9px] font-mono">
              {warnCount} {isPt ? 'aviso(s)' : 'warn'}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="copy-p2p-logs"
            onClick={handleCopyLogs}
            className="px-2 py-0.5 bg-[#191722] hover:bg-[#242130] border border-[#D4AF37]/40 text-[10px] font-display uppercase tracking-wider text-[#E8C96B] rounded-[2px] cursor-pointer"
          >
            {copied
              ? isPt
                ? 'Copiado!'
                : 'Copied!'
              : isPt
                ? 'Copiar Logs'
                : 'Copy Logs'}
          </button>
          <button
            type="button"
            onClick={() => p2pDiagnostics.clear()}
            className="px-2 py-0.5 bg-[#15141C] hover:bg-[#201E2B] border border-[#D4AF37]/25 text-[10px] font-display uppercase tracking-wider text-[#9E978E] rounded-[2px] cursor-pointer"
          >
            {isPt ? 'Limpar' : 'Clear'}
          </button>
        </div>
      </div>

      {open && (
        <div
          ref={listRef}
          data-testid="p2p-log-list"
          className="max-h-[140px] overflow-y-auto px-3 py-2 space-y-1 font-mono text-[10px] leading-relaxed bg-[#08080C]"
        >
          {entries.length === 0 ? (
            <div className="text-[#777180] italic">
              {isPt ? 'Nenhum evento P2P registrado ainda.' : 'No P2P events recorded yet.'}
            </div>
          ) : (
            entries.map((e) => (
              <div key={e.id} className="flex items-start gap-1.5 break-words">
                <span className="text-[#6E6976] shrink-0">[{e.timestamp}]</span>
                <span className="text-[#8F8999] uppercase shrink-0">[{e.category}]</span>
                <span className={levelBadgeClass(e.level)}>
                  {isPt ? e.messagePt : e.messageEn}
                  {e.detail ? (
                    <span className="text-[#787282] ml-1">({e.detail})</span>
                  ) : null}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
