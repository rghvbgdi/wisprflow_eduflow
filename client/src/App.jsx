import { useEffect, useState } from 'react';
import Landing from './Landing.jsx';
import Setup from './Setup.jsx';
import Room from './Room.jsx';
import Lessons, { LessonPage } from './Lessons.jsx';
import Icon from './Icon.jsx';
import Teacher from './Teacher.jsx';
import Plan from './Plan.jsx';
import { activeClass } from './room/roomSession.js';
import { I18nProvider } from './i18n.jsx';

function parse() {
  const h = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = h.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs)) };
}

export default function App() {
  const [route, setRoute] = useState(parse());
  useEffect(() => {
    const on = () => { setRoute(parse()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const nav = (p) => { window.location.hash = p; };
  const { path, query } = route;
  let m;
  let view;
  if (path.startsWith('/setup')) view = <Setup nav={nav} />;
  else if (path.startsWith('/room')) view = <Room key={JSON.stringify(query)} query={query} nav={nav} />;
  else if ((m = path.match(/^\/lesson\/([^/]+)/))) view = <LessonPage key={m[1]} id={m[1]} query={query} nav={nav} />;
  else if (path.startsWith('/plan')) view = <Plan nav={nav} query={query} />;
  else if (path.startsWith('/teacher')) view = <Teacher />;
  else if (path.startsWith('/lessons')) view = <Lessons nav={nav} />;
  else view = <Landing nav={nav} />;
  return (
    <I18nProvider>
      <nav className="topbar">
        <a href="#/" className="brand"><span className="logo" aria-hidden /> EduFlow</a>
        <span className="toplinks">{!path.startsWith('/room') && <a href={activeClass()?.hash || '#/setup'} className="toplink back-class"><Icon name="mic" size={15} /> {activeClass() ? 'Back to class' : 'Start a class'}</a>}<a href="#/teacher" className="toplink"><Icon name="users" size={15} /> Teacher view</a><a href="#/lessons" className="toplink"><Icon name="book" size={15} /> Saved lessons</a></span>
      </nav>
      {view}
    </I18nProvider>
  );
}
