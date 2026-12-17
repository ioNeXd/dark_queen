import type { Locale, LocalizedText } from '../game/types';
import { ptBR, type TranslationDict } from './pt-BR';
import { en } from './en';

/**
 * Extensible i18n Registry.
 * Contributors can add any new language by creating a dictionary file and
 * registering it in DICTIONARIES and SUPPORTED_LOCALES below.
 */
export const DICTIONARIES: Record<Locale, TranslationDict> = {
  'pt-BR': ptBR,
  en,
};

export const SUPPORTED_LOCALES: Array<{ code: Locale; label: string }> = [
  { code: 'pt-BR', label: 'Português (BR)' },
  { code: 'en', label: 'English' },
];

export function getDict(locale: Locale): TranslationDict {
  return DICTIONARIES[locale] ?? DICTIONARIES['pt-BR'];
}

export function pickText(text: LocalizedText, locale: Locale): string {
  return text[locale] ?? text['pt-BR'];
}

export function formatTemplate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`,
  );
}
