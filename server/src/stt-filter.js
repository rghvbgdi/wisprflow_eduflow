// Whisper invents text on silence/noise ("Thank you.", "END", "."). Never show that as teaching.
const HALLU = /^(thank you[.! ]*|thanks for watching[.! ]*|please subscribe.*|subscribe.*|bye[.! ]*|you[.! ]*|the end[.! ]*|end[.! ]*|subtitles? by.*|amara\.org.*|\[?(music|applause|silence|noise)\]?[.! ]*|धन्यवाद[.! ।]*)$/i;

export function isJunk(text, lp = 0, ns = 0) {
  const words = String(text).match(/[\p{L}\p{M}\p{N}]+/gu) || []; // \p{M}: Devanagari vowel signs belong to the word
  if (words.length === 0) return true;
  if (HALLU.test(String(text).trim()) && (lp < -0.25 || ns > 0.2)) return true;
  if (words.length === 1 && (lp < -0.4 || ns > 0.3)) return true;
  return false;
}

/** True when Whisper output is mostly a repeat of the prompt it was given (a known hallucination on silence). */
export function echoesPrompt(text, prompt) {
  if (!prompt) return false;
  const w = (x) => (String(x).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []);
  const tw = w(text);
  if (tw.length === 0) return true;
  const pw = new Set(w(prompt));
  const overlap = tw.filter((x) => pw.has(x)).length / tw.length;
  return overlap >= 0.8;
}
