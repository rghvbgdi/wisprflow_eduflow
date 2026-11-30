import { t } from './i18n.jsx';
import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { get, post } from './api.js';
import { speak } from './engine.js';

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const googleLink = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
let cached = null;
const webOn = async () => { if (cached === null) { try { cached = !!(await get('/api/book/status')).web; } catch { return false; } } return cached; };

/** "Not found? Want me to search the web?" Asks first; only searches after the student says yes. */
export default function WebConsent({ question, lang, intro }) {
  const [on, setOn] = useState(null);
  const [st, setSt] = useState(null); // null | declined | {phase, ...}
  useEffect(() => { webOn().then(setOn); }, []);

  async function go() {
    setSt({ phase: 'processing' });
    try { setSt({ phase: 'done', ...(await post('/api/book/web', { question, lang, consent: true })) }); window.dispatchEvent(new Event('eduflow-web-searched')); }
    catch (e) { setSt({ phase: 'error', message: e.data?.message || 'Web search is unavailable right now.', searchLink: e.data?.searchLink || googleLink(question) }); }
  }

  if (st === 'declined') return <p className="hint">{t("OK, I won’t search the web. You can ask your teacher or rephrase the question.")}</p>;
  if (!st)
    return (
      <div className="consent" role="group" aria-label={t("Search the web?")}>
        <p><Icon name="globe" size={15} /> <span><b>{intro || 'Want me to search the web for this?'}</b> {t("Results won’t be from your class or textbook.")}</span></p>
        <div className="row">
          {on
            ? <button className="btn primary sm" onClick={go}><Icon name="search" size={14} /> {t("Yes, search the web")}</button>
            : <a className="btn primary sm" href={googleLink(question)} target="_blank" rel="noreferrer"><Icon name="search" size={14} /> {t("Yes, open a web search")}</a>}
          <button className="btn sm" onClick={() => setSt('declined')}>{t("No, thanks")}</button>
        </div>
        {on === false && <p className="hint">{t("Built-in web search needs a TAVILY_API_KEY in the server’s .env file, so this opens a normal search in a new tab instead.")}</p>}
      </div>
    );
  return (
    <div className="web-res">
      {st.phase === 'processing' && <div className="web-proc"><div className="dots"><i /><i /><i /></div> {t("Searching the web…")}</div>}
      {st.phase === 'error' && <><p className="warnline">{st.message}</p><a className="btn sm" href={st.searchLink} target="_blank" rel="noreferrer"><Icon name="search" size={14} /> {t("Open a web search")}</a></>}
      {st.phase === 'done' && (
        <>
          <span className="d-tag gen">{t("From the web, not your class or textbook")}</span>
          {st.text ? <p className="a-text">{st.text}</p> : <p className="a-text muted">{st.note || 'Here are the top web results.'}</p>}
          <div className="web-src">
            <span className="lbl">{t("Sources, tap to open")}</span>
            {st.sources?.slice(0, 4).map((s) => <a key={s.url} className="web-link" href={s.url} target="_blank" rel="noreferrer"><b>{s.title || host(s.url)}</b><span>{host(s.url)}</span><Icon name="arrow" size={13} /></a>)}
          </div>
          {st.text && <button className="mini listen" onClick={() => speak(st.text, lang)} aria-label={t("Read this answer aloud")}><Icon name="volume" size={13} /> {t("Listen")}</button>}
        </>
      )}
    </div>
  );
}
