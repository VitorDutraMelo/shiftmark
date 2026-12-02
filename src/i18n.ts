import { useSyncExternalStore } from 'react';
import { setLocale } from './time';
import PT from './pt';

export type Lang = 'en' | 'pt';
let lang: Lang = (localStorage.getItem('shiftmark.lang') as Lang) || 'en';
const subs = new Set<() => void>();
setLocale(lang === 'pt' ? 'pt-BR' : 'en-GB');

export function setLang(l: Lang) {
  lang = l;
  localStorage.setItem('shiftmark.lang', l);
  setLocale(l === 'pt' ? 'pt-BR' : 'en-GB');
  document.documentElement.lang = l === 'pt' ? 'pt-BR' : 'en-GB';
  subs.forEach((f) => f());
}
export const getLang = () => lang;
export function useLang() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang);
}

/** English (British) is the source text; Portuguese (Brazil) is looked up by the English string. {n} placeholders are filled from vars. */
export function t(en: string, vars?: Record<string, string | number>) {
  let s = lang === 'pt' ? PT[en] ?? en : en;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(String(vars[k]));
  return s;
}
