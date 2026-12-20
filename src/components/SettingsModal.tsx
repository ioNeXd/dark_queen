/**
 * Audio & Preferences Settings Modal for DARK QUEEN.
 * - 4 independent Web Audio sliders: Master, Music/Gothic Rock, Cards & Rituals, Board & Pieces
 * - Live test buttons for Gothic Rock soundtrack, Iron Maiden card SFX, and Wood/Bone piece SFX
 * - Language switcher (PT-BR / EN), Default Camera (45° / 90°), High Contrast, Reduced Motion
 */

import React from 'react';
import { soundEngine } from '../audio/soundEngine';
import { getDict, SUPPORTED_LOCALES } from '../i18n';
import type { UserPreferences } from '../game/types';

interface SettingsModalProps {
  prefs: UserPreferences;
  onChangePrefs: (next: UserPreferences) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  prefs,
  onChangePrefs,
  onClose,
}) => {
  const t = getDict(prefs.locale);

  const updateAudio = (patch: Partial<UserPreferences['audio']>) => {
    const nextAudio = { ...prefs.audio, ...patch };
    soundEngine.updateSettings(nextAudio);
    onChangePrefs({ ...prefs, audio: nextAudio });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.settings.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#050507]/88 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] max-h-[90dvh] overflow-y-auto bg-[#0E0E14] border border-[#D4AF37]/60 rounded-[4px] shadow-[0_24px_64px_rgba(0,0,0,0.92)] animate-modal-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#D4AF37]/30 bg-[#12121A]">
          <h2 className="font-display text-lg font-bold tracking-widest uppercase text-[#F4EFE6]">
            {t.settings.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 min-h-[36px] border border-[#D4AF37]/45 bg-[#171620] hover:bg-[#232130] text-xs font-semibold uppercase tracking-wider text-[#F4EFE6] rounded-[3px] cursor-pointer"
          >
            {t.menu.close}
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Audio 4-Channel Mixer */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-bold uppercase tracking-widest text-[#E8C96B]">
                {t.settings.audioSection}
              </h3>
              <button
                type="button"
                onClick={() => updateAudio({ muted: !prefs.audio.muted })}
                className={`px-3 py-1 text-xs font-semibold uppercase border rounded-[3px] cursor-pointer ${
                  prefs.audio.muted
                    ? 'bg-[#241013] border-[#C23B3B] text-[#F09A9A]'
                    : 'bg-[#171620] border-[#D4AF37]/40 text-[#F4EFE6]'
                }`}
              >
                {prefs.audio.muted ? '✕ ' : '♪ '}
                {t.settings.muteAll}
              </button>
            </div>

            {(
              [
                ['masterVolume', t.settings.masterVolume],
                ['musicVolume', t.settings.musicVolume],
                ['cardVolume', t.settings.cardVolume],
                ['boardVolume', t.settings.boardVolume],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="block space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#DED8CC]">{label}</span>
                  <span className="font-mono text-[#E8C96B] tabular-nums">
                    {Math.round(prefs.audio[key] * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(prefs.audio[key] * 100)}
                  onChange={(e) => updateAudio({ [key]: Number(e.target.value) / 100 })}
                  className="w-full accent-[#D4AF37] cursor-pointer"
                />
              </label>
            ))}

            {/* Test Audio Buttons */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.startMusic('gothic_rock');
                  soundEngine.playSfx('sovereign_march');
                }}
                className="py-2 px-2 min-h-[38px] bg-[#1B1710] hover:bg-[#2A2215] border border-[#D4AF37]/50 text-[11px] font-semibold text-[#E8C96B] rounded-[3px] cursor-pointer"
              >
                ♪ {t.settings.testMusic}
              </button>
              <button
                type="button"
                onClick={() => soundEngine.playSfx('iron_maiden')}
                className="py-2 px-2 min-h-[38px] bg-[#171620] hover:bg-[#22202E] border border-[#D4AF37]/35 text-[11px] font-semibold text-[#F4EFE6] rounded-[3px] cursor-pointer"
              >
                ⛓ {t.settings.testCard}
              </button>
              <button
                type="button"
                onClick={() => soundEngine.playSfx('piece_capture')}
                className="py-2 px-2 min-h-[38px] bg-[#171620] hover:bg-[#22202E] border border-[#D4AF37]/35 text-[11px] font-semibold text-[#F4EFE6] rounded-[3px] cursor-pointer"
              >
                ♟ {t.settings.testBoard}
              </button>
            </div>
          </div>

          {/* Language, Camera, Accessibility */}
          <div className="pt-4 border-t border-[#D4AF37]/25 space-y-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-widest text-[#E8C96B]">
              {t.settings.visualSection}
            </h3>

            {/* Language */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#DED8CC]">{t.settings.language}</span>
              <div className="flex gap-1.5">
                {SUPPORTED_LOCALES.map((loc) => (
                  <button
                    key={loc.code}
                    type="button"
                    onClick={() => onChangePrefs({ ...prefs, locale: loc.code })}
                    className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold border rounded-[3px] cursor-pointer ${
                      prefs.locale === loc.code
                        ? 'bg-[#D4AF37] border-[#F6DE8D] text-[#08080A]'
                        : 'bg-[#15141C] border-[#D4AF37]/35 text-[#C8C2B6]'
                    }`}
                  >
                    {loc.label}
                  </button>
                ))}
              </div>
            </div>

            {/* High Contrast */}
            <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
              <span className="text-xs text-[#DED8CC]">{t.settings.highContrast}</span>
              <input
                type="checkbox"
                checked={prefs.highContrast}
                onChange={(e) => onChangePrefs({ ...prefs, highContrast: e.target.checked })}
                className="w-5 h-5 accent-[#D4AF37] cursor-pointer"
              />
            </label>

            {/* Reduced Motion */}
            <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
              <span className="text-xs text-[#DED8CC]">{t.settings.reducedMotion}</span>
              <input
                type="checkbox"
                checked={prefs.reducedMotion}
                onChange={(e) => onChangePrefs({ ...prefs, reducedMotion: e.target.checked })}
                className="w-5 h-5 accent-[#D4AF37] cursor-pointer"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
