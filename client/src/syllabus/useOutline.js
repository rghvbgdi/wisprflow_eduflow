import { useEffect, useState } from 'react';
import { get } from '../api.js';
let cache = null;
/** The syllabus map data (chapters and sections of the textbook). Cached; retries while the book is still being prepared. */
export function useOutline() {
  const [o, setO] = useState(cache);
  useEffect(() => {
    if (cache) return undefined;
    let off = false; let tm;
    const tick = async () => { try { const d = await get('/api/book/outline'); cache = d; if (!off) setO(d); } catch { if (!off) tm = setTimeout(tick, 3000); } };
    tick();
    return () => { off = true; clearTimeout(tm); };
  }, []);
  return o;
}
