import { t } from './i18n.jsx';
import { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { get, url } from './api.js';

const core = (s) => String(s || '').replace(/^[…\s]+|[…\s]+$/g, '').replace(/\s+/g, ' ').trim();

/** Rooms provide this so every "See page" opens the book in the right-hand sidebar instead of a pop-up. */
export const PageViewerCtx = createContext(null);
/** open(cite) -> sidebar viewer when inside a room, otherwise a full-screen window rendered via `modal`. */
export function useOpenPage() {
  const ctx = useContext(PageViewerCtx);
  const [local, setLocal] = useState(null);
  return { open: (c) => (ctx ? ctx(c) : setLocal(c)), modal: !ctx && local ? <SourceViewer cite={local} onClose={() => setLocal(null)} /> : null };
}

/** Text with the matched passage highlighted. */
export function Highlighted({ text, find }) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  const f = core(find);
  const i = f.length > 12 ? flat.indexOf(f) : -1;
  if (i < 0) return <>{flat}</>;
  return <>{flat.slice(0, i)}<mark className="hit">{flat.slice(i, i + f.length)}</mark>{flat.slice(i + f.length)}</>;
}

/** Big "look inside the book" window: the real page (with its diagrams), the passage, and the whole page's text. */
export default function SourceViewer({ cite, onClose, inline }) {
  const [page, setPage] = useState(cite.page);
  const [info, setInfo] = useState(null);
  const [view, setView] = useState('page');
  const same = page === cite.page;

  useEffect(() => {
    let off = false;
    setInfo(null);
    get('/api/book/page/' + page).then((d) => !off && setInfo(d)).catch(() => !off && setInfo({ error: true }));
    return () => { off = true; };
  }, [page]);
  useEffect(() => {
    if (inline) return undefined;
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose, inline]);
  useEffect(() => { setPage(cite.page); }, [cite.page, cite.passage]);

  const head = info && !info.error ? info : cite;
  const printed = head.printedPage || head.page || page;
  const figures = (info && !info.error ? info.figures : cite.figures) || [];
  const node = (
    <div className={inline ? 'viewer-wrap' : 'viewer-back'} onMouseDown={(e) => !inline && e.target === e.currentTarget && onClose()} role={inline ? 'region' : 'dialog'} aria-modal={inline ? undefined : 'true'} aria-label={t("Inside your textbook")}>
      <div className={'viewer' + (inline ? ' inline' : '')}>
        <header className="viewer-head">
          <div className="v-path">
            <span className="v-ch"><Icon name="book" size={14} /> Chapter {head.chapterNumber} · {head.chapter}</span>
            {head.section && <span className="v-sec">Section {head.sectionNumber} · {head.section}</span>}
          </div>
          <div className="v-nav">
            <button className="icon-btn sm" onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label={t("Previous page")} style={{ transform: 'scaleX(-1)' }}><Icon name="arrow" size={14} /></button>
            <span className="v-page"><em>{t("Page")}</em>{printed}</span>
            <button className="icon-btn sm" onClick={() => setPage((p) => p + 1)} aria-label={t("Next page")}><Icon name="arrow" size={14} /></button>
          </div>
          <a className="btn sm" href={url('/api/book/pdf') + '#page=' + page} target="_blank" rel="noreferrer">{t("Open full book")} <Icon name="arrow" size={12} /></a>
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}><Icon name="x" size={16} /></button>
        </header>
        <div className="viewer-tabs" role="tablist"><button className={view === 'page' ? 'on' : ''} onClick={() => setView('page')}>{t("The page")}</button><button className={view === 'text' ? 'on' : ''} onClick={() => setView('text')}>Text &amp; figures</button></div>
        <div className={'viewer-body show-' + view}>
          <div className="v-page-pane">
            <iframe key={page} title={'Textbook page ' + printed} src={url('/api/book/pdf') + `#page=${page}&zoom=page-width&toolbar=0&navpanes=0`} />
          </div>
          <div className="v-text-pane">
            {same && cite.passage && (
              <div className="v-block key">
                <span className="lbl">{t("The passage that matches")}</span>
                <p><Highlighted text={cite.passage} find={cite.snippet} /></p>
              </div>
            )}
            {figures.length > 0 && (
              <div className="v-block">
                <span className="lbl">Diagrams &amp; figures on this page</span>
                <ul className="v-figs">{figures.map((f) => <li key={f.label}><b>{f.label}</b>{f.caption ? ` · ${f.caption}` : ''}</li>)}</ul>
                <p className="hint">The diagrams are shown in the page on the left{view === 'page' ? '' : ' (switch to “The page”)'}.</p>
              </div>
            )}
            <div className="v-block">
              <span className="lbl">{t("Everything on this page")}</span>
              {!info && <p className="shimmer">{t("Loading the page…")}</p>}
              {info?.error && <p className="hint">{t("The text of this page is not available. You can still read the page itself.")}</p>}
              {info && !info.error && <p className="v-full"><Highlighted text={info.text} find={same ? cite.snippet : ''} /></p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
  return inline ? node : createPortal(node, document.body); // a modal must escape any transformed ancestor, or it renders inside the row
}
