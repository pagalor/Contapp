import * as store from './store.js';
import * as M from './model.js';
import * as C from './charts.js';
import { parseAmount, fmt, fmtEur, fmtEur0, fmtSigned, plain, round2 } from './expr.js';
import { esc, $, $$, toast, modal, confirmBox, contaImporti, vibra } from './ui.js';
import { transferDialog } from './dialogs.js';
import { dateInput, setPick } from './datepick.js';
import * as G from './gruppi.js';

let root;
export const fmtDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
export const fmtDateShort = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

export function render(el) { root = el; draw(); }
export function redraw() { if (root && root.isConnected) draw(); }

function groupsIn(ids) {
  return M.GRUPPI.map(([g]) => g).filter((g) => M.accounts(true).some((c) => c.data.gruppo === g && ids.has(c.id)));
}

// Disegna la pagina; l'importo principale conta (ui.contaImporti)
function draw() { drawPagina(); contaImporti(root); }
function drawPagina() {
  const auto = M.autoAttivo();
  root.innerHTML = `
    <section class="patrimonio">
      <header class="page-head">
        <h1>Patrimonio</h1>
        <div class="btn-row">
          ${auto ? '<button class="btn ghost" data-act="trasf">Trasferimento</button>' : ''}
          <button class="btn ghost" data-act="rilev">Rilevazione manuale</button>
          <a class="btn ${auto ? 'ghost' : 'primary'}" href="#conti">Fondi</a>
        </div>
      </header>
      ${auto ? autoHTML() : setupHint()}
      <div id="pat-chart"></div>
      ${historyHTML()}
    </section>`;
  drawChart();
  bind();
}

function setupHint() {
  return `<div class="card intro">
    <h2>Calcolo automatico non ancora attivo</h2>
    <p>Indica quanto c'è in ogni fondo (contanti, conti, crypto…) a una certa data: da quel giorno in poi ogni entrata, uscita e trasferimento
    li aggiorna da sola, e l'app ti avvisa quando un fondo scende sotto il suo target.</p>
    <a class="btn primary" href="#conti">Configura i fondi</a>
  </div>`;
}

function autoHTML() {
  const inizio = M.cfg().inizio;
  const bal = M.balances();
  const tot = M.totaleGruppi(bal);
  const start = M.totaleGruppi(M.balances(inizio));
  const accs = M.accounts(true).filter((c) => !c.data.archiviato || Math.abs(bal.get(c.id) || 0) > 0.005);
  const groups = groupsIn(new Set(accs.map((c) => c.id))).sort((a, b) => (tot.gruppi[b] || 0) - (tot.gruppi[a] || 0));
  const senza = M.senzaConto();
  // totale = fondi + investimenti; netto = totale + crediti − debiti − rate da pagare
  const pn = M.patrimonioNetto(bal);
  const inv = M.riepilogoInvestimenti();
  const varPart = round2(pn.totale - start.tot - M.valoreInvestimenti(inizio).tot);
  const quando = (r) => `${r.data.d ? r.data.d + ' ' : ''}${M.MESI_BREVI[r.data.m - 1].toLowerCase()} ${r.data.y}`;
  return `
    <section class="hero-box pat-hero">
      <p class="hb-label">Patrimonio oggi</p>
      <p class="hb-num" data-conta="patrimonio" data-val="${pn.totale}">${fmtEur(pn.totale)}</p>
      <p class="pat-var"><span class="hb-chip ${varPart >= 0 ? 'hb-pos' : 'hb-neg'}">${fmtSigned(varPart)}</span> dalla partenza del ${fmtDateShort(inizio)}</p>
      ${pn.crediti || pn.debiti || pn.rate ? `<p class="hero-debt"><a href="#debiti">Contando anche ${elenco([pn.crediti ? `i crediti (+${fmtEur(pn.crediti)})` : '',
        pn.debiti ? `i debiti (−${fmtEur(pn.debiti)})` : '', pn.rate ? `le rate da pagare (−${fmtEur(pn.rate)})` : ''])}</a>:
        <b>${fmtEur(pn.netto)}</b></p>` : ''}
      ${autonomiaHTML(pn.netto)}
    </section>
    ${ripartizione(groups, tot, inv)}
    ${senza.length ? G.gruppoHTML({
      id: 'pat-senza', titolo: 'Movimenti senza fondo', tono: 'warn', n: senza.length, nomi: ['movimento', 'movimenti'],
      anteprima: senza.slice(0, 30).map((r) => ({ desc: r.data.desc || '(senza descrizione)', det: quando(r), amt: (r.data.tipo === 'in' ? '+' : '−') + fmt(r.data.val), cls: r.data.tipo })),
      corpo: `<p class="muted gr-nota">${senza.length === 1 ? 'Un movimento non ha' : senza.length + ' movimenti non hanno'} il fondo indicato: finché non lo scegli, non entrano nei saldi.</p>
        <div class="gr-blocchi">${senza.slice(0, 30).map((r) => `<a class="gr-blk" href="#mese/${r.data.y}-${String(r.data.m).padStart(2, '0')}/${r.id}">
          <span><b>${esc(r.data.desc || '(senza descrizione)')}</b><small>${esc(quando(r))}</small></span>
          <span class="num ${r.data.tipo}">${r.data.tipo === 'in' ? '+' : '−'}${fmt(r.data.val)}</span></a>`).join('')}</div>`,
    }) : ''}
    <div class="pat-gruppi">${groups.map((g) => {
      // un gruppo espandibile per ogni gruppo di fondi, in ordine di importo; dentro, i fondi per saldo
      const lista = accs.filter((c) => c.data.gruppo === g).sort((a, b) => (bal.get(b.id) || 0) - (bal.get(a.id) || 0));
      return G.gruppoHTML({
        id: 'pat-g-' + g, cls: 'acc-group', titolo: M.gruppoNome(g), tono: 'g-' + g, totale: fmtEur(tot.gruppi[g] || 0),
        n: lista.length, nomi: ['fondo', 'fondi'],
        anteprima: lista.map((c) => ({ desc: c.data.nome, det: statoTarget(c, bal.get(c.id) || 0).testo, amt: fmt(bal.get(c.id) || 0) })),
        corpo: `<div class="acc-list">${lista.map((c) => accCard(c, bal.get(c.id) || 0)).join('')}</div>`,
      });
    }).join('')}</div>`;
}

// Ripartizione per gruppo di fondi, più gli investimenti (una fetta e una riga che porta alla pagina Investimenti)
function ripartizione(groups, tot, inv) {
  const vInv = Math.max(0, inv.valore);
  const totPos = groups.reduce((a, g) => a + Math.max(0, tot.gruppi[g] || 0), 0) + vInv;
  if (!totPos) return '';
  const pct = (g) => Math.max(0, tot.gruppi[g] || 0) / totPos * 100;
  const vivi = groups.filter((g) => pct(g) > 0);
  const pInv = vInv / totPos * 100;
  const nVoci = vivi.length + (vInv > 0 ? 1 : 0);
  // torta ad anello come quelle delle categorie (charts.donut): toccando il centro si apre l'elenco dei gruppi,
  // ognuno una scheda riempita in proporzione (stesso componente e stesso ascolto delle torte di Mese e Riepilogo)
  const torta = C.donut({
    size: 200, center: fmtEur0(totPos), label: vInv > 0 ? 'Patrimonio' : 'Fondi', sub: nVoci === 1 ? '1 voce' : vInv > 0 ? `${nVoci} voci` : `${nVoci} gruppi`, toggle: true,
    slices: [...vivi.map((g) => ({ label: M.gruppoNome(g), value: Math.max(0, tot.gruppi[g] || 0), color: `var(--g-${g})` })),
      ...(vInv > 0 ? [{ label: 'Investimenti', value: vInv, color: 'var(--g-invest)' }] : [])],
    key: 'patrimonio:' + vivi.join('|') + (vInv > 0 ? '|invest' : ''), valore: Math.round(totPos),
  });
  return `<section class="card pat-rip" aria-label="Ripartizione per gruppo">
    <h2>Ripartizione</h2>
    <div class="cat-split"><div class="pie">${torta}</div><ul class="catbars" hidden>${groups.map((g) => `<li>
      <div class="catbar riempi" style="--c:var(--g-${g});--p:${pct(g).toFixed(1)}%">
        <span class="cb-name"><i class="sw ${g}"></i>${M.gruppoNome(g)}</span>
        <span class="cb-val">${fmtEur(tot.gruppi[g] || 0)} <small>${pct(g).toLocaleString('it-IT', { maximumFractionDigits: 1 })}%</small></span>
      </div></li>`).join('')}${inv.posizioni.length ? `<li>
      <a class="catbar riempi pat-inv" href="#investimenti" style="--c:var(--g-invest);--p:${pInv.toFixed(1)}%">
        <span class="cb-name"><i class="sw invest"></i>Investimenti<small class="${inv.latente > 0.005 ? 'pos' : inv.latente < -0.005 ? 'neg' : ''}">${inv.valore ? `${fmtSigned(inv.latente)} di guadagno o perdita` : 'Nessuno strumento posseduto'}</small></span>
        <span class="cb-val">${fmtEur(inv.valore)} <small>${pInv.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%</small></span>
      </a></li>` : ''}</ul></div>
  </section>`;
}

// Stato rispetto al target, per la scheda del fondo e l'anteprima del gruppo
function statoTarget(c, v) {
  const t = c.data.obiettivo;
  if (typeof t !== 'number') return { testo: '', cls: '' };
  const diff = round2(v - t);
  if (diff < -0.005) return { testo: `${fmtEur(-diff)} sotto il target`, cls: 'below' };
  if (diff > 0.005) return { testo: `${fmtEur(diff)} oltre il target`, cls: 'over' };
  return { testo: 'al target', cls: '' };
}

// "a, b e c"
const elenco = (parti) => { const l = parti.filter(Boolean); return l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l.at(-1) : l[0] || ''; };

// Mesi di autonomia: patrimonio netto / uscite medie mensili (ultimi 12 mesi conclusi).
function autonomiaHTML(netto) {
  const a = M.autonomia(netto);
  if (!a) return '';
  const mesi = a.mesi.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const anni = a.mesi >= 24 ? ` (circa ${(a.mesi / 12).toLocaleString('it-IT', { maximumFractionDigits: 1 })} anni)` : '';
  return `<p class="hero-auto" title="Patrimonio netto diviso per le uscite medie mensili">
    <span>Mesi di autonomia</span> <b>${mesi}</b>${anni}<br>
    <small>Senza entrate, con uscite medie di ${fmtEur(a.media)} al mese (ultimi ${a.mesiMedia} ${a.mesiMedia === 1 ? 'mese concluso' : 'mesi conclusi'}).</small></p>`;
}

function accCard(c, v) {
  const t = c.data.obiettivo;
  let status = '', cls = '', fill = '';
  // Con un target la scheda è la barra (come in Google Health): sotto il target la parte piena è quanto c'è
  // rispetto al target, nei colori del saldo negativo; oltre, la parte piena è il target e il resto, più intenso, l'eccedenza
  if (typeof t === 'number') {
    const diff = round2(v - t);
    if (diff < -0.005) {
      status = `<b>▼ ${fmtEur(-diff)}</b> sotto il target`; cls = 'below riempi';
      fill = `--c:var(--sal-neg-bar);--p:${(t > 0 ? Math.max(0, Math.min(100, (v / t) * 100)) : 0).toFixed(1)}%`;
    } else if (diff > 0.005) {
      status = `<b>▲ ${fmtEur(diff)}</b> oltre il target`; cls = 'over riempi oltre';
      fill = `--c:var(--sal-pos-bar);--p:${(v > 0 ? Math.max(0, Math.min(100, (t / v) * 100)) : 100).toFixed(1)}%`;
    } else { status = 'Al target'; cls = 'riempi'; fill = '--c:var(--sal-pos-bar);--p:100%'; }
  }
  return `<a class="acc ${cls}" href="#conto/${c.id}" style="--gc:var(--g-${c.data.gruppo || 'altro'})${fill ? ';' + fill : ''}">
    <span class="acc-name">${esc(c.data.nome)}</span>
    <span class="acc-bal">${fmtEur(v)}</span>
    ${typeof t === 'number' ? `<span class="acc-target">Target ${fmtEur(t)}</span><span class="acc-status">${status}</span>` : ''}
  </a>`;
}

// Intervallo di date del grafico ('AAAA-MM-GG' oppure '' se senza limite). Si ricorda su questo dispositivo.
const RANGE_KEY = 'contabilita.patrimonio-periodo';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const range = (() => {
  try {
    const o = JSON.parse(localStorage.getItem(RANGE_KEY));
    return { from: DATE_RE.test(o?.from) ? o.from : '', to: DATE_RE.test(o?.to) ? o.to : '' };
  } catch { return { from: '', to: '' }; }
})();
const saveRange = () => { try { localStorage.setItem(RANGE_KEY, JSON.stringify(range)); } catch {} };

function chartPoints() {
  const inizio = M.cfg().inizio;
  const snaps = M.snapshots().filter((s) => !inizio || s.data.date < inizio);
  const groups = groupsIn(new Set(M.accounts(true).map((c) => c.id)));
  const serie = M.serieAuto();
  // fascia degli investimenti (in cima), solo se in qualche punto hanno un valore
  const conInv = serie.some((p) => p.inv > 0);
  const pt = (date, t, inv = 0) => ({ date, label: fmtDateShort(date), parts: [...groups.map((g) => ({ key: g, cls: g, value: t.gruppi[g] || 0 })),
    ...(conInv ? [{ key: 'invest', cls: 'invest', value: inv }] : [])] });
  const points = [
    ...snaps.map((s) => pt(s.data.date, M.snapTotals(s))),
    ...serie.map((p) => pt(p.date, M.totaleGruppi(p.bal), p.inv)),
  ];
  return { points, groups: conInv ? [...groups, 'invest'] : groups, inizio, hasSnaps: snaps.length > 0 };
}

function drawChart() {
  const box = $('#pat-chart', root);
  const { points, groups } = chartPoints();
  if (points.length < 2) { box.innerHTML = ''; return; }
  const min = points[0].date, max = points[points.length - 1].date;
  box.innerHTML = `<section class="card">
    <h2>Andamento</h2>
    <div class="rie-range" role="group" aria-label="Intervallo di date">
      <label class="field inline"><span>Dal</span>${dateInput({ id: 'pg-from', value: range.from, min, max, vuoto: 'Nessuna data', scegli: 'Dall\'inizio' })}</label>
      <label class="field inline"><span>Al</span>${dateInput({ id: 'pg-to', value: range.to, min, max, vuoto: 'Nessuna data', scegli: 'Fino a oggi' })}</label>
      <button class="chip" id="pg-reset" type="button"${range.from || range.to ? '' : ' hidden'}>Tutto il periodo</button>
    </div>
    <div class="chart-info" aria-live="polite"></div>
    <div class="legend">${groups.map((g) => `<span class="lg ${g}">${g === 'invest' ? 'Investimenti' : M.gruppoNome(g)} <b data-g="${g}"></b></span>`).join('')}</div>
    <div class="chart-box" id="ch-pat"></div>
  </section>`;
  const from = $('#pg-from', box), to = $('#pg-to', box), reset = $('#pg-reset', box);
  const apply = () => {
    range.from = DATE_RE.test(from.value) ? from.value : '';
    range.to = DATE_RE.test(to.value) ? to.value : '';
    reset.hidden = !(range.from || range.to);
    saveRange();
    updateChart();
  };
  from.addEventListener('change', apply);
  to.addEventListener('change', apply);
  reset.addEventListener('click', () => { setPick(from, ''); setPick(to, ''); apply(); });
  updateChart();
}

// Ridisegna grafico e valori in base all'intervallo scelto.
function updateChart() {
  const box = $('#pat-chart', root);
  const { points: all, groups, inizio, hasSnaps } = chartPoints();
  let lo = range.from, hi = range.to;
  if (lo && hi && lo > hi) [lo, hi] = [hi, lo];
  const points = all.filter((p) => (!lo || p.date >= lo) && (!hi || p.date <= hi));
  const info = $('.chart-info', box), chart = $('#ch-pat', box);
  const vals = (p) => { for (const g of groups) { const el = $(`b[data-g="${g}"]`, box); if (el) el.textContent = p ? fmtEur0(p.parts.find((x) => x.key === g)?.value || 0) : ''; } };
  if (points.length < 2) {
    chart.innerHTML = '<div class="empty-hint"><p>Nel periodo scelto ci sono meno di due rilevazioni: allarga le date.</p></div>';
    info.innerHTML = ''; vals(null);
    return;
  }
  const first = points[0];
  const total = (p) => p.parts.reduce((t, x) => t + x.value, 0);
  const show = (i) => {
    const p = points[i ?? points.length - 1];
    const d = round2(total(p) - total(first));
    info.innerHTML = `<b>${i == null && p.date === M.todayIso() ? 'Oggi' : fmtDate(p.date)}</b> · Totale <b>${fmtEur0(total(p))}</b>` +
      (p === first ? '' : ` · <span class="${d >= 0 ? 'pos' : 'neg'}">${fmtSigned(d)}</span> da ${fmtDateShort(first.date)}`);
    vals(p);
  };
  chart.innerHTML = C.stackedTime({
    width: Math.floor(chart.clientWidth || 600), points, key: `pat-andamento:${points[0].date}:${points[points.length - 1].date}`,
    markers: inizio && hasSnaps ? [{ date: inizio, label: 'calcolo automatico' }] : [],
  });
  C.bindTimeHover(chart, show);
  show(null);
}

function historyHTML() {
  const snaps = M.snapshots();
  if (!snaps.length) return '';
  const righe = snaps.slice().reverse().map((s, i, arr) => {
    const t = M.snapTotals(s).tot;
    const p = arr[i + 1] ? M.snapTotals(arr[i + 1]).tot : null;
    const tag = s.data.scelta === 'manuale' ? 'saldi allineati alla rilevazione' : s.data.scelta === 'auto' ? 'solo confronto' : '';
    return { s, t, p, tag };
  });
  return G.gruppoHTML({
    id: 'pat-storiche', cls: 'history', titolo: 'Rilevazioni storiche', n: righe.length, nomi: ['rilevazione', 'rilevazioni'],
    anteprima: righe.map((o) => ({ desc: fmtDateShort(o.s.data.date), det: o.tag, amt: fmt(o.t) })),
    corpo: `<p class="muted gr-nota">Le fotografie del patrimonio: quelle dell'Excel (restano nel grafico per il periodo prima del calcolo automatico) e le rilevazioni manuali che aggiungi tu.</p>
      <div class="gr-tab"><table class="tbl clickable"><thead><tr><th>Data</th><th class="num">Totale</th><th class="num">Variazione</th></tr></thead><tbody>
      ${righe.map(({ s, t, p, tag }) => `<tr data-snap="${s.id}" tabindex="0"><td>${fmtDateShort(s.data.date)}${tag ? `<small class="snap-tag">${tag}</small>` : ''}</td>
        <td class="num">${fmt(t)}</td><td class="num ${p == null ? '' : t - p >= 0 ? 'pos' : 'neg'}">${p == null ? '' : fmtSigned(t - p)}</td></tr>`).join('')}
      </tbody></table></div>`,
  });
}

function bind() {
  root.querySelector('[data-act="trasf"]')?.addEventListener('click', () => transferDialog({ onDone: draw }));
  root.querySelector('[data-act="rilev"]')?.addEventListener('click', () => snapDialog(null));
  $$('tr[data-snap]', root).forEach((tr) => {
    const open = () => snapDialog(store.get(tr.dataset.snap));
    tr.addEventListener('click', open);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
}

// Rilevazione manuale del portafoglio (nuova o esistente).
// Dal giorno di partenza in poi si confronta con il calcolo automatico e si sceglie quale dei due vale da quel giorno.
function snapDialog(snap) {
  const id = snap ? snap.id : store.newId();
  const vals = JSON.parse(JSON.stringify(snap?.data.vals || {}));
  const conts = M.accounts(true).filter((c) => vals[c.id] || !c.data.archiviato);
  const scelta0 = snap?.data.scelta || 'auto';
  const dlg = modal(`
    <form class="dlg" method="dialog">
      <header class="dlg-head"><h2>${snap ? 'Rilevazione del ' + fmtDateShort(snap.data.date) : 'Rilevazione manuale'}</h2><button type="button" class="icon-btn" data-x aria-label="Chiudi">×</button></header>
      <p class="muted">Scrivi quanto c'è davvero in ogni fondo in un certo giorno. I fondi che lasci vuoti non vengono rilevati.</p>
      <label class="field inline"><span>Data</span>${dateInput({ name: 'date', value: snap?.data.date || M.todayIso() })}</label>
      ${conts.map((c) => `<div class="snap-item"><label class="snap-row"><span>${esc(c.data.nome)}</span>
        <input class="amt" data-c="${c.id}" inputmode="decimal" value="${vals[c.id] ? fmt(vals[c.id].val) : ''}" placeholder="–"></label>
        <small class="snap-cmp" data-cmp="${c.id}"></small></div>`).join('')}
      <p class="snap-total">Totale <b></b></p>
      <div class="snap-compare" hidden>
        <p class="snap-sum"></p>
        <fieldset class="snap-choice">
          <legend>Da questa data, quale valore vuoi usare?</legend>
          <label class="check"><input type="radio" name="scelta" value="auto"${scelta0 === 'auto' ? ' checked' : ''}>
            <span><b>Il calcolo automatico</b><small>La rilevazione resta come confronto: i saldi non cambiano.</small></span></label>
          <label class="check"><input type="radio" name="scelta" value="manuale"${scelta0 === 'manuale' ? ' checked' : ''}>
            <span><b>La mia rilevazione</b><small>I fondi che hai compilato ripartono dai valori scritti qui: registro una correzione per ogni differenza.</small></span></label>
        </fieldset>
      </div>
      <p class="snap-note muted" hidden></p>
      <div class="actions">${snap ? '<button type="button" class="btn ghost danger" data-del>Elimina</button>' : ''}<span class="spacer"></span>
        <button type="button" class="btn ghost" data-x>Annulla</button><button class="btn primary" value="save">Salva</button></div>
    </form>`);
  const f = $('form', dlg);
  const signed = (v) => `<span class="${v >= 0 ? 'pos' : 'neg'}">${fmtSigned(v)}</span>`;
  const update = () => {
    const date = f.date.value;
    const conf = M.snapConfrontabile(date);
    const cmp = conf ? M.confrontaRilevazione(date, vals, snap?.id) : null;
    const bal = conf ? M.balances(date, { senzaSnap: snap?.id }) : null;
    for (const c of conts) {
      const inp = f.querySelector(`input[data-c="${c.id}"]`);
      if (document.activeElement !== inp) inp.placeholder = conf ? fmt(bal.get(c.id) || 0) : '–';
      const x = cmp?.righe.find((r) => r.c.id === c.id);
      f.querySelector(`[data-cmp="${c.id}"]`).innerHTML = x ? `Calcolo automatico ${fmtEur(x.auto)} · ${Math.abs(x.diff) < 0.005 ? 'uguale' : signed(x.diff)}` : '';
    }
    $('.snap-total b', f).textContent = fmtEur(round2(Object.values(vals).reduce((t, v) => t + (v.val || 0), 0)));
    const box = $('.snap-compare', f), note = $('.snap-note', f);
    const hasDiff = !!cmp && cmp.righe.some((r) => Math.abs(r.diff) >= 0.005);
    box.hidden = !hasDiff;
    note.hidden = false;
    if (!date) note.hidden = true;
    else if (!M.autoAttivo()) note.textContent = 'Il calcolo automatico non è attivo: la rilevazione viene salvata come fotografia del patrimonio.';
    else if (!conf) note.textContent = `Prima del ${fmtDateShort(M.cfg().inizio)} (data di partenza) non c'è un calcolo automatico con cui confrontare: la rilevazione resta una fotografia storica.`;
    else if (!cmp.righe.length) note.textContent = 'Scrivi i saldi: l\'app li confronta con il calcolo automatico di quel giorno.';
    else if (!hasDiff) note.textContent = 'La rilevazione coincide con il calcolo automatico.';
    else note.hidden = true;
    if (hasDiff) {
      $('.snap-sum', f).innerHTML = `Rilevato <b>${fmtEur(cmp.rilevato)}</b> · calcolo automatico <b>${fmtEur(cmp.auto)}</b> · differenza ${signed(cmp.diff)}` +
        (cmp.righe.length < conts.length ? '<small>Confronto sui soli fondi compilati.</small>' : '');
    }
  };
  update();
  f.date.addEventListener('input', update);
  f.addEventListener('focusin', (e) => { const c = e.target.dataset.c; if (c) { e.target.value = vals[c] ? (vals[c].espr || plain(vals[c].val)) : ''; e.target.select(); } });
  f.addEventListener('focusout', (e) => {
    const c = e.target.dataset.c; if (!c) return;
    try { const p = parseAmount(e.target.value); if (p) vals[c] = { val: p.val, espr: p.espr }; else delete vals[c]; } catch (err) { vibra('errore'); toast(err.message); }
    e.target.value = vals[c] ? fmt(vals[c].val) : '';
    update();
  });
  f.addEventListener('click', async (e) => {
    if (e.target.closest('[data-x]')) dlg.close();
    if (e.target.closest('[data-del]')) {
      const msg = M.rettsOfSnap(snap.id).length
        ? 'Eliminare questa rilevazione? Verranno tolte anche le correzioni che ha registrato sui saldi.'
        : 'Eliminare questa rilevazione?';
      if (!(await confirmBox(msg, { ok: 'Elimina', danger: true }))) return;
      M.eliminaRilevazione(snap.id); dlg.close(); draw();
    }
  });
  f.addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    document.activeElement?.blur?.();
    if (!Object.keys(vals).length) { e.preventDefault(); vibra('errore'); toast('Scrivi almeno un saldo.'); return; }
    const r = M.salvaRilevazione(id, { date: f.date.value, vals, note: snap?.data.note ?? null, scelta: f.elements.scelta.value });
    vibra('conferma');
    toast(r.scelta === 'manuale' && r.ritocchi ? `Saldi allineati alla rilevazione del ${fmtDateShort(f.date.value)}` : 'Rilevazione salvata');
    draw();
  });
}
