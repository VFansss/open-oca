// Texts of a pack (design/gdd/pack-format.md, rule 3): a string in the pack's
// default language, or `{ "it": "…", "en": "…" }`. Always plain text.

import type { Text } from './schema';

/** The text in `language`, else in the pack's default language (AC-10). */
export function textIn(t: Text, language: string, defaultLanguage: string): string {
  if (typeof t === 'string') return t;
  if (Object.hasOwn(t, language)) return t[language];
  return Object.hasOwn(t, defaultLanguage) ? t[defaultLanguage] : '';
}

/** The problem with a text, or null: the default language is missing, or the text is blank. */
export function textProblem(t: Text, defaultLanguage: string, required: boolean): 'missing_text' | 'blank_text' | null {
  if (typeof t !== 'string' && !Object.hasOwn(t, defaultLanguage)) return 'missing_text';
  if (required && textIn(t, defaultLanguage, defaultLanguage).trim() === '') return 'blank_text';
  return null;
}
