// Saved lessons live in this browser (localStorage). Audio is never saved.
import { get } from './api.js';

const KEY = 'eduflow.lessons.v2';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };

export const allLessons = () => read();
export const getLesson = (id) => read().find((l) => l.id === id);
export function saveLesson(lesson) {
  const list = read().filter((l) => l.id !== lesson.id);
  list.unshift(lesson);
  return write(list.slice(0, 50));
}
export function removeLesson(id) { write(read().filter((l) => l.id !== id)); }

/** Adds the sample past lesson once, so revision can be tried before recording anything. */
export async function ensureSample() {
  const list = read();
  if (list.some((l) => l.sample) || localStorage.getItem(KEY + '.sampleRemoved')) return list;
  try {
    const { past } = await get('/api/sample');
    list.push(past);
    write(list);
  } catch {}
  return read();
}

/** Simple search across lessons: original text and every translation. */
export function searchLessons(query, lessons) {
  const words = String(query).toLowerCase().match(/[\p{L}\p{M}\p{N}²]+/gu) || [];
  const terms = words.filter((w) => w.length > 1 && !STOP.has(w));
  if (!terms.length) return [];
  const out = [];
  for (const l of lessons) {
    for (const s of l.segments || []) {
      if (s.unclear) continue;
      const hay = [s.text, ...Object.values(s.notes || {}), ...(s.terms || [])].join(' ').toLowerCase();
      const score = terms.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0);
      if (score) out.push({ lesson: l, seg: s, score: score / terms.length });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.seg.t - b.seg.t).slice(0, 12);
}
const STOP = new Set('the a an is are was of to in on and or what where when did do does i me my teacher explain explained about that this it for with how can you please lesson class का की के में है था को से पर और क्या कहाँ कहां ने यह ये वो मुझे'.split(' '));
