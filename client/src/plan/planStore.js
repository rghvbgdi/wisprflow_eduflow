// Today's plan: one chapter and the sections the teacher wants to cover. Kept in the browser and shared with the class room.
import { post } from '../api.js';
const K = 'eduflow.plan';
const read = () => { try { return JSON.parse(localStorage.getItem(K) || 'null'); } catch { return null; } };
export const getPlan = () => read();
export const setPlan = (p) => { try { if (p) localStorage.setItem(K, JSON.stringify(p)); else localStorage.removeItem(K); } catch {} };
export const planScope = (p) => (p ? { chapter: p.chapter, sections: (p.sections || []).map((s) => s.num) } : undefined);
export const publishPlan = (code, p) => (code && p ? post('/api/room/plan', { room: code, plan: p }).catch(() => {}) : Promise.resolve());
export const samePlan = (a, b) => JSON.stringify([a?.chapter, (a?.sections || []).map((s) => s.num)]) === JSON.stringify([b?.chapter, (b?.sections || []).map((s) => s.num)]);
