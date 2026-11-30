import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { post } from './api.js';

/*
 * The whole interface follows the student's language. Components call t('English text', { vars }).
 * Every string a language has not seen yet is sent to /api/i18n in one batch, then cached in memory and localStorage,
 * so the screen switches to Hindi / Telugu / ... within a moment. English is the fallback while a string is pending.
 * The teacher's own words are never passed through t().
 */
const seen = new Set(); // every English string rendered so far
const cur = { lang: 'en', dict: {} }; // read synchronously by the module-level t() during render
const fmt = (s, v) => (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m)) : s);
/** t('English text', { vars }): the string in the student's language (English until its translation arrives). */
export const t = (s, v) => { seen.add(s); return fmt(cur.lang !== 'en' && cur.dict[s] ? cur.dict[s] : s, v); };
const Ctx = createContext({ lang: 'en', dict: {} });
/** Call once in a component that owns state (the Room): it re-renders, and so does everything below it, when translations arrive. */
export const useT = () => { useContext(Ctx); return t; };
export const useUiLang = () => useContext(Ctx).lang;

// the room tells the store which language the student chose; the provider (mounted once, at the app root) follows it
const store = { lang: 'en', subs: new Set() };
export const setUiLang = (l) => { if (store.lang !== l) { store.lang = l; store.subs.forEach((f) => f()); } };
const useStoreLang = () => useSyncExternalStore((f) => { store.subs.add(f); return () => store.subs.delete(f); }, () => store.lang, () => store.lang);

const key = (lang) => 'eduflow.ui.' + lang;
const load = (lang) => { try { return JSON.parse(localStorage.getItem(key(lang)) || '{}'); } catch { return {}; } };

export function I18nProvider({ children }) {
  const lang = useStoreLang();
  const [dict, setDict] = useState(() => (lang === 'en' ? {} : load(lang)));
  const pending = useRef(false);
  const failed = useRef(new Set());
  useEffect(() => { setDict(lang === 'en' ? {} : load(lang)); failed.current = new Set(); }, [lang]);

  cur.lang = lang; cur.dict = lang === 'en' ? {} : dict; // set during render, before any child calls t()

  // after every render: ask for whatever is still untranslated (one batch at a time)
  useEffect(() => {
    if (lang === 'en' || pending.current) return undefined;
    const missing = [...seen].filter((s) => !dict[s] && !failed.current.has(s) && /[A-Za-z]{2}/.test(s));
    if (!missing.length) return undefined;
    const timer = setTimeout(async () => {
      pending.current = true;
      const batch = missing.slice(0, 120);
      try {
        const r = await post('/api/i18n', { lang, strings: batch });
        const map = r.map || {};
        batch.forEach((s) => { if (!map[s]) failed.current.add(s); });
        if (Object.keys(map).length) setDict((d) => { const n = { ...d, ...map }; try { localStorage.setItem(key(lang), JSON.stringify(n)); } catch {} return n; });
      } catch { batch.forEach((s) => failed.current.add(s)); }
      pending.current = false;
    }, 250);
    return () => clearTimeout(timer);
  });
  return <Ctx.Provider value={{ lang, dict }}>{children}</Ctx.Provider>;
}
