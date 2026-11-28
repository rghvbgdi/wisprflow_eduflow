// Lesson store. In-memory is the working copy; MongoDB (if reachable) persists it.
// The app works fully without Mongo, so reviewers can start it with no setup.
import { MongoClient } from 'mongodb';
import { COURSES, seedLessons, SEED_VERSION } from './seed.js';

const lessons = new Map();
let courses = [...COURSES];
let coll = null;
export let dbKind = 'memory';

export async function init() {
  // Seed in memory first so the app is usable immediately, whatever happens with Mongo.
  for (const l of seedLessons()) lessons.set(l.id, { ...l, seedVersion: SEED_VERSION });
  if (process.env.MONGO_URL) connectMongo(); // background; retries until Mongo is up
}

async function connectMongo(attempt = 1) {
  try {
    const client = new MongoClient(process.env.MONGO_URL, { serverSelectionTimeoutMS: 2500 });
    await client.connect();
    const c = client.db(process.env.MONGO_DB || 'eduflow').collection('lessons');
    // restore lessons captured in earlier runs, then persist everything we hold
    for (const d of await c.find({ source: 'live' }).toArray()) if (!lessons.has(d._id)) lessons.set(d._id, { ...d, id: d._id });
    coll = c;
    dbKind = 'mongo';
    for (const id of lessons.keys()) persist(id);
    console.log('[store] MongoDB connected, persisting lessons');
  } catch (e) {
    if (attempt <= 30) setTimeout(() => connectMongo(attempt + 1), 4000);
    else console.warn('[store] MongoDB not reachable, staying in-memory:', e.message);
  }
}

export function persist(id) {
  if (!coll) return;
  const l = lessons.get(id);
  if (!l) return;
  const { id: _omit, ...rest } = l;
  coll.replaceOne({ _id: id }, rest, { upsert: true }).catch(() => {});
}

export const getLesson = (id) => lessons.get(id);
export const putLesson = (l) => {
  lessons.set(l.id, l);
  persist(l.id);
  return l;
};
export const allLessons = () => [...lessons.values()];
export const getCourses = () => courses;
export const findByCode = (code) => allLessons().find((l) => l.code && l.code.toUpperCase() === String(code).toUpperCase());

export function summary(l) {
  return {
    id: l.id,
    courseId: l.courseId,
    title: l.title,
    date: l.date,
    status: l.status,
    mode: l.mode,
    source: l.source,
    code: l.code || null,
    segmentCount: l.segments.length,
    durationSec: l.segments.length ? Math.round(l.segments[l.segments.length - 1].t + (l.segments[l.segments.length - 1].dur || 0)) : 0,
    isDemo: l.source === 'demo',
  };
}
