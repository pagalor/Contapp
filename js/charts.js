import { fmtEur, fmtEur0 } from './expr.js';
import { anima, animazioniAttive, conta, ritardoCascata, vibra } from './ui.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function niceTicks(min, max, count = 4) {
  if (min === max) { max = min + 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

const shortNum = (v) => {
  const a = Math.abs(v);
  if (a >= 1000) return (v / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + 'k';
  return v.toLocaleString('it-IT', { maximumFractionDigits: 0 });
};

// Barre raggruppate. series: [{ name, cls, values[], clsOf? }], labels[]; clsOf(valore) sceglie la classe di ogni barra (es. saldo positivo o negativo)
// Le barre crescono dalla base la prima volta che il grafico compare (vedi «Animazioni» in fondo); key come per donut.
export function bars({ width, height = 220, labels, series, onClick, key = '' }) {
  const padL = 40, padR = 8, padT = 10, padB = 24;
  const W = Math.max(width, 280), H = height;
  const all = series.flatMap((s) => s.values);
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const sy = (v) => padT + (H - padT - padB) * (1 - (v - y0) / (y1 - y0));
  const groupW = (W - padL - padR) / labels.length;
  const gap = Math.max(4, groupW * 0.3);
  const barW = Math.max(2, Math.min(18, (groupW - gap) / series.length)); // capsule accostate, come le barre del logo
  const inizio = (groupW - series.length * barW) / 2;
  let g = '';
  for (const t of ticks) {
    g += `<line class="grid${t === 0 ? ' zero' : ''}" x1="${padL}" x2="${W - padR}" y1="${sy(t)}" y2="${sy(t)}"/>`;
    g += `<text class="axis" x="${padL - 6}" y="${sy(t) + 4}" text-anchor="end">${shortNum(t)}</text>`;
  }
  const every = labels.length > 16 ? Math.ceil(labels.length / 12) : 1;
  labels.forEach((lab, i) => {
    const gx = padL + i * groupW + inizio;
    series.forEach((s, k) => {
      const v = s.values[i] || 0;
      const y = sy(Math.max(v, 0)), h = Math.abs(sy(v) - sy(0));
      g += `<rect class="bar ${s.clsOf ? s.clsOf(v) : s.cls}${v < 0 ? ' giu' : ''}" x="${(gx + k * barW).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(h, v ? 1 : 0).toFixed(1)}"
        rx="${(barW / 2).toFixed(1)}" style="--i:${i}" data-tip="${esc(lab + ': ' + s.name + ' ' + fmtEur(v))}"${onClick ? ` data-idx="${i}"` : ''}/>`;
    });
    if (i % every === 0) g += `<text class="axis" x="${(gx + series.length * barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${esc(lab)}</text>`;
  });
  return `<svg class="chart pre" data-key="${esc(key)}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${g}</svg>`;
}

// Linea con area (es. saldo cumulato). points: [{ label, value }]
// Il grafico è interattivo (mouse, tocco, frecce): vedi bindTimeHover.
// La linea si disegna da sinistra la prima volta che compare, poi entra l'area (vedi «Animazioni» in fondo).
export function line({ width, height = 200, points, cls = 'line-in', key = '' }) {
  const padL = 46, padR = 10, padT = 12, padB = 24;
  const W = Math.max(width, 280), H = height;
  if (!points.length) return '';
  const vals = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const sy = (v) => padT + (H - padT - padB) * (1 - (v - y0) / (y1 - y0));
  const step = points.length > 1 ? (W - padL - padR) / (points.length - 1) : 0;
  const sx = (i) => padL + i * step;
  let g = '';
  for (const t of ticks) {
    g += `<line class="grid${t === 0 ? ' zero' : ''}" x1="${padL}" x2="${W - padR}" y1="${sy(t)}" y2="${sy(t)}"/>`;
    g += `<text class="axis" x="${padL - 6}" y="${sy(t) + 4}" text-anchor="end">${shortNum(t)}</text>`;
  }
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(p.value).toFixed(1)}`).join('');
  const area = `${d}L${sx(points.length - 1).toFixed(1)},${sy(Math.max(0, y0))}L${sx(0)},${sy(Math.max(0, y0))}Z`;
  g += `<path class="area ${cls}" d="${area}"/><path class="stroke ${cls}" d="${d}" pathLength="1"/>`;
  const useShort = points.some((p) => p.short !== undefined);
  const every = points.length > 14 ? Math.ceil(points.length / 10) : 1;
  points.forEach((p, i) => {
    // un pallino per ogni punto (mese), come prima del nuovo stile; quello scelto è più grande, con il bordo
    g += `<circle class="dot pt ${cls}" cx="${sx(i).toFixed(1)}" cy="${sy(p.value).toFixed(1)}" r="${points.length > 40 ? 2 : 3.5}"/>`;
    const lab = useShort ? p.short : (i % every === 0 ? p.label : '');
    if (lab) g += `<text class="axis" x="${sx(i)}" y="${H - 6}" text-anchor="middle">${esc(lab)}</text>`;
  });
  g += `<line class="cross" x1="0" x2="0" y1="${padT}" y2="${H - padB}" hidden/><circle class="dot total ${cls}" r="6" hidden/>`;
  const xs = points.map((_, i) => sx(i).toFixed(1)).join(','), ys = points.map((p) => sy(p.value).toFixed(1)).join(',');
  return `<svg class="chart interactive pre" data-key="${esc(key)}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" tabindex="0"
    data-xs="${xs}" data-ys="${ys}">${g}</svg>`;
}

// Aree impilate su asse temporale reale. points: [{ date: 'YYYY-MM-DD', parts: [{ key, cls, value, name }] }]
// Il grafico è interattivo: vedi bindTimeHover.
// Come line: i bordi delle fasce si disegnano da sinistra, poi entrano le fasce.
export function stackedTime({ width, height = 230, points, markers = [], key = '' }) {
  const padL = 46, padR = 12, padT = 12, padB = 24;
  const W = Math.max(width, 280), H = height;
  if (!points.length) return '';
  const t = points.map((p) => new Date(p.date + 'T12:00:00').getTime());
  const tMin = t[0], tMax = t[t.length - 1] === tMin ? tMin + 864e5 : t[t.length - 1];
  const totals = points.map((p) => p.parts.reduce((s, x) => s + x.value, 0));
  const ticks = niceTicks(0, Math.max(...totals, 1));
  const y1 = ticks[ticks.length - 1];
  const sx = (ms) => padL + (W - padL - padR) * ((ms - tMin) / (tMax - tMin));
  const sy = (v) => padT + (H - padT - padB) * (1 - v / y1);
  let g = '';
  for (const tk of ticks) {
    g += `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${sy(tk)}" y2="${sy(tk)}"/>`;
    g += `<text class="axis" x="${padL - 6}" y="${sy(tk) + 4}" text-anchor="end">${shortNum(tk)}</text>`;
  }
  // asse del tempo: anni se il periodo è lungo, altrimenti mesi
  const spanMonths = (tMax - tMin) / (30.44 * 864e5);
  if (spanMonths > 36) {
    const y0 = new Date(tMin).getFullYear(), yEnd = new Date(tMax).getFullYear();
    for (let y = y0; y <= yEnd + 1; y++) {
      const ms = new Date(y, 0, 1).getTime();
      if (ms < tMin || ms > tMax) continue;
      g += `<line class="grid year" x1="${sx(ms)}" x2="${sx(ms)}" y1="${padT}" y2="${H - padB}"/>`;
      g += `<text class="axis" x="${sx(ms) + 4}" y="${H - 6}">${y}</text>`;
    }
  } else {
    const every = spanMonths > 18 ? 3 : spanMonths > 9 ? 2 : 1;
    const d0 = new Date(tMin);
    let lastX = -Infinity, first = true;
    for (let i = 0; i < 40; i++) {
      const d = new Date(d0.getFullYear(), d0.getMonth() + i, 1);
      const ms = d.getTime();
      if (ms > tMax) break;
      if (ms < tMin || (d.getMonth() % every)) continue;
      const x = sx(ms);
      if (x - lastX < 34) continue;
      lastX = x;
      const mese = d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', '');
      g += `<line class="grid year" x1="${x}" x2="${x}" y1="${padT}" y2="${H - padB}"/>`;
      g += `<text class="axis" x="${x + 4}" y="${H - 6}">${mese}${d.getMonth() === 0 || first ? ' ' + String(d.getFullYear()).slice(2) : ''}</text>`;
      first = false;
    }
  }
  for (const mk of markers) {
    const ms = new Date(mk.date + 'T12:00:00').getTime();
    if (ms < tMin || ms > tMax) continue;
    g += `<line class="marker" x1="${sx(ms)}" x2="${sx(ms)}" y1="${padT}" y2="${H - padB}"/>`;
    // l'etichetta va dal lato con più spazio, così non copre i valori dell'asse a sinistra
    const aDestra = sx(ms) < W / 2;
    g += `<text class="axis marker-label" x="${sx(ms) + (aDestra ? 6 : -6)}" y="${padT + 12}" text-anchor="${aDestra ? 'start' : 'end'}">${esc(mk.label)}</text>`;
  }
  const keys = points[0].parts.map((p) => p.key);
  let base = points.map(() => 0);
  keys.forEach((key, k) => {
    const top = points.map((p, i) => base[i] + (p.parts[k]?.value || 0));
    const up = points.map((p, i) => `${i ? 'L' : 'M'}${sx(t[i]).toFixed(1)},${sy(top[i]).toFixed(1)}`).join('');
    const down = points.map((p, i) => `L${sx(t[i]).toFixed(1)},${sy(base[i]).toFixed(1)}`).reverse().join('');
    const cls = points[0].parts[k].cls;
    g += `<path class="stack ${cls}" d="${up}${down}Z"/>`;
    g += `<path class="stroke ${cls}" d="${up}" pathLength="1"/>`;
    base = top;
  });
  // linea di guida e punto del valore selezionato (spostati da bindTimeHover)
  g += `<line class="cross" x1="0" x2="0" y1="${padT}" y2="${H - padB}" hidden/><circle class="dot total" r="6" hidden/>`;
  const xs = t.map((ms) => sx(ms).toFixed(1)).join(','), ys = totals.map((v) => sy(v).toFixed(1)).join(',');
  return `<svg class="chart interactive pre" data-key="${esc(key)}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" tabindex="0"
    data-xs="${xs}" data-ys="${ys}">${g}</svg>`;
}

// Rende interattivo un grafico di stackedTime o di line: passando il mouse, toccando o con le frecce
// si sceglie il punto più vicino; onPick(indice) riceve l'indice, oppure null quando la selezione finisce.
export function bindTimeHover(box, onPick) {
  const svg = box.querySelector('svg.interactive');
  if (!svg) return;
  const xs = svg.dataset.xs.split(',').map(Number), ys = svg.dataset.ys.split(',').map(Number);
  const cross = svg.querySelector('.cross'), dot = svg.querySelector('.dot.total');
  const W = svg.viewBox.baseVal.width;
  let cur = null;
  // tocco = true quando il punto lo sceglie il dito: ogni punto nuovo vibra 'scatto' (VIBRAZIONI.md)
  const show = (i, tocco = false) => {
    if (tocco && i !== cur) vibra('scatto');
    cur = i;
    // si sposta con transform, così linea e punto scorrono (transizione in style.css) invece di saltare
    cross.style.transform = `translateX(${xs[i]}px)`;
    dot.style.transform = `translate(${xs[i]}px, ${ys[i]}px)`;
    cross.removeAttribute('hidden'); dot.removeAttribute('hidden');
    onPick(i);
  };
  const clear = () => { cur = null; cross.setAttribute('hidden', ''); dot.setAttribute('hidden', ''); onPick(null); };
  const near = (e) => {
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) * (W / r.width);
    let best = 0;
    xs.forEach((v, i) => { if (Math.abs(v - x) < Math.abs(xs[best] - x)) best = i; });
    return best;
  };
  svg.addEventListener('pointerdown', (e) => show(near(e), e.pointerType !== 'mouse'));
  svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons || e.pointerType === 'touch') show(near(e), e.pointerType !== 'mouse'); });
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') clear(); });
  svg.addEventListener('blur', clear);
  svg.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) { if (e.key === 'Escape') clear(); return; }
    e.preventDefault();
    show(Math.max(0, Math.min(xs.length - 1, (cur ?? (step < 0 ? xs.length : -1)) + step)));
  });
}

// Torta ad anello, come gli anelli di Google Health: anello sottile su un binario grigio, fette con le estremità tonde
// e un po' di spazio tra l'una e l'altra, al centro tre righe (etichetta piccola, valore grande, riga sotto). slices: [{ label, value, color }].
// Con `toggle` il centro è un pulsante (classe .donut-hit) per aprire i dettagli sotto la torta; la riga sotto
// finisce con una freccia (.donut-chev) che diventa ▴ quando i dettagli sono aperti.
// La torta si "chiude" (animazione) la prima volta che compare scorrendo la pagina: vedi animateDonuts.
// `key` identifica la torta: se è già stata animata in questa pagina, non si ripete a ogni ridisegno.
// `valore` (il numero scritto in center, in euro interi) fa contare il totale da zero la prima volta che compare.
// Lo spessore delle fette è in --sw, così la fetta toccata si ingrossa (style.css).
let donutSeq = 0;
export function donut({ size = 200, slices, center = '', label = '', sub = '', toggle = false, key = '', valore }) {
  const tot = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  if (!tot) return '';
  const R = size / 2 - 2, cx = size / 2, cy = size / 2;
  const sw = R * 0.24, r0 = R - sw, rm = R - sw / 2;
  const SPAZIO = 3.5 / rm; // circa 3,5 px di spazio tra le fette, lungo il centro dell'anello
  const maskId = `donut-m${++donutSeq}`;
  let a = -Math.PI / 2, g = '';
    const pt = (rad, ang) => `${(cx + rad * Math.cos(ang)).toFixed(2)},${(cy + rad * Math.sin(ang)).toFixed(2)}`;
  const vive = slices.filter((s) => s.value > 0);
  for (const s of vive) {
    const frac = s.value / tot;
    const tip = `${s.label}: ${fmtEur(s.value)} (${(frac * 100).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%)`;
    const b = a + frac * 2 * Math.PI;
    if (vive.length === 1) {
      g += `<circle class="slice" cx="${cx}" cy="${cy}" r="${rm}" fill="none" style="stroke:${s.color};--sw:${sw.toFixed(2)}px" data-tip="${esc(tip)}"/>`;
      break;
    }
    // La fetta si disegna ristretta di k (raggi e lati) e poi si contorna con un tratto largo 2k e giunti tondi:
    // con k = metà dello spessore le estremità sono semicerchi. Le fette piccole diventano un puntino.
    const lung = (b - a - SPAZIO) * rm;
    const k = Math.max(0.6, Math.min(sw / 2 - 0.3, lung / 2));
    const ro = R - k, ri = r0 + k;
    let ao = a + SPAZIO / 2 + k / ro, bo = b - SPAZIO / 2 - k / ro, ai = a + SPAZIO / 2 + k / ri, bi = b - SPAZIO / 2 - k / ri;
    if (bo < ao) ao = bo = (a + b) / 2;
    if (bi < ai) ai = bi = (a + b) / 2;
    const large = bo - ao > Math.PI ? 1 : 0;
    g += `<path class="slice" d="M${pt(ro, ao)} A${ro},${ro} 0 ${large} 1 ${pt(ro, bo)} L${pt(ri, bi)} A${ri},${ri} 0 ${large} 0 ${pt(ri, ai)} Z"
      style="fill:${s.color};stroke:${s.color};--sw:${(2 * k).toFixed(2)}px;stroke-linejoin:round" data-tip="${esc(tip)}"/>`;
    a = b;
  }
  const mask = `<mask id="${maskId}"><circle class="donut-sweep" cx="${cx}" cy="${cy}" r="${size / 4}" fill="none" stroke="#fff"
    stroke-width="${size / 2}" pathLength="100" transform="rotate(-90 ${cx} ${cy})"/></mask>`;
  let html = `<defs>${mask}</defs><circle class="donut-track" cx="${cx}" cy="${cy}" r="${rm}" fill="none" stroke-width="${sw}"/>
    <g mask="url(#${maskId})">${g}</g>`;
  if (toggle) html += `<circle class="donut-hit" cx="${cx}" cy="${cy}" r="${r0 - 4}" tabindex="0" role="button" aria-expanded="false" aria-label="Mostra o nascondi le voci"/>`;
  const righe = [label && `<tspan class="donut-lab" x="${cx}" dy="0">${esc(label)}</tspan>`,
    `<tspan class="donut-tot" x="${cx}" dy="${label ? 27 : 0}"${Number.isFinite(valore) ? ` data-val="${valore}"` : ''}>${esc(center)}</tspan>`,
    (sub || toggle) && `<tspan class="donut-sub" x="${cx}" dy="21">${esc(sub)}${toggle ? `${sub ? ' ' : ''}<tspan class="donut-chev">▾</tspan>` : ''}</tspan>`].filter(Boolean);
  const y0 = cy + 8 - ((label ? 27 : 0) + (righe.length > (label ? 2 : 1) ? 21 : 0)) / 2;
  html += `<text class="donut-txt" x="${cx}" y="${y0.toFixed(1)}" text-anchor="middle">${righe.join('')}</text>`;
  return `<svg class="donut pre" data-key="${esc(key)}" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img">${html}</svg>`;
}

// ---------------------------------------------------------------- Animazioni (ANIMAZIONI.md, «Grafici»)
// Torte, barre e linee (svg con la classe .pre) si animano la prima volta che entrano nello schermo: ricevono .go e
// le regole di style.css le fanno crescere o disegnare. Con .seen compaiono già complete: grafico con la stessa key
// già animato in questa pagina (ridisegno dopo una modifica), ridisegno automatico o movimento ridotto.
// Si installa una sola volta e osserva la pagina: i grafici creati dopo (ridisegni, riquadri aperti) si trovano da soli.
const animate = new Set();
function avvia(svg) {
  const key = svg.dataset.key;
  const gia = key && animate.has(key);
  if (key) animate.add(key);
  if (gia || !animazioniAttive()) { svg.classList.add('seen', 'go'); return; }
  svg.classList.add('go');
  // il totale al centro della torta conta da zero, come gli importi principali
  const tot = svg.querySelector('.donut-tot[data-val]');
  if (tot) conta(tot, 0, Number(tot.dataset.val), fmtEur0);
}
function initAnimazioni() {
  if (typeof document === 'undefined') return;
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        avvia(e.target);
      }
    }, { threshold: 0.35 })
    : null;
  const watch = (el) => {
    if (el.nodeType !== 1) return;
    const list = el.matches?.('svg.pre') ? [el] : [...(el.querySelectorAll?.('svg.pre') || [])];
    for (const s of list) {
      if (s.dataset.watched || s.classList.contains('go')) continue; // .go: già sistemato (adattaBarre)
      s.dataset.watched = '1';
      // già animato in questa pagina o ridisegno automatico: si mostra subito, senza lampi
      if (!io || (s.dataset.key && animate.has(s.dataset.key)) || !animazioniAttive()) avvia(s);
      else io.observe(s);
    }
  };
  new MutationObserver((muts) => { for (const m of muts) m.addedNodes.forEach(watch); })
    .observe(document.documentElement, { childList: true, subtree: true });
  watch(document.documentElement);
  // cambiando pagina (mese, anno…) i grafici possono animarsi di nuovo
  window.addEventListener('hashchange', () => animate.clear());
}
initAnimazioni();

// Cambio di periodo (per esempio da un anno all'altro nel Riepilogo): le barre non ripartono da zero ma passano
// dall'altezza di prima a quella nuova. barrePrima(box) fotografa le barre prima del ridisegno, adattaBarre(box, prima)
// le anima dopo. Le barre nuove (più mesi di prima) crescono dalla base.
export function barrePrima(box) {
  return [...(box?.querySelectorAll('svg.chart .bar') || [])].map((r) => ({ y: +r.getAttribute('y'), h: +r.getAttribute('height') }));
}
export function adattaBarre(box, prima) {
  const svg = box?.querySelector('svg.chart.pre');
  if (!svg || !prima?.length || !animazioniAttive()) return;
  svg.classList.add('go', 'seen'); // niente crescita da zero in CSS
  if (svg.dataset.key) animate.add(svg.dataset.key);
  svg.querySelectorAll('.bar').forEach((r, i) => {
    const y1 = +r.getAttribute('y'), h1 = +r.getAttribute('height');
    const o = prima[i];
    if (h1 < 0.5) return;
    let da = 'scaleY(0)';
    if (o) {
      // il bordo che resta fermo (la base) è in basso per le barre positive, in alto per quelle negative (.giu)
      const giu = r.classList.contains('giu');
      const sposta = giu ? o.y - y1 : (o.y + o.h) - (y1 + h1);
      da = `translateY(${sposta.toFixed(1)}px) scaleY(${Math.max(o.h, 0) / h1})`;
    }
    anima(r, [{ transform: da }, { transform: 'none' }], { durata: '--t-lively', curva: '--e-lively', fill: 'backwards',
      ritardo: ritardoCascata(Number(r.style.getPropertyValue('--i')) || 0) });
  });
}
