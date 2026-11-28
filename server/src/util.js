// Small shared helpers: time formatting, tokenising (English + Devanagari), synonyms.

export const fmt = (s) => {
  s = Math.max(0, Math.round(s));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

const STOP = new Set(
  (
    'the a an is are was were of to in on and or what where when did do does i me my teacher sir ma\'am explain explained ' +
    'about that this it for with how can you please lesson class say said tell show give mention mentioned part ' +
    'का की के में है हैं था थी थे को से पर और क्या कहाँ कहां ने यह ये वो वह मैं मुझे कौन सी कब कैसे बताओ बताइए समझाओ ' +
    'समझाइए टीचर सर मैम बारे तो भी ही एक कि जो कर करो किया गया हुआ'
  ).split(/\s+/)
);

// Groups of equivalent words (English / Hindi / transliterations) -> first item is canonical.
const SYN = [
  ['example', 'उदाहरण', 'उदाहरन', 'examples'],
  ['brake', 'ब्रेक', 'brakes', 'braking'],
  ['bus', 'बस'],
  ['force', 'बल', 'फोर्स'],
  ['mass', 'द्रव्यमान', 'मास'],
  ['acceleration', 'त्वरण', 'एक्सीलरेशन', 'accelerate'],
  ['formula', 'सूत्र', 'फॉर्मूला', 'equation'],
  ['step', 'चरण', 'स्टेप', 'steps'],
  ['homework', 'होमवर्क', 'गृहकार्य'],
  ['unit', 'units', 'इकाई', 'यूनिट'],
  ['inertia', 'जड़त्व', 'इनर्शिया'],
  ['cart', 'कार्ट', 'गाड़ी', 'trolley'],
  ['direction', 'दिशा'],
  ['velocity', 'वेग', 'वेलोसिटी', 'speed', 'स्पीड'],
  ['cloth', 'कपड़ा', 'tablecloth'],
  ['newton', 'न्यूटन', 'newtons'],
  ['divide', 'divided', 'division', 'भाग'],
  ['substitute', 'values', 'डालो', 'वैल्यू', 'substitution'],
  ['law', 'नियम', 'लॉ'],
  ['rest', 'विराम'],
  ['motion', 'गति'],
  ['recap', 'summary', 'सारांश'],
  ['marks', 'अंक'],
  ['rearrange', 'बदलो', 'rearranged'],
];
const SYN_MAP = new Map();
for (const g of SYN) for (const w of g) SYN_MAP.set(w.toLowerCase(), g[0]);

const ORD1 = new Set(['first', '1st', 'पहला', 'पहली', 'पहले']);
const ORD2 = new Set(['second', '2nd', 'दूसरा', 'दूसरी', 'दूसरे']);

export function rawTokens(text) {
  return (String(text || '').toLowerCase().match(/[\p{L}\p{M}\p{N}²]+/gu) || []).filter((w) => w.length > 0);
}

export function tokens(text) {
  const out = [];
  for (const w of rawTokens(text)) {
    if (STOP.has(w)) continue;
    out.push(SYN_MAP.get(w) || w);
  }
  return out;
}

export function ordinalOf(text) {
  const raw = rawTokens(text);
  if (raw.some((w) => ORD2.has(w))) return 2;
  if (raw.some((w) => ORD1.has(w))) return 1;
  const m = String(text).match(/(?:step|example|स्टेप|उदाहरण)\s*(\d)/i);
  return m ? Number(m[1]) : null;
}

export const isOrdinalWord = (w) => ORD1.has(w) || ORD2.has(w);

export function clip(text, n = 120) {
  text = String(text || '').replace(/\s+/g, ' ').trim();
  if (text.length <= n) return text;
  const cut = text.slice(0, n);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 20)).trim() + '…';
}

export function scriptOf(text) {
  const hi = (String(text).match(/[ऀ-ॿ]/g) || []).length;
  const en = (String(text).match(/[A-Za-z]/g) || []).length;
  if (hi && en) return 'mixed';
  return hi ? 'hi' : 'en';
}

export const rid = (n = 6) => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
};
