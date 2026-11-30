// "Draw this": turn what the teacher just said into a small, labelled diagram.
// The model returns a SMALL STRUCTURED description (never SVG); we validate it and the client draws it.
// Nothing may appear in a diagram that the teacher did not say: every number must occur in the spoken text.
import { chatJSON } from './groq.js';
import { LANG_NAMES } from './ai.js';
import { clip } from './util.js';

const DIRS = { up: 'up', down: 'down', left: 'left', right: 'right', 'up-right': 'up-right', 'up-left': 'up-left', 'down-right': 'down-right', 'down-left': 'down-left',
  upward: 'up', upwards: 'up', north: 'up', downward: 'down', downwards: 'down', south: 'down', east: 'right', forward: 'right', west: 'left', backward: 'left', backwards: 'left',
  'right-up': 'up-right', 'left-up': 'up-left', 'right-down': 'down-right', 'left-down': 'down-left' };
const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const digits = (s) => String(s || '').replace(/[०-९]/g, (d) => '०१२३४५६७८९'.indexOf(d)).match(/\d+(?:\.\d+)?/g) || [];

// spoken numbers count as said ("two seconds", "दो सेकंड"), so a drawn "2" is grounded
const NUM_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  'शून्य': 0, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'सौ': 100 };
const withNumberWords = (t) => String(t || '').replace(/[\p{L}\p{M}]+/gu, (w) => (w.toLowerCase() in NUM_WORDS ? ` ${NUM_WORDS[w.toLowerCase()]} ` : w));

/** Pure: validate/clean the model's JSON. Returns a diagram, { type: 'none', reason } or throws Error('BAD_DIAGRAM'). */
export function cleanDiagram(raw, said = '') {
  if (!raw || typeof raw !== 'object') throw new Error('BAD_DIAGRAM');
  const type = str(raw.type, 20).toLowerCase().replace(/[\s-]/g, '_');
  if (type === 'none' || !type) return { type: 'none', reason: str(raw.reason, 160) || 'Nothing to draw here.' };
  const title = str(raw.title, 60);
  const caption = str(raw.caption, 160);
  let d;
  if (type === 'free_body') {
    const forces = (Array.isArray(raw.forces) ? raw.forces : [])
      .map((f) => ({ dir: DIRS[str(f?.dir, 14).toLowerCase().replace(/[\s_]/g, '-')], label: str(f?.label, 28) }))
      .filter((f) => f.dir && f.label).slice(0, 6);
    if (!forces.length) throw new Error('BAD_DIAGRAM');
    d = { type, object: { label: str(raw.object?.label ?? raw.object, 24) || 'object' }, forces };
  } else if (type === 'flow') {
    const steps = (Array.isArray(raw.steps) ? raw.steps : []).map((s) => (typeof s === 'string' ? { label: str(s, 40) } : { label: str(s?.label, 40), note: str(s?.note, 70) })).filter((s) => s.label).slice(0, 7);
    if (steps.length < 2) throw new Error('BAD_DIAGRAM');
    d = { type, steps };
  } else if (type === 'concept') {
    const nodes = (Array.isArray(raw.nodes) ? raw.nodes : []).map((n) => ({ label: str(n?.label, 28), relation: str(n?.relation, 20) })).filter((n) => n.label).slice(0, 6);
    const center = str(raw.center?.label ?? raw.center, 28);
    if (!center || nodes.length < 2) throw new Error('BAD_DIAGRAM');
    d = { type, center: { label: center }, nodes };
  } else if (type === 'graph') {
    const points = (Array.isArray(raw.points) ? raw.points : []).map((p) => (Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [Number(p?.x), Number(p?.y)]))
      .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).slice(0, 12);
    if (points.length < 2) throw new Error('BAD_DIAGRAM');
    d = { type, xLabel: str(raw.xLabel, 30) || 'x', yLabel: str(raw.yLabel, 30) || 'y', points };
  } else throw new Error('BAD_DIAGRAM');

  // grounding: numbers drawn must be numbers the teacher said (labels and graph points)
  const spoken = new Set(digits(withNumberWords(said)).map((n) => String(Number(n))));
  const drawn = [];
  if (d.type === 'free_body') d.forces.forEach((f) => drawn.push(f.label)), drawn.push(d.object.label);
  if (d.type === 'flow') d.steps.forEach((s) => drawn.push(s.label, s.note || ''));
  if (d.type === 'concept') d.nodes.forEach((n) => drawn.push(n.label)), drawn.push(d.center.label);
  if (d.type === 'graph') d.points.forEach((p) => drawn.push(String(p[0]), String(p[1])));
  const bad = drawn.flatMap(digits).filter((n) => !spoken.has(String(Number(n))));
  // graph axes are 0/1.. often implied; tolerate 0 only
  const unsupported = bad.filter((n) => Number(n) !== 0);
  if (unsupported.length) return { type: 'none', reason: 'The teacher did not give those numbers, so nothing was drawn (no guessing).' };
  return { ...d, title, caption };
}

const SYSTEM = (lang) => `You draw simple, correct school diagrams for a Class 9 science student from ONE line a teacher just said (earlier lines are context only).
Return ONLY a JSON object describing the diagram, choosing exactly one "type":
- "free_body": forces on one object. {"type":"free_body","title","object":{"label"},"forces":[{"dir":"up|down|left|right|up-right|up-left|down-right|down-left","label"}],"caption"}
- "flow": a process in order. {"type":"flow","title","steps":[{"label","note"}]} (2-7 steps)
- "concept": one idea and its parts. {"type":"concept","title","center":{"label"},"nodes":[{"label","relation"}]} (2-6 nodes)
- "graph": a straight/curved relation between two quantities. {"type":"graph","title","xLabel","yLabel","points":[[x,y],...]} (2-12 points, numbers only)
- "none": {"type":"none","reason"} when the line is not something that can be drawn (greetings, homework, instructions, small talk, opinions).
RULES: Use ONLY what the teacher said. Every number, force or step must come from the lines; never add numbers, directions or steps that were not said or are not directly implied (weight acts down, normal force up on a surface). If the line is unclear or partial, answer "none". Keep labels very short (symbols and units like "F = 10 N", "W = mg", "5 kg"). Write "title", "caption", "reason", "relation" and step "note" in ${LANG_NAMES[lang] || 'English'}; keep symbols, numbers and units as they are. "caption" = one short sentence about the diagram.`;

export async function makeDiagram({ text, context = [], lang = 'en' }) {
  text = clip(String(text || '').replace(/\s+/g, ' ').trim(), 500);
  if (text.length < 8) return { type: 'none', reason: 'This line is too short to draw.' };
  const ctx = (Array.isArray(context) ? context : []).slice(-3).map((c) => clip(String(c), 200));
  const out = await chatJSON(SYSTEM(lang), { teacher_line: text, earlier_lines: ctx }, { temperature: 0.1, reasoning: 'medium' });
  try { return cleanDiagram(out, [text, ...ctx].join(' ')); }
  catch { return { type: 'none', reason: 'I could not draw a reliable diagram from this line.' }; }
}
