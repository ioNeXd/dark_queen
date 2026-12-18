import React from 'react';

interface HighlightRule {
  pattern: RegExp;
  className: string;
}

const HIGHLIGHT_RULES: HighlightRule[] = [
  { pattern: /\b(Súbito|Sudden)\b/gi, className: 'text-[#f0c76e] font-semibold' },
  { pattern: /\b(Ritual|Rituais|Rituals)\b/gi, className: 'text-[#f0878e] font-semibold' },
  { pattern: /\b(Vigília|Vigílias|Vigil|Vigils)\b/gi, className: 'text-[#7db4f0] font-semibold' },
  { pattern: /\b(Presságio|Presságios|Omen|Omens)\b/gi, className: 'text-[#f0a25e] font-semibold' },
  { pattern: /\b(Dama de Ferro|Grilhões|Iron Maiden|shackled)\b/gi, className: 'text-[#cfa9f0] font-semibold' },
  { pattern: /\b(Égide|Aegis)\b/gi, className: 'text-[#73e2dc] font-semibold' },
  { pattern: /\b(Vela|Velas|Candle|Candles)\b/gi, className: 'text-[#f6cb75] font-semibold' },
  { pattern: /\b(Espinhos|Thorns|Sangue|[+-]?\d+\s*PV|[+-]?\d+\s*HP)\b/gi, className: 'text-[#f2747c] font-semibold' },
  { pattern: /\b([+-]?\d+\s*Mana|Mana)\b/gi, className: 'text-[#7cb8f7] font-semibold' },
  { pattern: /\b(Roque|Castling|Suprema\s*★?|Supreme\s*★?)\b/gi, className: 'text-[#ffe082] font-semibold' },
];

const COMBINED_REGEX = new RegExp(
  HIGHLIGHT_RULES.map((r) => `(${r.pattern.source})`).join('|'),
  'gi',
);

function getClassForToken(token: string): string | null {
  for (const rule of HIGHLIGHT_RULES) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(token)) {
      return rule.className;
    }
  }
  return null;
}

interface Props {
  text: string;
  className?: string;
}

/**
 * Reusable colored keyword text renderer for cards, tooltips, Glossary, and Tutorial.
 * Highlights Card Categories (Súbito/Ritual/Vigília/Presságio), Effects (Dama de Ferro/Égide/Vela),
 * Blood HP, and Mana consistently across the entire application.
 */
export const EffectRichText: React.FC<Props> = ({ text, className = '' }) => {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  COMBINED_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  let keyIdx = 0;
  while ((match = COMBINED_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const cls = getClassForToken(token);
    if (cls) {
      parts.push(
        <span key={keyIdx++} className={cls}>
          {token}
        </span>,
      );
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return <span className={className}>{parts}</span>;
};
