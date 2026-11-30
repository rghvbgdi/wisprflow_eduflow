// Every answer must be in the language the student chose, written in that language's own script ("tu mujhe chahiye" typed in
// Latin letters is NOT Hindi). These helpers let each agent check its output and retry once.
const RANGES = { hi: /[ऀ-ॿ]/g, mr: /[ऀ-ॿ]/g, bn: /[ঀ-৿]/g, ta: /[஀-௿]/g, te: /[ఀ-౿]/g, gu: /[઀-૿]/g, kn: /[ಀ-೿]/g, ml: /[ഀ-ൿ]/g, pa: /[਀-੿]/g };
const INDIC = /[ऀ-෿]/g;
const NAME_TO_CODE = { english: 'en', hindi: 'hi', marathi: 'mr', bengali: 'bn', tamil: 'ta', telugu: 'te', gujarati: 'gu', kannada: 'kn', malayalam: 'ml', punjabi: 'pa' };
export const codeOf = (name) => NAME_TO_CODE[String(name || '').toLowerCase().split(/[\s(]/)[0]] || null;

/** Is `text` written in `lang`'s own script? English: no Indic letters. Others: most letters are in that script (technical terms may stay in English). */
export function inScript(text, lang) {
  const t = String(text || '').replace(/[0-9\s.,;:!?()[\]{}'"“”‘’%+\-–—×÷=*/<>_#@&|\\^~`·•…°²³]/g, '');
  const letters = t.length;
  if (letters < 6) return true; // too short to judge (numbers, symbols, a single word)
  if (lang === 'en' || !RANGES[lang]) return ((t.match(INDIC) || []).length / letters) < 0.05;
  const native = (t.match(RANGES[lang]) || []).length;
  const latin = (t.match(/[A-Za-z]/g) || []).length;
  // technical terms and symbols in English are fine, but a sentence of Latin letters is not "Hindi"
  return native / letters >= 0.4 || (native > 0 && latin / letters < 0.5);
}
