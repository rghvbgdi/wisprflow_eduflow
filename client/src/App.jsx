import { useEffect, useState } from 'react';
import Landing from './Landing.jsx';
import Demo from './Demo.jsx';
import Setup from './Setup.jsx';
import Room from './Room.jsx';
import Lessons, { LessonPage } from './Lessons.jsx';
import Icon from './Icon.jsx';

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
  if (path.startsWith('/demo')) view = <Demo key={JSON.stringify(query)} nav={nav} />;
  else if (path.startsWith('/setup')) view = <Setup nav={nav} />;
  else if (path.startsWith('/room')) view = <Room key={JSON.stringify(query)} query={query} nav={nav} />;
  else if ((m = path.match(/^\/lesson\/([^/]+)/))) view = <LessonPage key={m[1]} id={m[1]} query={query} nav={nav} />;
  else if (path.startsWith('/lessons')) view = <Lessons nav={nav} />;
  else view = <Landing nav={nav} />;
  return (
    <>
      <nav className="topbar">
        <a href="#/" className="brand"><span className="logo" aria-hidden /> EduFlow</a>
        <a href="#/lessons" className="toplink"><Icon name="book" size={15} /> Saved lessons</a>
      </nav>
      {view}
    </>
  );
}
