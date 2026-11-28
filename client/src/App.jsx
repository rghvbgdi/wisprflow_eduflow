import { useEffect, useState } from 'react';
import Home from './Home.jsx';
import Join from './Join.jsx';
import Live from './Live.jsx';
import Review from './Review.jsx';
import Split from './Split.jsx';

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
  if ((m = path.match(/^\/live\/([^/]+)/))) {
    view = <Live key={m[1] + query.src} lessonId={m[1]} lang={query.lang || 'en'} mode={query.mode || 'room'} source={query.src || 'demo'} onBack={() => nav('/')} goReview={(id) => nav(`/review/${id}?lang=${query.lang || 'en'}`)} />;
  } else if ((m = path.match(/^\/review\/([^/]+)/))) view = <Review key={m[1]} nav={nav} lessonId={m[1]} query={query} />;
  else if (path.startsWith('/join')) view = <Join key={JSON.stringify(query)} nav={nav} query={query} />;
  else if (path.startsWith('/split')) view = <Split nav={nav} />;
  else view = <Home nav={nav} />;
  return (
    <>
      <nav className="topbar"><a href="#/" className="brand"><span className="logo" aria-hidden /> EduFlow</a><span className="topnote">Voice-first classroom companion · English ⇄ हिन्दी</span></nav>
      {view}
    </>
  );
}
