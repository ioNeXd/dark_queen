/**
 * Bespoke Woodcut / Gothic Engraving SVG Art System for DARK QUEEN.
 * - Shared SVG cross-hatching & etching <defs>
 * - Dark Queen Gothic Crown Emblem
 * - Standing Woodcut Chess Pieces (high-contrast Bone Ivory vs Rim-lit Obsidian + Gold)
 * - Status Overlays (Iron Maiden Cage, Aegis Gold Dome, War King Crown, Thorns, Consecrated Blade)
 * - Card Motif Engraving Illustrations for all 52 Tarot Cards
 */

import React from 'react';
import type { CardArtworkMotif, Piece, PieceType, PlayerColor } from '../game/types';

export const WoodcutSvgDefs: React.FC = React.memo(() => (
  <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
    <defs>
      <pattern id="dq-hatch-dark" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="#08080A" strokeWidth="1.2" opacity="0.55" />
      </pattern>
      <pattern id="dq-hatch-light" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="#F4EFE6" strokeWidth="0.9" opacity="0.28" />
      </pattern>
      <pattern id="dq-hatch-gold" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="5" stroke="#D4AF37" strokeWidth="0.9" opacity="0.32" />
      </pattern>
    </defs>
  </svg>
));
WoodcutSvgDefs.displayName = 'WoodcutSvgDefs';

export const DarkQueenCrownLogo: React.FC<{ className?: string }> = React.memo(({ className = 'w-12 h-12' }) => (
  <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
    {/* Halo moon */}
    <circle cx="40" cy="40" r="34" stroke="#D4AF37" strokeWidth="1" strokeDasharray="3 3" opacity="0.55" />
    <path d="M51 14 A19 19 0 1 0 51 42 A14 14 0 1 1 51 14 Z" fill="#D4AF37" opacity="0.28" />
    {/* Tall Gothic Queen Crown */}
    <path
      d="M16 56 L12 28 L27 40 L40 16 L53 40 L68 28 L64 56 Z"
      fill="#111116"
      stroke="#F4EFE6"
      strokeWidth="2.2"
      strokeLinejoin="miter"
    />
    <path d="M16 56 L12 28 L27 40 L40 16 L53 40 L68 28 L64 56 Z" fill="url(#dq-hatch-light)" />
    {/* Gold inner spires */}
    <path d="M20 53 L18 35 L29 44 L40 24 L51 44 L62 35 L60 53 Z" stroke="#D4AF37" strokeWidth="1.2" />
    {/* Crown base band */}
    <rect x="16" y="55" width="48" height="8" rx="1.5" fill="#18171F" stroke="#D4AF37" strokeWidth="1.6" />
    {/* Crimson blood jewel */}
    <polygon points="40,35 45,43 40,51 35,43" fill="#C23B3B" stroke="#F4EFE6" strokeWidth="1.2" />
    {/* Spire orbs */}
    <circle cx="40" cy="13" r="3" fill="#D4AF37" />
    <circle cx="12" cy="25" r="2.3" fill="#F4EFE6" />
    <circle cx="68" cy="25" r="2.3" fill="#F4EFE6" />
  </svg>
));
DarkQueenCrownLogo.displayName = 'DarkQueenCrownLogo';

interface PieceSvgProps {
  type: PieceType;
  color: PlayerColor;
  piece?: Piece;
  className?: string;
}

export const WoodcutChessPiece: React.FC<PieceSvgProps> = React.memo(({
  type,
  color,
  piece,
  className = 'w-full h-full',
}) => {
  const isWhite = color === 'white';
  const bodyFill = isWhite ? '#F4EFE6' : '#13131A';
  const strokeMain = isWhite ? '#09090D' : '#EFE7D6';
  const accentStroke = isWhite ? '#8A6D22' : '#D4AF37';
  const hatchFill = isWhite ? 'url(#dq-hatch-dark)' : 'url(#dq-hatch-light)';

  const renderSilhouette = () => {
    switch (type) {
      case 'pawn':
        return (
          <>
            <path
              d="M21 57 L43 57 L40 49 L36 45 L35 33 C39 30 40 23 36 19 C33 16 31 16 28 19 C24 23 25 30 29 33 L28 45 L24 49 Z"
              fill={bodyFill}
              stroke={strokeMain}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M24 57 L40 57 L36 45 L35 33 L29 33 L28 45 Z"
              fill={hatchFill}
            />
            <circle cx="32" cy="23" r="6.8" fill={bodyFill} stroke={strokeMain} strokeWidth="2.3" />
            <line x1="25" y1="34" x2="39" y2="34" stroke={accentStroke} strokeWidth="2" />
            <rect x="18" y="54" width="28" height="5" rx="1.5" fill={bodyFill} stroke={strokeMain} strokeWidth="2.2" />
          </>
        );
      case 'rook':
        return (
          <>
            <path
              d="M17 57 L47 57 L44 49 L41 46 L40 26 L45 22 L45 13 L39 13 L39 18 L35 18 L35 13 L29 13 L29 18 L25 18 L25 13 L19 13 L19 22 L24 26 L23 46 L20 49 Z"
              fill={bodyFill}
              stroke={strokeMain}
              strokeWidth="2.4"
              strokeLinejoin="miter"
            />
            <path d="M23 27 L40 27 L41 47 L23 47 Z" fill={hatchFill} />
            <line x1="23" y1="26" x2="41" y2="26" stroke={accentStroke} strokeWidth="2" />
            <path d="M29 45 L29 35 A3 3 0 0 1 35 35 L35 45" fill={isWhite ? '#16151C' : '#D4AF37'} opacity="0.85" />
            <rect x="15" y="54" width="34" height="5" rx="1.5" fill={bodyFill} stroke={strokeMain} strokeWidth="2.2" />
          </>
        );
      case 'knight':
        return (
          <>
            <path
              d="M18 57 L47 57 L44 48 C46 39 47 26 42 18 C39 13 33 11 28 11 L26 7 L23 14 C19 17 15 24 14 30 L21 33 L27 29 C25 36 22 42 19 48 Z"
              fill={bodyFill}
              stroke={strokeMain}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M26 29 C32 28 38 35 42 48 L22 48 Z" fill={hatchFill} />
            {/* Gothic horse mane & eye */}
            <path d="M35 15 C41 21 43 32 41 44" stroke={accentStroke} strokeWidth="2" fill="none" />
            <circle cx="24" cy="21" r="2.1" fill={isWhite ? '#09090D' : '#D4AF37'} />
            <rect x="16" y="54" width="33" height="5" rx="1.5" fill={bodyFill} stroke={strokeMain} strokeWidth="2.2" />
          </>
        );
      case 'bishop':
        return (
          <>
            <path
              d="M18 57 L46 57 L43 49 L38 44 L37 35 C42 30 43 22 38 16 L32 10 L26 16 C21 22 22 30 27 35 L26 44 L21 49 Z"
              fill={bodyFill}
              stroke={strokeMain}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M26 35 L38 35 L39 49 L25 49 Z" fill={hatchFill} />
            {/* Mitre slash & finial */}
            <circle cx="32" cy="8" r="2.7" fill={accentStroke} stroke={strokeMain} strokeWidth="1.5" />
            <line x1="27" y1="22" x2="36" y2="17" stroke={accentStroke} strokeWidth="2.2" />
            <line x1="32" y1="22" x2="32" y2="31" stroke={accentStroke} strokeWidth="1.8" />
            <line x1="28" y1="26" x2="36" y2="26" stroke={accentStroke} strokeWidth="1.8" />
            <rect x="16" y="54" width="32" height="5" rx="1.5" fill={bodyFill} stroke={strokeMain} strokeWidth="2.2" />
          </>
        );
      case 'queen':
        return (
          <>
            <path
              d="M16 57 L48 57 L45 48 L42 42 L51 19 L40 29 L32 13 L24 29 L13 19 L22 42 L19 48 Z"
              fill={bodyFill}
              stroke={strokeMain}
              strokeWidth="2.4"
              strokeLinejoin="miter"
            />
            <path d="M22 42 L42 42 L45 52 L19 52 Z" fill={hatchFill} />
            <circle cx="32" cy="10" r="2.8" fill={accentStroke} stroke={strokeMain} strokeWidth="1.5" />
            <circle cx="13" cy="16" r="2.2" fill={accentStroke} stroke={strokeMain} strokeWidth="1.4" />
            <circle cx="51" cy="16" r="2.2" fill={accentStroke} stroke={strokeMain} strokeWidth="1.4" />
            <polygon points="32,26 36,33 32,40 28,33" fill="#C23B3B" stroke={strokeMain} strokeWidth="1.3" />
            <rect x="14" y="54" width="36" height="5" rx="1.5" fill={bodyFill} stroke={strokeMain} strokeWidth="2.2" />
          </>
        );
      case 'king':
        return (
          <>
            {/* Cross atop crown */}
            <path d="M32 4 L32 16 M27 9 L37 9" stroke={accentStroke} strokeWidth="2.8" strokeLinecap="square" />
            <path
              d="M16 57 L48 57 L45 48 L43 41 C49 34 49 23 42 19 C38 17 35 19 32 22 C29 19 26 17 22 19 C15 23 15 34 21 41 L19 48 Z"
              fill={bodyFill}
              stroke={strokeMain}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M21 41 L43 41 L45 52 L19 52 Z" fill={hatchFill} />
            <line x1="21" y1="41" x2="43" y2="41" stroke={accentStroke} strokeWidth="2.2" />
            <path d="M32 22 L32 40" stroke={accentStroke} strokeWidth="1.8" />
            <rect x="14" y="54" width="36" height="5" rx="1.5" fill={bodyFill} stroke={strokeMain} strokeWidth="2.2" />
          </>
        );
    }
  };

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Ground ink shadow */}
      <ellipse cx="32" cy="59" rx="18" ry="4" fill="#050507" opacity="0.65" />

      {/* War King Sovereign Aura (King-as-Queen) */}
      {piece && piece.queenModeTurns > 0 && (
        <g>
          <circle cx="32" cy="34" r="26" fill="rgba(194,59,59,0.22)" stroke="#D4AF37" strokeWidth="2" strokeDasharray="4 2" />
          <path d="M12 18 L20 26 L32 8 L44 26 L52 18" stroke="#E8C96B" strokeWidth="2" fill="none" />
        </g>
      )}

      {/* Aegis Golden Cathedral Dome */}
      {piece && piece.shieldCharges > 0 && (
        <path
          d="M10 56 L10 30 A22 22 0 0 1 54 30 L54 56"
          fill="rgba(212,175,55,0.14)"
          stroke="#E8C96B"
          strokeWidth="2.2"
          strokeDasharray="5 2"
        />
      )}

      {/* Consecrated Blade Vigils Aura */}
      {piece && piece.consecratedTurns > 0 && (
        <polygon
          points="32,4 38,14 32,12 26,14"
          fill="#E8C96B"
          stroke="#09090D"
          strokeWidth="1"
        />
      )}

      {renderSilhouette()}

      {/* Thorns or Counter-Shackle Ring */}
      {piece && (piece.thornTurns > 0 || piece.counterShackleTurns > 0) && (
        <ellipse
          cx="32"
          cy="55"
          rx="21"
          ry="5.5"
          fill="none"
          stroke={piece.thornTurns > 0 ? '#E05252' : '#D4AF37'}
          strokeWidth="2"
          strokeDasharray="3 2"
        />
      )}

      {/* Iron Maiden Wrought-Iron Cage Overlay (NEVER ice!) */}
      {piece && piece.shackledTurns > 0 && (
        <g>
          <path
            d="M13 56 L13 24 C13 14 21 9 32 9 C43 9 51 14 51 24 L51 56 Z"
            fill="rgba(10,10,14,0.34)"
            stroke="#9CA3AF"
            strokeWidth="2.2"
          />
          <line x1="22" y1="12" x2="22" y2="56" stroke="#B8B2A6" strokeWidth="2" />
          <line x1="32" y1="9" x2="32" y2="56" stroke="#B8B2A6" strokeWidth="2" />
          <line x1="42" y1="12" x2="42" y2="56" stroke="#B8B2A6" strokeWidth="2" />
          <line x1="13" y1="30" x2="51" y2="30" stroke="#D4AF37" strokeWidth="2.2" />
          <line x1="13" y1="44" x2="51" y2="44" stroke="#9CA3AF" strokeWidth="2" />
          {/* Iron lock clasp */}
          <rect x="28" y="26" width="8" height="8" rx="1" fill="#18171F" stroke="#D4AF37" strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
});
WoodcutChessPiece.displayName = 'WoodcutChessPiece';

export const CardMotifIllustration: React.FC<{ motif: CardArtworkMotif; className?: string }> = React.memo(({
  motif,
  className = 'w-full h-full',
}) => {
  const gold = '#D4AF37';
  const bone = '#F4EFE6';
  const crimson = '#C23B3B';

  const renderMotif = () => {
    switch (motif) {
      case 'crown_blood':
      case 'vigil_crown':
      case 'emperor':
      case 'queen_waltz':
      case 'pale_queen':
        return (
          <g>
            <circle cx="40" cy="40" r="28" stroke={gold} strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
            <path d="M16 54 L14 28 L28 38 L40 16 L52 38 L66 28 L64 54 Z" fill="#14131A" stroke={bone} strokeWidth="2" />
            <polygon points="40,30 45,39 40,48 35,39" fill={crimson} stroke={gold} strokeWidth="1.2" />
            <path d="M18 57 L62 57" stroke={gold} strokeWidth="2" />
          </g>
        );
      case 'tower':
      case 'bell_absolution':
      case 'cathedral_aegis':
        return (
          <g>
            <path d="M26 62 L28 24 L40 12 L52 24 L54 62 Z" fill="#13131A" stroke={bone} strokeWidth="2" />
            <path d="M32 34 C32 27 48 27 48 34 L50 46 L30 46 Z" fill={gold} opacity="0.85" stroke="#09090D" strokeWidth="1.5" />
            <path d="M38 19 L46 28 L39 36" stroke={crimson} strokeWidth="2" fill="none" />
            <circle cx="40" cy="49" r="3" fill={bone} />
          </g>
        );
      case 'hanged_man':
      case 'reliquary_cage':
      case 'sigil_shackles':
        return (
          <g>
            <path d="M22 62 L22 24 C22 14 30 10 40 10 C50 10 58 14 58 24 L58 62 Z" fill="#121218" stroke={bone} strokeWidth="2" />
            <line x1="31" y1="12" x2="31" y2="62" stroke={gold} strokeWidth="1.8" />
            <line x1="40" y1="10" x2="40" y2="62" stroke={gold} strokeWidth="1.8" />
            <line x1="49" y1="12" x2="49" y2="62" stroke={gold} strokeWidth="1.8" />
            <line x1="20" y1="36" x2="60" y2="36" stroke={crimson} strokeWidth="2.2" />
            <rect x="35" y="31" width="10" height="10" fill="#0B0B0F" stroke={gold} strokeWidth="1.8" />
          </g>
        );
      case 'death':
      case 'strength':
      case 'vigil_blade':
      case 'justice':
      case 'crossbow':
        return (
          <g>
            <circle cx="40" cy="40" r="26" stroke={crimson} strokeWidth="1.2" opacity="0.6" />
            <path d="M40 10 L44 46 L40 52 L36 46 Z" fill={bone} stroke="#09090D" strokeWidth="1.4" />
            <path d="M26 46 L54 46" stroke={gold} strokeWidth="3" />
            <path d="M40 50 L40 66" stroke={gold} strokeWidth="3" />
            <path d="M20 24 C32 16 48 16 60 28" stroke={crimson} strokeWidth="2.2" fill="none" strokeDasharray="4 2" />
          </g>
        );
      case 'judgement':
      case 'bone_legion':
      case 'empress':
      case 'fool':
      case 'ash_harvest':
      case 'fallen_breath':
      case 'ink_golem':
      case 'reliquary_sentinels':
        return (
          <g>
            {/* Gothic skull & rising candles */}
            <path d="M26 36 C26 22 54 22 54 36 C54 44 49 48 48 54 L32 54 C31 48 26 44 26 36 Z" fill={bone} stroke="#09090D" strokeWidth="2" />
            <circle cx="34" cy="36" r="4" fill="#09090D" />
            <circle cx="46" cy="36" r="4" fill="#09090D" />
            <path d="M38 44 L40 40 L42 44 Z" fill="#09090D" />
            <line x1="35" y1="54" x2="35" y2="60" stroke={bone} strokeWidth="2" />
            <line x1="40" y1="54" x2="40" y2="60" stroke={bone} strokeWidth="2" />
            <line x1="45" y1="54" x2="45" y2="60" stroke={bone} strokeWidth="2" />
            <path d="M16 62 L16 42 M64 62 L64 42" stroke={gold} strokeWidth="2.5" />
            <polygon points="16,32 19,40 13,40" fill={gold} />
            <polygon points="64,32 67,40 61,40" fill={gold} />
          </g>
        );
      case 'chalice':
      case 'blood_tribute':
      case 'crimson_tithe':
      case 'blood_cathedral':
      case 'vampire':
      case 'devil':
        return (
          <g>
            <path d="M22 18 L58 18 C56 36 48 44 40 44 C32 44 24 36 22 18 Z" fill="#14131A" stroke={gold} strokeWidth="2.2" />
            <path d="M26 23 L54 23 C52 34 46 39 40 39 C34 39 28 34 26 23 Z" fill={crimson} />
            <line x1="40" y1="44" x2="40" y2="60" stroke={gold} strokeWidth="3" />
            <path d="M28 62 L52 62" stroke={gold} strokeWidth="3" />
            <circle cx="40" cy="11" r="3" fill={crimson} />
          </g>
        );
      case 'moon':
      case 'sun':
      case 'star':
      case 'world':
      case 'temperance':
      case 'vigil_hourglass':
      case 'siphon':
        return (
          <g>
            <circle cx="40" cy="40" r="24" stroke={gold} strokeWidth="1.6" />
            <circle cx="40" cy="40" r="15" stroke={bone} strokeWidth="1.2" strokeDasharray="3 3" />
            <polygon points="40,10 45,35 70,40 45,45 40,70 35,45 10,40 35,35" fill={gold} opacity="0.85" />
            <circle cx="40" cy="40" r="6" fill="#09090D" stroke={bone} strokeWidth="1.5" />
          </g>
        );
      case 'chariot':
      case 'horse_pale':
      case 'crypt_steed':
      case 'squire':
        return (
          <g>
            <path
              d="M24 60 L54 60 L50 48 C52 36 52 24 44 16 C40 12 34 11 29 14 L24 26 L32 30 C28 38 25 46 24 60 Z"
              fill="#15141C"
              stroke={bone}
              strokeWidth="2.2"
            />
            <path d="M40 16 C47 22 49 34 46 48" stroke={gold} strokeWidth="2" fill="none" />
            <circle cx="33" cy="22" r="2.2" fill={crimson} />
          </g>
        );
      case 'ash_pact':
        return (
          <g>
            <rect x="20" y="18" width="28" height="40" rx="2" fill="#14131A" stroke={crimson} strokeWidth="2" transform="rotate(-10 34 38)" />
            <rect x="32" y="20" width="28" height="40" rx="2" fill="#181620" stroke={gold} strokeWidth="2" transform="rotate(8 46 40)" />
            <path d="M36 52 C36 40 44 34 40 22 C49 32 50 44 44 54 Z" fill={crimson} stroke={gold} strokeWidth="1.2" />
            <circle cx="41" cy="44" r="3" fill={bone} />
          </g>
        );
      case 'clairvoyant_eye':
        return (
          <g>
            <circle cx="40" cy="40" r="28" stroke="#9DB5D8" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.7" />
            <path d="M14 40 C24 22 56 22 66 40 C56 58 24 58 14 40 Z" fill="#12141E" stroke={bone} strokeWidth="2.2" />
            <circle cx="40" cy="40" r="11" fill="#2A4469" stroke={gold} strokeWidth="1.8" />
            <circle cx="40" cy="40" r="5" fill="#09090D" />
            <circle cx="43" cy="37" r="2" fill={bone} />
          </g>
        );
      default:
        // Tarot Eye / Candle / Wheel / Hermit Lantern / Folio
        return (
          <g>
            <polygon points="40,12 62,40 40,68 18,40" fill="#13131A" stroke={gold} strokeWidth="1.8" />
            <path d="M20 40 C28 28 52 28 60 40 C52 52 28 52 20 40 Z" fill="#0A0A0E" stroke={bone} strokeWidth="1.8" />
            <circle cx="40" cy="40" r="7" fill={gold} />
            <circle cx="40" cy="40" r="3" fill="#09090D" />
          </g>
        );
    }
  };

  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      {renderMotif()}
    </svg>
  );
});
CardMotifIllustration.displayName = 'CardMotifIllustration';

export const DeckStackIcon: React.FC<{ className?: string }> = React.memo(({ className = 'w-12 h-14' }) => (
  <svg viewBox="0 0 64 76" fill="none" className={className} aria-hidden="true">
    {/* Bottom deck card */}
    <rect x="6" y="12" width="42" height="58" rx="4" fill="#121118" stroke="#6E5D36" strokeWidth="1.6" />
    {/* Middle deck card */}
    <rect x="11" y="8" width="42" height="58" rx="4" fill="#191722" stroke="#9B8140" strokeWidth="1.6" />
    {/* Top Tarot card back */}
    <rect x="16" y="4" width="42" height="58" rx="4" fill="#1E1A26" stroke="#D4AF37" strokeWidth="2" />
    <rect x="20" y="8" width="34" height="50" rx="2" fill="none" stroke="#D4AF37" strokeWidth="0.9" opacity="0.65" />
    <polygon points="37,18 46,33 37,48 28,33" fill="#2A1219" stroke="#D4AF37" strokeWidth="1.2" />
    <circle cx="37" cy="33" r="4" fill="#D4AF37" />
    <circle cx="37" cy="33" r="1.8" fill="#121118" />
  </svg>
));
DeckStackIcon.displayName = 'DeckStackIcon';

