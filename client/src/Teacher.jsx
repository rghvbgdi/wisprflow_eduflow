import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { post } from './api.js';
import { mmss } from './ui.jsx';
import { targetOf } from './langs.js';
import { teacherCode, watchRoom, getLang } from './room/roomSync.js';
import { setUiLang, useT } from './i18n.jsx';
import SyllabusMap from './syllabus/SyllabusMap.jsx';
import { useOutline } from './syllabus/useOutline.js';
import { activeClass } from './room/roomSession.js';

// demo classmates, clearly labelled: lets one person show the teacher view with a "class" of several students
const DEMO = [
  { student: 'demo-1', text: 'Force equals mass into acceleration, F = m × a', t: 45, note: 'எனக்கு இந்த சூத்திரம் புரியவில்லை', lang: 'ta', page: '119' },
  { student: 'demo-2', text: 'force equals mass into acceleration F = m x a', t: 46, note: 'ఈ సూత్రం నాకు అర్థం కాలేదు', lang: 'te', page: '119' },
  { student: 'demo-3', text: 'Force equals mass into acceleration, F = m × a', t: 45, note: 'formula ka matlab samajh nahi aaya', lang: 'hi', page: '' },
  { student: 'demo-2', text: 'Using a horizontal force of 200 N, we pull a wooden cabinet at constant velocity', t: 95, note: 'friction kaise nikalte hain?', lang: 'hi', page: '128' },
];

/** What is the class finding confusing, right now? Clean, live, and only what students chose to send. */
export default function Teacher() {
  const t = useT(); // the Teacher view speaks the language chosen at the start
  const lang = getLang();
  useEffect(() => { setUiLang(lang); return () => setUiLang('en'); }, [lang]);
  const outline = useOutline();
  const [code, setCode] = useState(() => teacherCode());
  const [snap, setSnap] = useState(null);
  const [link, setLink] = useState('connecting');
  const [help, setHelp] = useState({}); // cluster id -> { phase, ...suggestion }
  const [copied, setCopied] = useState('');
  const [showDone, setShowDone] = useState(false);
  useEffect(() => { setSnap(null); setLink('connecting'); return watchRoom(code, setSnap, setLink); }, [code]);
  const copy = async (text, key) => { try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(''), 1800); } catch {} };

  const open = (snap?.clusters || []).filter((c) => c.status === 'open');
  const done = (snap?.clusters || []).filter((c) => c.status === 'resolved');
  const stuck = open.reduce((n, c) => n + c.count, 0);
  const simulating = (snap?.clusters || []).some((c) => c.simulated);

  const resolve = (c, resolved = true) => post('/api/room/resolve', { room: code, ids: c.ids, resolved }).catch(() => {});
  const simulate = async () => { for (const d of DEMO) await post('/api/room/doubt', { room: code, segKey: 'demo:' + d.t + d.student, simulated: true, ...d }).catch(() => {}); };
  const clearDemo = () => post('/api/room/clear-simulated', { room: code }).catch(() => {});
  const suggest = async (c) => {
    setHelp((h) => ({ ...h, [c.id]: { phase: 'loading' } }));
    try { const r = await post('/api/teacher/suggest', { text: c.text, notes: c.notes, pages: c.pages.map((p) => p.page), lang }); setHelp((h) => ({ ...h, [c.id]: { phase: 'done', ...r } })); }
    catch (e) { setHelp((h) => ({ ...h, [c.id]: { phase: 'error', error: e.data?.error, book: e.data?.book } })); }
  };
  const newCode = () => { setCode(teacherCode(true)); };

  return (
    <main className="tv">
      <header className="tv-head">
        <div>
          <h1>{t("Teacher view")}</h1>
          <p>{t("See which of your sentences the class finds confusing, live. Students are anonymous and share only what they choose to send.")}</p>
        </div>
        <a className="btn sm tv-back" href={activeClass()?.hash || '#/setup'}><Icon name="back" size={14} /> {activeClass() ? t('Back to your class') : t('Start a class')}</a>
        <div className="tv-code" aria-label={t("Class code")}>
          <small>{t("Class code")}</small>
          <b>{code}</b>
          <button className="mini" onClick={() => copy(code, 'code')}>{copied === 'code' ? t('Copied') : t('Copy')}</button>
          <button className="mini" onClick={newCode} title={t("Start a fresh class room")}>{t("New")}</button>
        </div>
      </header>

      <div className="tv-stats">
        <div><b>{snap?.students ?? 0}</b><span>{t("Students")}</span></div>
        <div className={stuck ? 'hot' : ''}><b>{open.length}</b><span>{t("Confusing sentences")}</span></div>
        <div><b>{done.length}</b><span>{t("Re-explained")}</span></div>
        <span className={'tv-live ' + link}><i /> {link === 'live' ? t('Live') : link === 'reconnecting' ? t('Reconnecting…') : t('Connecting…')}</span>
      </div>

      <section className="tv-syl">
        <div className="tv-syl-head">
          <div><h2>{t('Syllabus today')}</h2><p>{snap?.plan ? `${t('Chapter {n}', { n: snap.plan.chapter })} · ${snap.plan.chapterTitle}` : t('No plan yet. Choose what this class will cover.')}</p></div>
          <a className="btn sm" href="#/plan?next=%2Fteacher"><Icon name="book" size={14} /> {snap?.plan ? t('Change plan') : t('Plan today’s class')}</a>
        </div>
        {snap?.plan && (
          <>
            {snap.coverage?.summary && <div className="cov-sum" role="status"><span className="ok"><b>{snap.coverage.summary.covered}</b> {t('covered')}</span><span className="mid"><b>{snap.coverage.summary.touched}</b> {t('touched')}</span><span className="bad"><b>{snap.coverage.summary.missed}</b> {t('not covered')}</span></div>}
            <SyllabusMap outline={outline} chapter={snap.plan.chapter} mode="coverage" selected={snap.plan.sections.map((s) => s.num)} planChapter={snap.plan.chapter} compact
              status={Object.fromEntries((snap.coverage?.sections || []).filter((s) => s.chapter === snap.plan.chapter).map((s) => [s.num, s]))}
              doubts={(snap.clusters || []).filter((c) => c.status === 'open' && c.section).reduce((m, c) => ({ ...m, [c.section]: (m[c.section] || 0) + c.count }), {})} />
            <p className="hint">{snap.coverage ? t('Coverage is updated when the class checks it, and at End class. Doubts per topic come from what students sent.') : t('Coverage appears once the class checks it (Syllabus tab) or ends.')}</p>
          </>
        )}
      </section>

      {snap && !snap.doubts && (
        <section className="tv-empty">
          <h2>{t("Waiting for your class")}</h2>
          <ol>
            <li><span>1</span>{t("Students open a class and go to the")} <b>{t("Doubts")}</b> {t("tab.")}</li>
            <li><span>2</span>{t("They enter the code")} <b>{code}</b>.</li>
            <li><span>3</span>{t("They tap")} <b>{t("⚑ Doubt")}</b> {t("on a message, then")} <b>{t("Send to teacher")}</b>.</li>
          </ol>
          <button className="btn primary sm" onClick={simulate}><Icon name="users" size={14} /> {t("Try it with demo classmates")}</button>
          <p className="hint">{t("Demo data is labelled and can be cleared any time.")}</p>
        </section>
      )}

      <div className="tv-list">
        {open.map((c) => {
          const h = help[c.id];
          return (
            <article key={c.id} className={'tv-card heat-' + Math.min(3, c.count)}>
              <div className="tv-heat"><b>{c.count}</b><span>{c.count === 1 ? t('student') : t('students')} {t('stuck')}</span></div>
              <div className="tv-main">
                <div className="tv-meta"><span className="ts">{mmss(c.t)}</span>{c.simulated && <span className="tv-demo">{t("Demo data")}</span>}<span className="tv-who">{c.students.join(' · ')}</span></div>
                <p className="tv-said">“{c.text}”</p>
                {c.notes.length > 0 && (
                  <ul className="tv-notes">
                    {c.notes.map((n, i) => <li key={i}><em>{n.alias}</em><span className="tv-lang">{targetOf(n.lang).name}</span><q lang={n.lang}>{n.note}</q></li>)}
                  </ul>
                )}
                {c.pages.length > 0 && <div className="tv-pages"><Icon name="book" size={12} /> {t('Students opened the book at')} {c.pages.map((p) => `p. ${p.page}${p.n > 1 ? ` (${p.n})` : ''}`).join(', ')}</div>}

                {h?.phase === 'done' && (
                  <div className="tv-help">
                    <span className="lbl">{t("What they seem stuck on")}</span><p>{h.confusion}</p>
                    <span className="lbl">{t("You could say")}</span>
                    <p className="tv-say">{h.say}</p>
                    <div className="tv-help-foot">
                      {h.book && <span className="tv-ref"><Icon name="book" size={11} /> {t('Book')} p. {h.book.printedPage}{h.book.section ? ` · ${h.book.section}` : ''}</span>}
                      <button className="mini" onClick={() => copy(h.say, c.id)}>{copied === c.id ? t('Copied') : t('Copy')}</button>
                    </div>
                  </div>
                )}
                {h?.phase === 'error' && <p className="tv-err">{h.error === 'KEY_NOT_SET' ? t('The AI key is not set, so no suggestion.') : t('No reliable suggestion this time.')} {h.book ? t('The book covers this on p. {p}.', { p: h.book.printedPage }) : ''}</p>}

                <div className="tv-actions">
                  <button className="btn sm" onClick={() => suggest(c)} disabled={h?.phase === 'loading'}><Icon name="sparkle" size={14} /> {h?.phase === 'loading' ? t('Thinking…') : h?.phase === 'done' ? t('Suggest again') : t('How could I re-explain?')}</button>
                  <button className="btn primary sm" onClick={() => resolve(c)}><Icon name="check" size={14} /> {t("Mark re-explained")}</button>
                </div>
              </div>
            </article>
          );
        })}
        {snap?.doubts > 0 && !open.length && <p className="tv-clear"><Icon name="check" size={16} /> {t("Nothing is confusing the class right now.")}</p>}
      </div>

      {done.length > 0 && (
        <section className="tv-done">
          <button className="link" onClick={() => setShowDone((s) => !s)}>{showDone ? t('Hide') : t('Show')} {t('re-explained')} ({done.length})</button>
          {showDone && done.map((c) => <div key={c.id} className="tv-done-row"><span className="ts">{mmss(c.t)}</span><span>“{c.text}”</span><button className="mini" onClick={() => resolve(c, false)}>{t("Reopen")}</button></div>)}
        </section>
      )}

      <footer className="tv-foot">
        {snap?.doubts > 0 && !simulating && <button className="link" onClick={simulate}>{t("Add demo classmates")}</button>}
        {simulating && <button className="link" onClick={clearDemo}>{t("Clear demo data")}</button>}
        <span>{t("Kept in memory only · cleared when the server restarts · no audio is ever sent")}</span>
      </footer>
    </main>
  );
}
