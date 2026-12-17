/**
 * 7-Scene Dynamic Gothic Backdrop Renderer for DARK QUEEN.
 * Transforms the entire chamber atmosphere for BOTH players whenever a Supreme ★ card
 * is played (synced deterministically through GameState.activeScene).
 */

import React from 'react';
import { SCENE_REGISTRY } from '../data/scenes';
import { pickText } from '../i18n';
import type { ActiveSceneState, Locale } from '../game/types';

interface SceneBackdropProps {
  activeScene: ActiveSceneState;
  locale: Locale;
  isBloodDecree: boolean;
}

const PARTICLE_SEEDS = [
  { left: '8%', delay: '0s', dur: '5.2s', size: 4 },
  { left: '19%', delay: '1.1s', dur: '6.4s', size: 3 },
  { left: '31%', delay: '2.3s', dur: '4.8s', size: 5 },
  { left: '46%', delay: '0.6s', dur: '5.9s', size: 3 },
  { left: '61%', delay: '1.8s', dur: '6.1s', size: 4 },
  { left: '74%', delay: '2.9s', dur: '5.0s', size: 5 },
  { left: '87%', delay: '0.4s', dur: '5.7s', size: 3 },
  { left: '94%', delay: '1.5s', dur: '6.6s', size: 4 },
];

export const SceneBackdrop: React.FC<SceneBackdropProps> = ({
  activeScene,
  locale,
  isBloodDecree,
}) => {
  const scene = SCENE_REGISTRY[activeScene.sceneId] ?? SCENE_REGISTRY.candle_hall;

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden transition-all duration-700 z-0"
      style={{ background: scene.bgGradient }}
      aria-hidden="true"
    >
      {/* Subtle woodcut cross-hatching atmosphere */}
      <div className="absolute inset-0 woodcut-hatch-subtle opacity-70" />

      {/* Gothic architectural arches & rose window silhouette */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-30 transition-opacity duration-700"
      >
        {/* Twin pointed cathedral arches */}
        <path
          d="M0 900 L0 320 C120 120 320 60 440 60 C560 60 720 160 720 340 C720 160 880 60 1000 60 C1120 60 1320 120 1440 320 L1440 900"
          fill="none"
          stroke={scene.accentColor}
          strokeWidth="1.5"
          opacity="0.45"
        />
        {/* Central Rose Window / Eclipse / Astrolabe */}
        <g
          className={scene.particleType === 'astrolabe_rings' ? 'origin-center animate-spin-slow' : ''}
          style={{ transformOrigin: '720px 210px' }}
        >
          <circle cx="720" cy="210" r="155" fill="none" stroke={scene.accentColor} strokeWidth="1.4" opacity="0.45" />
          <circle cx="720" cy="210" r="118" fill="none" stroke={scene.accentColor} strokeWidth="1" strokeDasharray="6 6" opacity="0.5" />
          <circle cx="720" cy="210" r="78" fill={scene.glowColor} stroke={scene.accentColor} strokeWidth="1.2" opacity="0.6" />
          {scene.id === 'lunar_shrine' && (
            <circle cx="745" cy="198" r="62" fill="#09090D" opacity="0.88" />
          )}
          {scene.id === 'golden_altar' && (
            <>
              <line x1="720" y1="30" x2="720" y2="390" stroke="#E8C96B" strokeWidth="1.2" opacity="0.5" />
              <line x1="540" y1="210" x2="900" y2="210" stroke="#E8C96B" strokeWidth="1.2" opacity="0.5" />
            </>
          )}
        </g>

        {/* Belfry Ruins hanging chains or Blood Cathedral crimson veins */}
        {(scene.id === 'belfry_ruins' || scene.id === 'lunar_shrine') && (
          <g stroke="#B8B2A6" strokeWidth="1.6" strokeDasharray="8 5" opacity="0.4">
            <line x1="290" y1="0" x2="290" y2="340" />
            <line x1="1150" y1="0" x2="1150" y2="360" />
          </g>
        )}
      </svg>

      {/* Ambient radial spotlight above the tabletop */}
      <div
        className="absolute inset-x-0 top-0 h-[55vh] transition-all duration-700"
        style={{
          background: `radial-gradient(ellipse at 50% 18%, ${scene.glowColor} 0%, transparent 70%)`,
        }}
      />

      {/* Crimson edge tint when Era 2 (O Decreto do Sangue) is active */}
      {isBloodDecree && (
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            boxShadow: 'inset 0 0 110px rgba(194, 59, 59, 0.28)',
          }}
        />
      )}

      {/* Subtle drifting particles (ash, candle sparks, crimson petals, gold motes) */}
      <div className="absolute inset-0 overflow-hidden">
        {PARTICLE_SEEDS.map((p, i) => (
          <span
            key={i}
            className="absolute bottom-6 rounded-full animate-float-ash"
            style={{
              left: p.left,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor:
                scene.particleType === 'crimson_petals'
                  ? '#C23B3B'
                  : scene.particleType === 'ashes' || scene.particleType === 'lunar_motes'
                    ? '#F4EFE6'
                    : scene.accentColor,
              animationDelay: p.delay,
              animationDuration: p.dur,
              opacity: 0.45,
            }}
          />
        ))}
      </div>

      {/* Subtle corner engraving label for active Supreme Scene */}
      {activeScene.sceneId !== 'candle_hall' && (
        <div className="hidden lg:flex fixed bottom-3 right-4 items-center gap-2 px-3 py-1.5 border border-[#D4AF37]/40 bg-[#08080A]/85 text-[#E8C96B] text-xs font-display tracking-widest uppercase">
          <span>★</span>
          <span>{pickText(scene.name, locale)}</span>
          <span className="font-mono text-[#B8B2A6]">({activeScene.turnsRemaining}t)</span>
        </div>
      )}
    </div>
  );
};
