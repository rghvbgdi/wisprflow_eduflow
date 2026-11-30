import { t } from './i18n.jsx';
import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

/* Draws the validated diagram description from /api/diagram as inline SVG (no libraries). Colours come from the theme. */
const wrap = (text, n = 16) => {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > n && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
};
const Text = ({ x, y, lines, anchor = 'middle', size = 13, weight = 600, fill = 'currentColor' }) => (
  <text x={x} y={y - ((lines.length - 1) * size * 0.6)} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={fill} className="dg-text">
    {lines.map((l, i) => <tspan key={i} x={x} dy={i ? size * 1.2 : 0}>{l}</tspan>)}
  </text>
);
const Defs = () => (
  <defs><marker id="dg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="var(--accent)" /></marker></defs>
);

const VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], 'up-right': [0.7071, -0.7071], 'up-left': [-0.7071, -0.7071], 'down-right': [0.7071, 0.7071], 'down-left': [-0.7071, 0.7071] };

function FreeBody({ d }) {
  const cx = 200, cy = 150, bw = 100, bh = 64, len = 78;
  const used = {};
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label={d.title || 'Force diagram'}>
      <Defs />
      <rect x={cx - bw / 2} y={cy - bh / 2} width={bw} height={bh} rx="12" className="dg-box" />
      <Text x={cx} y={cy + 5} lines={wrap(d.object.label, 12)} size={14} />
      {d.forces.map((f, i) => {
        const [vx, vy] = VEC[f.dir];
        const n = used[f.dir] = (used[f.dir] || 0) + 1; // a second force in the same direction is drawn alongside, offset sideways
        const off = (n - 1) * 20 * (n % 2 ? -1 : 1);
        const px = -vy, py = vx;
        const sx = cx + vx * (vx ? bw / 2 : 0) + px * off;
        const sy = cy + vy * (vy ? bh / 2 : 0) + py * off;
        const ex = sx + vx * len, ey = sy + vy * len;
        const anchor = vx > 0.3 ? 'start' : vx < -0.3 ? 'end' : 'middle';
        const lx = ex + (vx > 0.3 ? 8 : vx < -0.3 ? -8 : 0), ly = ey + (vy > 0.3 ? 20 : vy < -0.3 ? -10 : vx ? -8 : 4);
        return (
          <g key={i}>
            <line x1={sx} y1={sy} x2={ex} y2={ey} className="dg-arrow" markerEnd="url(#dg-arrow)" />
            <Text x={lx} y={ly} lines={[f.label]} anchor={anchor} size={13} fill="var(--accent)" />
          </g>
        );
      })}
    </svg>
  );
}

function Flow({ d }) {
  const bh = 46, gap = 26, w = 300, h = d.steps.length * (bh + gap) - gap + 16;
  return (
    <svg viewBox={`0 0 ${w + 40} ${h}`} role="img" aria-label={d.title || 'Steps'}>
      <Defs />
      {d.steps.map((s, i) => {
        const y = 8 + i * (bh + gap);
        return (
          <g key={i}>
            {i > 0 && <line x1={20 + w / 2} y1={y - gap + 2} x2={20 + w / 2} y2={y - 3} className="dg-arrow" markerEnd="url(#dg-arrow)" />}
            <rect x="20" y={y} width={w} height={bh} rx="14" className={'dg-box' + (i === 0 ? ' first' : '')} />
            <circle cx="42" cy={y + bh / 2} r="11" className="dg-dot" />
            <text x="42" y={y + bh / 2 + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{i + 1}</text>
            <Text x={64} y={y + bh / 2 + (s.note ? -3 : 5)} lines={wrap(s.label, 28).slice(0, 1)} anchor="start" size={14} />
            {s.note && <Text x={64} y={y + bh / 2 + 14} lines={wrap(s.note, 40).slice(0, 1)} anchor="start" size={11} weight={500} fill="var(--muted)" />}
          </g>
        );
      })}
    </svg>
  );
}

function Concept({ d }) {
  const cx = 200, cy = 150, r = 108, n = d.nodes.length;
  return (
    <svg viewBox="0 0 400 300" role="img" aria-label={d.title || 'Concept map'}>
      {d.nodes.map((nd, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        const x = cx + Math.cos(a) * r * 1.25, y = cy + Math.sin(a) * r;
        return (
          <g key={i}>
            <line x1={cx} y1={cy} x2={x} y2={y} className="dg-line" />
            {nd.relation && <Text x={(cx + x) / 2} y={(cy + y) / 2 - 3} lines={[nd.relation]} size={10.5} weight={500} fill="var(--muted)" />}
            <rect x={x - 54} y={y - 20} width="108" height="40" rx="12" className="dg-box" />
            <Text x={x} y={y + 5} lines={wrap(nd.label, 14).slice(0, 2)} size={12} />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="44" className="dg-center" />
      <Text x={cx} y={cy + 5} lines={wrap(d.center.label, 11).slice(0, 3)} size={13} weight={700} fill="#fff" />
    </svg>
  );
}

function Graph({ d }) {
  const L = 52, T = 18, W = 320, H = 210;
  const xs = d.points.map((p) => p[0]), ys = d.points.map((p) => p[1]);
  const pad = (a, b) => (a === b ? [a - 1, b + 1] : [a, b]);
  let [x0, x1] = pad(Math.min(...xs), Math.max(...xs)); let [y0, y1] = pad(Math.min(...ys), Math.max(...ys));
  if (x0 > 0) x0 = 0; if (y0 > 0) y0 = 0;
  const X = (v) => L + ((v - x0) / (x1 - x0 || 1)) * W, Y = (v) => T + H - ((v - y0) / (y1 - y0 || 1)) * H;
  const pts = [...d.points].sort((a, b) => a[0] - b[0]);
  const f = (v) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v * 10) / 10) : v.toFixed(1));
  return (
    <svg viewBox={`0 0 ${L + W + 24} ${T + H + 50}`} role="img" aria-label={d.title || 'Graph'}>
      <line x1={L} y1={T} x2={L} y2={T + H} className="dg-axis" /><line x1={L} y1={T + H} x2={L + W} y2={T + H} className="dg-axis" />
      <polyline points={pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')} className="dg-plot" fill="none" />
      {pts.map((p, i) => <circle key={i} cx={X(p[0])} cy={Y(p[1])} r="4" className="dg-dot" />)}
      <text x={L} y={T + H + 16} fontSize="11" textAnchor="middle" fill="var(--muted)">{f(x0)}</text><text x={L + W} y={T + H + 16} fontSize="11" textAnchor="end" fill="var(--muted)">{f(x1)}</text>
      <text x={L - 6} y={T + H} fontSize="11" textAnchor="end" fill="var(--muted)">{f(y0)}</text><text x={L - 6} y={T + 8} fontSize="11" textAnchor="end" fill="var(--muted)">{f(y1)}</text>
      <text x={L + W / 2} y={T + H + 38} fontSize="12.5" fontWeight="600" textAnchor="middle" fill="currentColor">{d.xLabel}</text>
      <text transform={`translate(12 ${T + H / 2}) rotate(-90)`} fontSize="12.5" fontWeight="600" textAnchor="middle" fill="currentColor">{d.yLabel}</text>
    </svg>
  );
}

const DRAW = { free_body: FreeBody, flow: Flow, concept: Concept, graph: Graph };
export function DiagramSvg({ d }) { const C = DRAW[d.type]; return C ? <C d={d} /> : null; }

/** A finished diagram: title, picture, caption, and where it came from. */
export function DiagramCard({ d, time, onClose, big }) {
  return (
    <figure className={'dg-card' + (big ? ' big' : '')}>
      <figcaption className="dg-head"><span><Icon name="sparkle" size={13} /> {d.title || 'Diagram'}</span>{time && <em>drawn from {time}</em>}</figcaption>
      <div className="dg-art"><DiagramSvg d={d} /></div>
      {d.caption && <p className="dg-cap">{d.caption}</p>}
      {onClose && <button className="mini" onClick={onClose}>{t("Hide")}</button>}
    </figure>
  );
}

/** Under a line of the class: "Draw this" → loading → card (or an honest "can't draw this"). */
export function LineDiagram({ seg, onDraw, ready, time }) {
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!big) return;
    const k = (e) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [big]);
  const g = seg.diagram;
  if (!g) {
    if (!onDraw || String(seg.text || '').trim().length < 15) return null;
    return <button className="find-btn draw" onClick={() => onDraw(seg)} disabled={!ready} title={ready ? 'Turn this line into a diagram' : 'Needs the AI key'}><Icon name="sparkle" size={12} /> {t("Draw this")}</button>;
  }
  if (g === 'loading') return <span className="find-state"><span className="dots"><i /><i /><i /></span> {t("Drawing…")}</span>;
  if (g.error) return <span className="find-state">{g.error} · <button className="link" onClick={() => onDraw(seg)}>{t("try again")}</button></span>;
  if (g.type === 'none') return <span className="find-state" title={g.reason}>{t("Nothing to draw here ·")} <span className="muted">{g.reason}</span></span>;
  return (
    <>
      <div className="line-dg" onClick={() => setBig(true)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setBig(true)} title={t("Tap to enlarge")}><DiagramCard d={g} time={time} /></div>
      {big && <div className="viewer-back" onMouseDown={(e) => e.target === e.currentTarget && setBig(false)}><div className="dg-modal"><DiagramCard big d={g} time={time} onClose={() => setBig(false)} /></div></div>}
    </>
  );
}
