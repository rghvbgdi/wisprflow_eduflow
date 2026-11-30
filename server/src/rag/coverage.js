// Syllabus coverage: which sections of the book did the class actually cover? Every teacher line is matched to a section with
// the embedding search only (no AI call per line), then lines are counted per section. Pure aggregation, unit-tested.
import { topSection } from './outline.js';

/** hits: [{ id, t, chapter, section ("9.4" | ""), score }]; plan: { chapter, sections: [{ num }] } | null */
export function aggregate(hits, plan) {
  const by = new Map();
  for (const h of hits) {
    if (!h.chapter) continue;
    const key = `${h.chapter}|${topSection(h.section)}`;
    const e = by.get(key) || { chapter: h.chapter, num: topSection(h.section), lines: 0, ids: [], firstT: h.t, maxScore: 0 };
    e.lines++; e.ids.push(h.id); e.firstT = Math.min(e.firstT, h.t); e.maxScore = Math.max(e.maxScore, h.score);
    by.set(key, e);
  }
  // one clear line is "touched", two lines (or one very clear line) is "covered"
  const status = (e) => (e.lines >= 2 || e.maxScore >= 0.62 ? 'covered' : 'touched');
  const planned = new Set((plan?.sections || []).map((s) => s.num));
  const sections = [];
  for (const e of by.values()) {
    const inPlan = !plan || (e.chapter === plan.chapter && (!planned.size || planned.has(e.num)));
    const st = status(e);
    if (plan && !inPlan && st === 'touched') continue; // a single weak match elsewhere in the book is noise, not coverage
    sections.push({ chapter: e.chapter, num: e.num, status: st, lines: e.lines, firstT: e.firstT, ids: e.ids.slice(0, 12), planned: !!plan && inPlan });
  }
  const missed = plan ? (plan.sections || []).filter((s) => !by.has(`${plan.chapter}|${s.num}`)).map((s) => ({ chapter: plan.chapter, num: s.num, status: 'missed', lines: 0, planned: true })) : [];
  const all = [...sections, ...missed].sort((a, b) => a.chapter - b.chapter || a.num.localeCompare(b.num, undefined, { numeric: true }));
  const plannedAll = all.filter((s) => s.planned);
  return {
    sections: all,
    summary: { planned: plannedAll.length, covered: plannedAll.filter((s) => s.status === 'covered').length, touched: plannedAll.filter((s) => s.status === 'touched').length, missed: plannedAll.filter((s) => s.status === 'missed').length, extra: all.filter((s) => !s.planned && s.status !== 'missed').length },
  };
}
