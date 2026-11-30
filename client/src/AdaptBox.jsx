import { t } from './i18n.jsx';
import { useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { post } from './api.js';
import { speak } from './engine.js';

const LANGS = ['Hindi', 'English', 'Spanish', 'French', 'German', 'Japanese', 'Bengali', 'Tamil', 'Telugu', 'Marathi'];
const CODE = { hindi: 'hi', english: 'en', bengali: 'bn', tamil: 'ta', telugu: 'te', marathi: 'mr' };

/**
 * Agent 1's answer stays exactly as it is (the default view). "Answer in my language" is optional: it calls Agent 2 only
 * when the student presses Generate, passing Agent 1's answer. Changing language reuses Agent 1's answer and calls only Agent 2.
 * Everything lives on the item (session state), so re-renders never call the model; results are remembered per language.
 */
export default function AdaptBox({ item, lang, patchItem }) {
  const r = item.r;
  const st = item.adapt || { view: 'original', pick: '', results: {} };
  const busy = useRef(false); // guards double clicks / re-renders
  const [custom, setCustom] = useState('');
  const BASE = { view: 'original', pick: '', results: {} };
  const upd = (f) => patchItem(item.id, (x) => ({ adapt: f(x.adapt || BASE) })); // always from the latest state
  const set = (p) => upd((a) => ({ ...a, ...p }));
  const setResult = (key, v) => upd((a) => ({ ...a, shown: key, results: { ...a.results, [key]: v } }));
  const chosen = (custom.trim() || st.pick || '').trim();

  async function generate() {
    if (!chosen || busy.current) return;
    const key = chosen.toLowerCase();
    if (st.results[key]?.phase === 'done') { set({ shown: key }); return; } // already generated: no new call
    busy.current = true;
    setResult(key, { phase: 'processing' });
    try {
      const a = await post('/api/book/adapt', { question: item.q, answer: r.text, citations: r.citations || [], language: chosen });
      setResult(key, { phase: 'done', ...a });
    } catch (e) {
      setResult(key, { phase: 'error', message: e.data?.message || 'Could not reach the server. Please try again.' });
    } finally { busy.current = false; }
  }

  const shown = st.shown && st.results[st.shown];
  const processing = Object.values(st.results).some((x) => x.phase === 'processing');
  return (
    <div className="adapt">
      <div className="adapt-tabs" role="tablist" aria-label={t("Choose how to read the answer")}>
        <button role="tab" aria-selected={st.view === 'original'} className={st.view === 'original' ? 'on' : ''} onClick={() => set({ view: 'original' })}>{t("Original book answer")}</button>
        <button role="tab" aria-selected={st.view === 'language'} className={st.view === 'language' ? 'on' : ''} onClick={() => set({ view: 'language' })}><Icon name="globe" size={13} /> {t("Translate / Explain in My Language")}</button>
      </div>

      {st.view === 'original' && <p className="a-text">{r.text}</p>}

      {st.view === 'language' && (
        <div className="adapt-body">
          <span className="lbl">{t("Choose a language")}</span>
          <div className="chips wrap">
            {LANGS.map((l) => <button key={l} className={'chip' + (!custom.trim() && st.pick === l ? ' on' : '')} onClick={() => { setCustom(''); set({ pick: l }); }}>{l}</button>)}
          </div>
          <input className="adapt-other" value={custom} onChange={(e) => setCustom(e.target.value.slice(0, 40))} placeholder={t("Or type another language, e.g. Gujarati")} aria-label={t("Another language")} />
          <button className="btn primary sm" onClick={generate} disabled={!chosen || processing}><Icon name="sparkle" size={14} /> Generate Answer{chosen ? ` in ${chosen}` : ''}</button>
          {!chosen && <p className="hint">{t("Pick a language first. Only then will the answer be adapted.")}</p>}

          {shown?.phase === 'processing' && <div className="web-proc"><div className="dots"><i /><i /><i /></div> {t("Adapting the answer…")}</div>}
          {shown?.phase === 'error' && <p className="warnline">{shown.message}</p>}
          {shown?.phase === 'done' && (
            <div className="adapt-result">
              <span className="d-tag gen">Answer in {shown.language}</span>
              <p className="a-text">{shown.text}</p>
              <span className="hint">{t("Adapted from the book answer above, which is unchanged. No new facts were added.")}</span>
              <button className="mini listen" onClick={() => speak(shown.text, CODE[shown.language.toLowerCase()] || 'en')}><Icon name="volume" size={13} /> {t("Listen")}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
