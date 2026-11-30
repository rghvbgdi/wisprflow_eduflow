// Student <-> teacher link. Everything is opt-in: nothing leaves the browser until the student presses "Send to teacher".
import { post, url } from '../api.js';

const K = { sid: 'eduflow.sid', code: 'eduflow.classCode', teacher: 'eduflow.teacher.code' };
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rnd = (n) => Array.from({ length: n }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
const read = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// the language the student chose at the start: the Teacher view (a different page) answers in it too
export const getLang = () => read('eduflow.lang') || 'en';
export const setLang = (l) => write('eduflow.lang', l || 'en');
export const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const validCode = (c) => /^[A-Z0-9]{3,8}$/.test(normCode(c));
export const studentId = () => { let s = read(K.sid); if (!s) { s = 's' + rnd(10); write(K.sid, s); } return s; };
/** A teacher's code (made once, kept in this browser). Students in the same browser get it pre-filled for demos. */
export const teacherCode = (renew) => { let c = read(K.teacher); if (!c || renew) { c = rnd(4); write(K.teacher, c); } return c; };
export const getClassCode = () => normCode(read(K.code) || read(K.teacher));
export const setClassCode = (c) => write(K.code, normCode(c));

export const segKey = (lessonId, seg) => `${lessonId}:${seg.id}`;
export const doubtId = (lessonId, seg) => `${studentId()}|${segKey(lessonId, seg)}`;

export const sendDoubt = (code, lessonId, seg, lang) => post('/api/room/doubt', {
  room: normCode(code), student: studentId(), segKey: segKey(lessonId, seg), text: seg.text, t: seg.t,
  note: seg.flag?.note || '', page: seg.flag?.page || '', lang,
});
export const retractDoubt = (code, lessonId, seg) => post('/api/room/retract', { room: normCode(code), student: studentId(), segKey: segKey(lessonId, seg) });

/** Live snapshots of a class room (server-sent events, auto-reconnect). Returns a close function. */
export function watchRoom(code, onSnap, onState = () => {}) {
  let es;
  let closed = false;
  const open = () => {
    if (closed) return;
    es = new EventSource(url(`/api/room/${normCode(code)}/stream`));
    es.onopen = () => onState('live');
    es.onmessage = (e) => { try { onSnap(JSON.parse(e.data)); onState('live'); } catch {} };
    es.onerror = () => { onState('reconnecting'); };
  };
  open();
  return () => { closed = true; es?.close(); };
}
