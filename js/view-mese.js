import * as store from './store.js';
import * as M from './model.js';
import { fmt, fmtEur, fmtSigned, saldoCls } from './expr.js';
import { esc, $, $$, toast, confirmBox, promptBox, debounce, anima, flip, lampo, ingresso, fineIngresso, apriChiudi, contaImporti, animazioniAttive, cascata, vibra } from './ui.js';
import { catBars, toggleCat, setPieOpen } from './catstats.js';
import * as B from './budgetui.js';
import * as G from './gruppi.js';
import { monthPicker } from './datepick.js';
import { splitEditor, transferDialog, tagEditorHTML, tagsDatalist, ricDialog, ricSeedFromMov, movDialog } from './dialogs.js';

let state = { y: 0, m: 0, q: '' };
let root = null;
let searchList = null; // movimenti trovati dalla ricerca (o con il tag) mostrata, per il dettaglio delle categorie

const daysIn = (y, m) => new Date(y, m, 0).getDate();
const today = () => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }; };
const ymHash = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
const MODE_KEY = 'contabilita.meseView';
const mode = () => { try { return localStorage.getItem(MODE_KEY) === 'cal' ? 'cal' : 'lista'; } catch { return 'lista'; } };
const setMode = (m) => { try { localStorage.setItem(MODE_KEY, m); } catch {} };
// Nell'elenco entrate e uscite si possono vedere in due riquadri separati ('split') oppure insieme ('all'), ordinate per data
const LAYOUT_KEY = 'contabilita.meseElenco';
const layout = () => { try { return localStorage.getItem(LAYOUT_KEY) === 'all' ? 'all' : 'split'; } catch { return 'split'; } };
const setLayout = (v) => { try { localStorage.setItem(LAYOUT_KEY, v); } catch {} };
let selDay = null;
const openCal = new Set(); // movimenti del calendario con le voci extra aperte
const budOpen = new Set(); // budget con l'elenco dei movimenti aperto
const ROW = '.row'; // una riga dei movimenti, nell'elenco o nel calendario (qui senza il giorno, classe `nodate`)

export function render(el, { y, m, q = '', highlight } = {}) {
  root = el;
  const t = today();
  state = { y: y || t.y, m: m || t.m, q };
  selDay = state.y === t.y && state.m === t.m ? t.d : null;
  openCal.clear();
  budOpen.clear();
  if (highlight && mode() === 'cal') setMode('lista');
  const isNow = state.y === t.y && state.m === t.m;
  el.innerHTML = `
    <section class="mese">
      <header class="mese-head">
        <div class="mese-nav">
          <button class="mese-title" data-act="pick" aria-label="Scegli il mese">${M.MESI[state.m - 1]} <span>${state.y}</span></button>
          <div class="mese-tools">
            <button class="icon-btn mese-lente" data-act="cerca" aria-label="Cerca nei movimenti" aria-expanded="${!!q}" aria-controls="q">${LENTE}</button>
            <div class="seg mese-frecce" role="group" aria-label="Cambia mese">
              <button data-act="prev" aria-label="Mese precedente">${chevron('l')}</button>
              <button data-act="next" aria-label="Mese successivo">${chevron('r')}</button>
            </div>
          </div>
        </div>
        ${isNow ? '' : '<button class="btn small mese-oggi" data-act="oggi">Oggi</button>'}
      </header>
      <div class="hero-box mese-hero" id="mese-hero"></div>
      <div class="toolbar${q ? ' cerca-aperta' : ''}">
        <div class="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
          <input type="search" id="q" placeholder="Cerca in tutti i movimenti, oppure #tag" value="${esc(q)}" autocomplete="off">
        </div>
        <div class="seg" role="group" aria-label="Visualizzazione">
          <button data-mode="lista" aria-pressed="${mode() === 'lista'}">Elenco</button>
          <button data-mode="cal" aria-pressed="${mode() === 'cal'}">Calendario</button>
        </div>
      </div>
      <div id="alerts"></div>
      <div id="budget-box"></div>
      <div id="mese-body"></div>
    </section>
    <datalist id="dl-in">${M.frequentDescs('in').map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
    <datalist id="dl-out">${M.frequentDescs('out').map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
    ${tagsDatalist()}`;
  bindHead();
  bindBudgets($('#budget-box', root));
  bindBody($('#mese-body', root)); // una sola volta per pagina: renderBody cambia solo il contenuto
  renderBody(highlight, highlight ? 'link' : undefined);
}

const LENTE = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function chevron(dir) {
  return `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${dir === 'l' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function go(y, m) { location.hash = `#mese/${ymHash(y, m)}`; }

function bindHead() {
  root.querySelector('.mese-head').addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    let { y, m } = state;
    // Telefono: la lente apre e chiude il campo di ricerca (chiudendolo la ricerca si azzera)
    if (act === 'cerca') {
      const bar = $('.toolbar', root);
      const apri = !bar.classList.contains('cerca-aperta');
      bar.classList.toggle('cerca-aperta', apri);
      e.target.closest('[data-act]').setAttribute('aria-expanded', String(apri));
      const q = $('#q', root);
      if (apri) q.focus();
      else if (q.value) { q.value = ''; state.q = ''; renderBody(); }
      return;
    }
    if (act === 'prev' || act === 'next') vibra('pressione'); // frecce del mese
    if (act === 'prev') { m--; if (m < 1) { m = 12; y--; } go(y, m); }
    if (act === 'next') { m++; if (m > 12) { m = 1; y++; } go(y, m); }
    if (act === 'oggi') { const t = today(); go(t.y, t.m); }
    if (act === 'pick') monthPicker({ y: state.y, m: state.m, onPick: (yy, mm) => go(yy, mm) });
  });
  root.querySelector('.toolbar .seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    if (b.getAttribute('aria-pressed') === 'true') return;
    setMode(b.dataset.mode);
    $$('.toolbar [data-mode]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderBody();
    ingresso($('#mese-body', root), 'su'); // cambio di vista (ANIMAZIONI.md, "Cambio di pagina")
  });
  const q = $('#q', root);
  q.addEventListener('input', debounce(() => { state.q = q.value.trim(); renderBody(); }, 180));
}

// ---------------------------------------------------------------- corpo
// come: il motivo del ridisegno, quando è un'azione dell'utente nella pagina (ANIMAZIONI.md, "Righe e liste"):
// 'nuovo' (movimento aggiunto, duplicato o ripristinato con «Annulla»: entra scalando e il fondo lampeggia),
// 'modifica' (movimento modificato, spostato o eliminato, trasferimento, reintegro: le righe scorrono al nuovo posto,
// quelle sparite svaniscono e la riga modificata lampeggia), 'link' (arrivo da un link: il gruppo si apre, la pagina
// scorre fino alla riga e un contorno la evidenzia). Senza come il ridisegno non si anima (cambio di vista, ricerca,
// ridisegno automatico dopo la sincronizzazione).
export function renderBody(highlight, come) {
  const body = $('#mese-body', root);
  if (!body) return;
  if (come !== 'nuovo' && come !== 'modifica') { disegna(highlight); evidenzia(highlight, come); return; }
  fineIngresso(root);
  const nuovo = (el) => {
    if (el.matches('.row')) {
      if (el.dataset.id !== highlight) return;
      anima(el, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { durata: '--t-spring', curva: '--e-spring' });
    } else anima(el, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { durata: '--t-move', curva: '--e-out' });
  };
  flip($('.mese', root), () => disegna(highlight), {
    sel: '[data-id], [data-gruppo], [data-flip]', chiave: (el) => el.dataset.id || 'g:' + (el.dataset.gruppo || el.dataset.flip),
    esce: true, entra: nuovo,
  });
  evidenzia(highlight, come);
}

// Porta in vista il movimento evidenziato e lo segnala: lampeggio del fondo dopo un'aggiunta o una modifica,
// contorno che compare e svanisce due volte (--t-highlight) arrivando da un link
function evidenzia(id, come) {
  if (!id) return;
  const row = $('#mese-body', root)?.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
  if (!row) return;
  const liscio = animazioniAttive() ? 'smooth' : 'auto';
  if (come === 'nuovo' || come === 'modifica') {
    row.scrollIntoView({ block: 'nearest', behavior: liscio });
    lampo(row, come === 'nuovo' ? 'lampo-nuovo' : 'lampo');
    return;
  }
  row.scrollIntoView({ block: 'center', behavior: liscio });
  lampo(row, 'evidenzia');
}

function disegna(highlight) {
  const body = $('#mese-body', root);
  renderAlerts();
  if (state.q.length >= 2) { renderSearch(body); updateSums(); return; }
  if (mode() === 'cal') { renderCalendar(body); updateSums(); return; }
  const list = M.movsOf(state.y, state.m);
  const unico = layout() === 'all';
  // il gruppo che contiene il movimento da evidenziare (appena aggiunto, modificato o cercato) si apre da solo
  const hl = highlight && store.get(highlight);
  if (hl?.kind === 'mov') G.ricorda(unico ? 'mese-all' : 'mese-' + hl.data.tipo, true);
  body.innerHTML = `
    ${store.isEmpty() ? `<div class="empty-hint">
        <p>Non ci sono ancora movimenti. Puoi iniziare a scriverli qui sotto, oppure importare il tuo storico.</p>
        <a class="btn primary" href="#dati">Importa lo storico</a></div>` : ''}
    <div class="list-opts">
      <span class="muted">Entrate e uscite</span>
      <div class="seg" role="group" aria-label="Disposizione dell'elenco">
        <button data-layout="split" aria-pressed="${!unico}">Separate</button>
        <button data-layout="all" aria-pressed="${unico}">Insieme</button>
      </div>
    </div>
    ${unico ? ledger('all', 'Movimenti', list) : ledger('in', 'Entrate', list.filter((r) => r.data.tipo === 'in')) + ledger('out', 'Uscite', list.filter((r) => r.data.tipo === 'out'))}
    ${footerHTML()}`;
  updateSums();
}

// In fondo sia all'elenco sia al calendario: trasferimenti e categorie del mese
function footerHTML() {
  const trs = M.trasfOf(state.y, state.m);
  return `${M.autoAttivo() || trs.length ? transfers(trs) : ''}
    <section class="card"><h2 class="cap-title"><span class="cap in"></span>Entrate per categoria</h2><div id="mese-cat-in"></div></section>
    <section class="card"><h2 class="cap-title"><span class="cap out"></span>Uscite per categoria</h2><div id="mese-cat-out"></div></section>`;
}

function renderAlerts() {
  const box = $('#alerts', root);
  if (!box) return;
  const sotto = M.sottoTarget();
  const oltre = M.oltreTarget();
  const senza = M.senzaConto().filter((r) => r.data.y === state.y && r.data.m === state.m);
  let html = '';
  const voci = []; // anteprima del gruppo chiuso: una riga per fondo, rata o segnalazione
  if (sotto.length) {
    html += `<div class="alert sotto" data-flip="avv-sotto"><span>${sotto.length === 1 ? 'Sotto il target' : sotto.length + ' fondi sotto il target'}:</span>
      <span class="alert-items">${sotto.map((s) => `<button class="pill" data-reint="${s.c.id}" data-val="${s.manca}"
        title="Reintegra ${esc(s.c.data.nome)}">${esc(s.c.data.nome)} <b>−${fmt(s.manca)}</b></button>`).join('')}</span></div>`;
    for (const x of sotto) voci.push({ desc: x.c.data.nome, det: 'sotto il target', amt: '−' + fmt(x.manca), cls: 'neg' });
  }
  if (oltre.length) {
    html += `<div class="alert oltre" data-flip="avv-oltre"><span>${oltre.length === 1 ? 'Oltre il target' : oltre.length + ' fondi oltre il target'}:</span>
      <span class="alert-items">${oltre.map((s) => `<button class="pill" data-sposta="${s.c.id}" data-val="${s.extra}"
        title="Sposta l'eccedenza di ${esc(s.c.data.nome)}">${esc(s.c.data.nome)} <b>+${fmt(s.extra)}</b></button>`).join('')}</span></div>`;
    for (const x of oltre) voci.push({ desc: x.c.data.nome, det: 'oltre il target', amt: '+' + fmt(x.extra), cls: 'pos' });
  }
  const rate = M.rateInScadenza(7);
  if (rate.length) {
    const oggi = M.todayIso();
    const quando = (iso) => (iso === oggi ? 'oggi' : new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }));
    html += `<div class="alert rate-alert" data-flip="avv-rate"><span>${rate.length === 1 ? 'Una rata in scadenza' : rate.length + ' rate in scadenza'} nei prossimi 7 giorni:</span>
      <span class="alert-items">${rate.map((x) => `<a class="pill" href="#rate" title="${esc(x.p.data.desc || '')}, rata ${x.n} di ${M.nRateOf(x.p)}">${esc(x.p.data.desc || 'Rata')}
        <b>${fmt(x.val)}</b> <small>${quando(x.date)}</small></a>`).join('')}</span></div>`;
    for (const x of rate) voci.push({ desc: x.p.data.desc || 'Rata', det: 'rata ' + quando(x.date), amt: fmt(x.val), cls: 'out' });
  }
  if (senza.length && state.q.length < 2) {
    html += `<div class="alert" data-flip="avv-senza"><span>${senza.length === 1 ? 'Un movimento' : senza.length + ' movimenti'} di questo mese non ${senza.length === 1 ? 'indica' : 'indicano'} il fondo:
      scegli da dove sono passati i soldi per tenere aggiornato il patrimonio.</span></div>`;
    voci.push({ desc: senza.length === 1 ? 'Un movimento' : `${senza.length} movimenti`, det: 'senza il fondo indicato' });
  }
  html = voci.length ? G.gruppoHTML({ id: 'mese-avvisi', titolo: 'Avvisi', tono: 'warn', n: voci.length, nomi: ['avviso', 'avvisi'],
    anteprima: voci, corpo: `<div class="alerts-grid">${html}</div>` }) : '';
  box.innerHTML = html;
  // Sotto il target: trasferimento verso il fondo (reintegra); oltre il target: trasferimento dal fondo (sposta l'eccedenza)
  $$('[data-reint]', box).forEach((b) => b.addEventListener('click', () =>
    transferDialog({ a: b.dataset.reint, val: Number(b.dataset.val), onDone: () => renderBody(undefined, 'modifica') })));
  $$('[data-sposta]', box).forEach((b) => b.addEventListener('click', () =>
    transferDialog({ da: b.dataset.sposta, val: Number(b.dataset.val), onDone: () => renderBody(undefined, 'modifica') })));
}

// Riga d'anteprima di un gruppo chiuso: descrizione, "giorno mese, categoria, fondo", importo senza segno
function anteprimaMov(r, { senzaData = false } = {}) {
  const d = r.data;
  const quando = senzaData ? '' : (d.d ? d.d + ' ' : '') + M.MESI_BREVI[d.m - 1].toLowerCase();
  const cat = M.catById(d.cat);
  return { desc: d.desc || 'Senza descrizione', det: [quando, cat?.data.nome, d.conti?.length ? M.contiLabel(r) : ''].filter(Boolean).join(', '),
    amt: fmt(d.val), cls: d.tipo === 'in' ? 'in' : 'out' };
}

// Entrate, Uscite (vista Separate) o Movimenti (vista Insieme, in ordine di data: il colore dell'importo distingue i tipi):
// un gruppo espandibile ciascuno. Si aggiunge con il pulsante «Nuovo» (nella finestra si sceglie entrata o uscita)
const NOMI = { in: ['entrata', 'entrate'], out: ['uscita', 'uscite'], all: ['movimento', 'movimenti'] };
const VUOTO = { in: 'Nessuna entrata in questo mese.', out: 'Nessuna uscita in questo mese.', all: 'Nessun movimento in questo mese.' };
function ledger(tipo, title, list) {
  const s = M.sums(list);
  const fondo = tipo === 'in' ? 'Ricevuto su' : tipo === 'out' ? 'Pagato con' : 'Fondo';
  return G.gruppoHTML({
    id: 'mese-' + tipo, cls: `ledger ${tipo}`, attrs: `data-tipo="${tipo}"`, titolo: title, tono: tipo === 'all' ? 'prim' : tipo,
    totale: tipo === 'all' ? '' : fmtEur(tipo === 'in' ? s.tin : s.tout), totCls: tipo, n: list.length, nomi: NOMI[tipo],
    anteprima: list.map(anteprimaMov),
    corpo: `<div class="cols" aria-hidden="true"><span>Giorno</span><span>Importo</span><span>Descrizione</span><span>Categoria</span><span>${fondo}</span><span></span><span></span></div>
      <div class="rows">${list.map((r) => rowHTML(r)).join('')}</div>`,
    vuoto: VUOTO[tipo],
  });
}

function rowFlags(r) {
  const d = r.data;
  const inizio = M.cfg().inizio;
  const needAcc = inizio && M.recDate(r) > inizio && typeof d.val === 'number' && !M.allocations(r).length && !M.fondoNonServe(r);
  return (d.note ? ' has-note' : '') + (d.escl ? ' excluded' : '') + (d.espr ? ' has-expr' : '') +
    (needAcc ? ' no-acc' : '') + (M.splitMismatch(r) ? ' split-ko' : '') + (d.tags?.length || d.ricId || d.rataId ? ' has-tags' : '');
}

function tagLine(d) {
  return (d.invId ? `<a class="tag ric" href="#investimento/${encodeURIComponent(d.invId)}" title="Dividendo o cedola di ${esc(M.invNome(d.invId))}">↗ Investimento</a>` : '') +
    (d.ricId ? '<a class="tag ric" href="#ricorrenti" title="Aggiunto in automatico da un movimento ricorrente">↻ Ricorrente</a>' : '') +
    (d.rataId ? `<a class="tag ric" href="#rate" title="Aggiunto in automatico da un pagamento a rate">▤ ${RUOLI_RATA[d.rataRuolo] || 'Pagamento a rate'}</a>` : '') + (d.tags || []).map((t) => `<a class="tag" href="#tag/${encodeURIComponent(t)}">#${esc(t)}</a>`).join('');
}

const RUOLI_RATA = { acquisto: 'Acquisto a rate', anticipo: 'Anticipo', rata: 'Rata', interessi: 'Interessi della rata', saldo: 'Saldo delle rate', reso: 'Reso' };
const CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6.5 9.5l5.5 5.5 5.5-5.5"/></svg>';
const PENCIL = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';

// Icona della categoria: quadrato con la tinta del colore scelto e l'emoji
const catIco = (cat) => `<span class="cat-ico" style="--c:${cat?.data.colore || 'var(--text-3)'}" aria-hidden="true">${esc(cat?.data.emoji || '')}</span>`;

// `nodate`: nel calendario il giorno è già indicato dalla data scelta; `open`: voci extra già aperte
function rowHTML(r, { nodate = false, open = false } = {}) {
  const d = r.data;
  const cat = M.catById(d.cat);
  const flags = rowFlags(r);
  const fondo = d.conti?.length ? M.contiLabel(r) : flags.includes('no-acc') ? 'Scegli il fondo' : M.fondoNonServe(r) ? 'A rate' : '—';
  // Telefono: sotto la descrizione "giorno mese, categoria · sottocategoria, fondo" (sul computer sono colonne)
  const info = [
    nodate ? '' : esc(d.d ? `${d.d} ${M.MESI_BREVI[d.m - 1].toLowerCase()}` : 'senza giorno'),
    esc((cat ? cat.data.nome : '(categoria eliminata)') + (M.subOf(r) ? ' · ' + M.subOf(r).data.nome : '')),
    fondo === '—' ? '' : `<span class="c-info-acc">${esc(fondo)}</span>`,
  ].filter(Boolean).join(', ');
  return `
    <div class="row t-${d.tipo}${nodate ? ' nodate' : ''}${flags}${open ? ' open' : ''}" data-id="${r.id}" tabindex="0" aria-expanded="${open}">
      <span class="c-ico">${catIco(cat)}</span>
      ${nodate ? '' : `<span class="c-day">${d.d ?? '–'}</span>`}
      <span class="c-amt"${d.espr ? ` title="${esc(d.espr)}"` : ''}><span class="c-txt">${fmt(d.val)}</span></span>
      <span class="c-desc${d.desc ? '' : ' empty'}"><span class="c-txt">${esc(d.desc || 'Senza descrizione')}</span></span>
      <span class="c-cat">${catIco(cat)}<span class="c-lbl">${esc(cat ? cat.data.nome : '(categoria eliminata)')}${M.subOf(r) ? `<small class="c-sub"> · ${esc(M.subOf(r).data.nome)}</small>` : ''}</span></span>
      <span class="c-acc"><span class="c-lbl">${esc(fondo)}</span></span>
      <span class="c-info">${info}</span>
      <button class="c-more" data-act="edit" aria-label="Modifica" title="Modifica">${PENCIL}</button>
      <button class="c-exp" data-act="exp" aria-label="Voci extra" aria-expanded="${open}" title="Voci extra">${CHEV}</button>
      <div class="tagline">${tagLine(d)}</div>
      <div class="details"${open ? '' : ' hidden'}><div class="det-in">${open ? detailsHTML(r) : ''}</div></div>
    </div>`;
}

function detailsHTML(r) {
  const d = r.data;
  const mism = M.splitMismatch(r);
  return `
    ${mism ? `<p class="warn-text">La ripartizione sui conti non torna con l'importo: differenza di ${fmtEur(Math.abs(mism))}.
      <button class="link-btn" data-act="split">Correggi</button></p>` : ''}
    <label class="field"><span>Tag</span>${tagEditorHTML(d.tags || [])}</label>
    <label class="field"><span>Nota</span><textarea data-f="note" rows="2">${esc(d.note || '')}</textarea></label>
    <label class="sw-row"><span>Escludi dai totali di entrate e uscite<small>Per esempio entrate straordinarie</small></span><input type="checkbox" class="switch" role="switch" data-f="escl"${d.escl ? ' checked' : ''}></label>
    <div class="detail-actions">
      <button class="btn ghost small" data-act="dup">Duplica</button>
      ${d.ricId || d.rataId || typeof d.val !== 'number' ? '' : '<button class="btn ghost small" data-act="ric">Rendi ricorrente</button>'}
      <button class="btn ghost small danger" data-act="del">Elimina</button>
    </div>`;
}

// Ridisegna una riga; i tag aggiunti scalano da 0,8, quelli tolti si stringono e gli altri scorrono (--t-fast)
function replaceRow(id, open = false) {
  const old = root.querySelector(`.row[data-id="${CSS.escape(id)}"]`);
  const r = store.get(id);
  if (!old || !r || !old.parentNode) return;
  const nodate = old.classList.contains('nodate');
  flip(old.parentNode, () => { old.outerHTML = rowHTML(r, { nodate, open }); }, {
    sel: `.row[data-id="${CSS.escape(id)}"] .tags-edit .tag[data-tag]`, chiave: (el) => el.dataset.tag, durata: '--t-fast', esce: true,
    entra: (el) => anima(el, [{ transform: 'scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { durata: '--t-fast', curva: '--e-spring' }),
  });
  if (nodate) { if (open) openCal.add(id); else openCal.delete(id); }
}

// Mostra o nasconde le voci extra (tag, nota, duplica…) di un movimento: si aprono in altezza sotto la riga
// (--t-move a molla) e la freccia ruota. subito: senza animazione (per esempio prima di trascinare la riga).
function toggleDetails(row, force, subito = false) {
  const det = $('.details', row);
  const open = force ?? !row.classList.contains('open');
  if (open === row.classList.contains('open') && det.hidden === !open) return;
  if (open) $('.det-in', det).innerHTML = detailsHTML(store.get(row.dataset.id));
  if (subito) det.hidden = !open;
  else apriChiudi(det, open, open ? { durata: '--t-move', curva: '--e-spring' } : {});
  row.setAttribute('aria-expanded', String(open));
  row.querySelector('.c-exp')?.setAttribute('aria-expanded', String(open));
  row.classList.toggle('open', open);
  if (row.classList.contains('nodate')) { if (open) openCal.add(row.dataset.id); else openCal.delete(row.dataset.id); }
}

function transfers(list) {
  const quando = (d) => (d.d ? `${d.d} ${M.MESI_BREVI[d.m - 1].toLowerCase()}` : 'senza giorno');
  return G.gruppoHTML({
    id: 'mese-trasf', cls: 'ledger trasf', titolo: 'Trasferimenti tra fondi', n: list.length, nomi: ['trasferimento', 'trasferimenti'],
    anteprima: list.map((r) => ({ desc: r.data.note || 'Trasferimento', det: `${quando(r.data)}, ${M.accName(r.data.da)} → ${M.accName(r.data.a)}`, amt: fmt(r.data.val) })),
    corpo: `<p class="ledger-hint">Non contano come entrate o uscite.</p>
      <div class="cols" aria-hidden="true"><span>Giorno</span><span>Importo</span><span>Descrizione</span><span>Da</span><span>A</span><span></span></div>
      <div class="rows">${list.map((r) => `
        <div class="trow" data-trasf="${r.id}" role="button" tabindex="0">
          <span class="c-day">${r.data.d ?? '–'}</span>
          <span class="c-amt"${r.data.espr ? ` title="${esc(r.data.espr)}"` : ''}>${fmt(r.data.val)}</span>
          <span class="c-desc${r.data.note ? '' : ' empty'}">${esc(r.data.note || 'Trasferimento')}</span>
          <span class="c-cat"><span class="c-lbl"><b class="trf-k">Da</b> ${esc(M.accName(r.data.da))}</span></span>
          <span class="c-acc"><span class="c-lbl"><b class="trf-k">A</b> ${esc(M.accName(r.data.a))}</span></span>
          <span class="c-more" aria-hidden="true">${PENCIL}</span>
        </div>`).join('')}</div>`,
    piede: '<button class="add-row" data-addtr>+ Aggiungi trasferimento</button>',
    vuoto: 'Nessun trasferimento in questo mese. I trasferimenti non contano come entrate o uscite.',
  });
}

// Riquadro dei budget: una barra per ognuno; toccandolo si apre l'elenco dei movimenti che lo compongono
function renderBudgets() {
  const box = $('#budget-box', root);
  if (!box) return;
  const list = state.q.length >= 2 ? [] : M.budgetsStato(state.y, state.m);
  if (!list.length) { box.innerHTML = ''; return; }
  const prima = B.fotografaBarre(box);
  const aperto = (s) => budOpen.has(s.b.id);
  const avviso = (s) => s.stato === 'ritmo' || s.stato === 'vicino' || s.stato === 'sforato';
  box.innerHTML = G.gruppoHTML({
    id: 'mese-budget', cls: 'bud-card', titolo: 'Budget', n: list.length, nomi: ['budget', 'budget'],
    anteprima: list.map((s) => ({ desc: M.budgetLabel(s.b), det: B.statoTesto(s).toLowerCase(), amt: `${fmt(s.speso)} / ${fmt(s.disp)}`, cls: avviso(s) ? 'warn' : '' })),
    corpo: `<div class="bud-list">${list.map((s) => B.rowHTML(s, { open: aperto(s), movs: aperto(s) ? M.budgetMovs(s.b, state.y, state.m) : [] })).join('')}</div>
      ${list.some((s) => s.inCorso) ? '<p class="bud-legend muted">Il segno sulla barra indica a che punto è il periodo.</p>' : ''}`,
    piede: '<a class="add-row" href="#budget">Gestisci</a>',
  });
  B.animaBarre(box, prima);
}

function bindBudgets(box) {
  box.addEventListener('click', (e) => {
    const head = e.target.closest('.bud-head');
    if (!head) return;
    const row = head.closest('.bud');
    const open = !budOpen.has(row.dataset.id);
    if (open) budOpen.add(row.dataset.id); else budOpen.delete(row.dataset.id);
    const b = store.get(row.dataset.id);
    const det = $('.bud-det', row);
    det.innerHTML = open && b ? B.movListHTML(M.budgetMovs(b, state.y, state.m)) : '';
    det.hidden = !open;
    head.setAttribute('aria-expanded', String(open));
  });
}

function updateSums() {
  renderBudgets();
  const list = M.movsOf(state.y, state.m);
  const s = M.sums(list);
  // Totali del mese: il saldo in grande sul verde acqua, entrate e uscite, e le tre capsule del logo calcolate sui totali
  const hero = $('#mese-hero', root);
  if (hero) {
    const max = Math.max(s.tin, s.tout, Math.abs(s.saldo)) || 1;
    const h = (v) => Math.max(0, Math.abs(v) / max * 100).toFixed(1);
    // Il saldo conta (ui.contaImporti): da zero entrando nel mese, dal valore di prima dopo una modifica. Le capsule
    // crescono dalla base entrando (CSS, sotto .entra) e, dopo una modifica, passano dall'altezza di prima alla nuova.
    const prima = [...hero.querySelectorAll('.mh-caps i')].map((c) => c.getBoundingClientRect().height);
    hero.innerHTML = `
      <div class="mh-text">
        <p class="hb-label">Saldo del mese</p>
        <p class="hb-num" data-conta="mese" data-fmt="segno" data-val="${s.saldo}">${fmtSigned(s.saldo)}</p>
        <p class="mh-io"><span><i class="cap in"></i><span class="sr">Entrate </span>${fmtEur(s.tin)}</span><span><i class="cap out"></i><span class="sr">Uscite </span>${fmtEur(s.tout)}</span></p>
      </div>
      <div class="mh-caps" aria-hidden="true"><i class="in" style="--h:${h(s.tin)}%"></i><i class="out" style="--h:${h(s.tout)}%"></i><i class="${s.saldo < 0 ? 'neg' : 'pos'}" style="--h:${h(s.saldo)}%"></i></div>`;
    contaImporti(hero);
    if (prima.length) hero.querySelectorAll('.mh-caps i').forEach((c, i) => {
      const h1 = c.getBoundingClientRect().height;
      if (h1 && Math.abs(prima[i] - h1) > 0.5) anima(c, [{ transform: `scaleY(${prima[i] / h1})` }, { transform: 'none' }], { durata: '--t-move', curva: '--e-spring' });
    });
  }
  for (const [t, v] of [['in', s.tin], ['out', s.tout]]) {
    const e = root.querySelector(`#gr-mese-${t} [data-gr-tot]`);
    if (e) e.textContent = fmtEur(v);
  }
  updateCats();
}

// Torte per categoria in fondo all'elenco: si aggiornano a ogni modifica, ricordando i dettagli aperti.
function updateCats() {
  const list = M.movsOf(state.y, state.m);
  for (const t of ['in', 'out']) {
    const box = root.querySelector(`#mese-cat-${t}`);
    if (!box) continue;
    const aperte = [...box.querySelectorAll('.catbar[aria-expanded="true"]')].map((b) => b.dataset.cat);
    const tortaAperta = !!box.querySelector('.cat-split.open');
    box.innerHTML = catBars(list, t);
    if (tortaAperta) setPieOpen(box.querySelector('.cat-split'), true);
    for (const b of box.querySelectorAll('.catbar')) {
      if (aperte.includes(b.dataset.cat)) toggleCat(b, list);
    }
  }
}

const rec = (row) => store.get(row.dataset.id);

function bindBody(body) {
  bindDrag(body);
  body.addEventListener('click', async (e) => {
    const cb = e.target.closest('.catbar');
    if (cb) { toggleCat(cb, cb.closest('.search-res') ? searchList : M.movsOf(state.y, state.m)); return; }
    const lay = e.target.closest('[data-layout]');
    if (lay) {
      if (lay.getAttribute('aria-pressed') === 'true') return;
      setLayout(lay.dataset.layout); renderBody(); ingresso(body, 'su'); return;
    }
    const add = e.target.closest('[data-add]');
    if (add) { addRow(add.dataset.add); return; }
    if (e.target.closest('[data-addtr]')) {
      const t = today();
      const date = state.y === t.y && state.m === t.m ? M.todayIso() : M.isoOf(state.y, state.m, 1);
      transferDialog({ date, onDone: () => renderBody(undefined, 'modifica') });
      return;
    }
    const tr = e.target.closest('[data-trasf]');
    if (tr) { transferDialog({ rec: store.get(tr.dataset.trasf), onDone: () => renderBody(undefined, 'modifica') }); return; }
    const rmtag = e.target.closest('[data-rmtag]');
    if (rmtag) {
      const row = rmtag.closest(ROW); const r = rec(row);
      store.patch(r.id, { tags: (r.data.tags || []).filter((t) => t !== rmtag.dataset.rmtag) });
      replaceRow(r.id, true);
      return;
    }
    const actEl = e.target.closest('[data-act]');
    const act = actEl?.dataset.act;
    const row = e.target.closest(ROW);
    // Un tocco sulla riga (fuori dai pulsanti e dai link) apre o chiude le voci extra
    if (row && !act && !e.target.closest('.details, button, a, input, select, textarea, label')) { vibra('tocco'); toggleDetails(row); return; }
    if (!row || !act) return;
    if (act === 'exp') { vibra('tocco'); toggleDetails(row); return; }
    const r = rec(row);
    if (act === 'edit' && r) {
      movDialog({
        rec: r, sceltaTipo: sceglieTipo(),
        onDone: (id, data) => {
          if (!data || (data.y === state.y && data.m === state.m)) { renderBody(id ?? undefined, 'modifica'); return; }
          renderBody(undefined, 'modifica');
          toast(`Spostato in ${M.MESI[data.m - 1]} ${data.y}`, { action: 'Vai', onAction: () => { location.hash = `#mese/${ymHash(data.y, data.m)}/${id}`; } });
        },
      });
    }
    if (act === 'split' && r) splitEditor(r, () => { replaceRow(r.id); renderAlerts(); });
    if (act === 'ric' && r) ricDialog({ seed: ricSeedFromMov(r), onDone: () => renderBody(undefined, 'modifica') });
    if (act === 'dup' && r) {
      const id = store.newId();
      store.save('mov', id, { ...M.copiaMov(r.data), ord: Date.now() }); // la copia è un movimento normale, non una scadenza
      vibra('conferma');
      renderBody(id, 'nuovo');
      toast('Movimento duplicato');
    }
    if (act === 'del' && r) {
      const ok = await confirmBox(`Eliminare "${r.data.desc || 'movimento senza descrizione'}" (${fmtEur(r.data.val)})?`, { ok: 'Elimina', danger: true });
      if (!ok) return;
      const backup = { ...r.data };
      store.remove(r.id);
      vibra('elimina');
      renderBody(undefined, 'modifica');
      toast('Movimento eliminato', { action: 'Annulla', onAction: () => { store.save('mov', r.id, backup); renderBody(r.id, 'nuovo'); } });
    }
  });

  // Il tag scritto nelle voci extra si aggiunge quando si lascia il campo
  body.addEventListener('focusout', (e) => {
    const inp = e.target;
    const row = inp.closest?.(ROW);
    if (row?.isConnected && inp.matches?.('[data-tagin]') && inp.value.trim()) addTag(row, inp.value);
  });

  body.addEventListener('change', (e) => {
    const f = e.target.dataset?.f;
    const row = e.target.closest(ROW);
    if (!row || !f) return;
    const r = rec(row);
    if (!r) return;
    if (f === 'note') {
      const note = e.target.value.trim() || null;
      store.patch(r.id, { note });
      row.classList.toggle('has-note', !!note);
    }
    if (f === 'escl') {
      store.patch(r.id, { escl: e.target.checked });
      row.classList.toggle('excluded', e.target.checked);
    }
    updateSums();
    if (f === 'escl' && row.classList.contains('nodate')) renderBody(); // il calendario mostra i totali di ogni giorno
  });

  body.addEventListener('keydown', (e) => {
    if (e.target.matches?.('[data-tagin]') && (e.key === 'Enter' || e.key === ',')) {
      e.preventDefault();
      const v = e.target.value;
      e.target.value = '';
      if (v.trim()) addTag(e.target.closest(ROW), v, true);
      return;
    }
    // Da tastiera la riga si apre con Invio o Spazio
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.row')) { e.preventDefault(); vibra('tocco'); toggleDetails(e.target); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.trow')) { e.preventDefault(); e.target.click(); }
  });
}

// ---------------------------------------------------------------- riordino
// Tenendo premuto su un movimento (mezzo secondo scarso) lo si può trascinare, ma solo tra i movimenti dello
// stesso giorno e dello stesso riquadro (nell'elenco entrate o uscite, nel calendario il giorno scelto).
// L'ordine è il campo `ord`, che conta solo tra movimenti con lo stesso giorno.
const HOLD_MS = 380; // durata della pressione prima di poter trascinare
const HOLD_SLOP = 8; // di quanto ci si può muovere durante la pressione senza annullarla (è uno scorrimento)
let drag = null; // { row, pid, x, y, cy, timer, raf, active, grab, group, orig, anchor }
let dragClick = false; // il clic che segue un trascinamento non deve aprire le voci extra

const dayOf = (el) => rec(el)?.data.d ?? null;

function dragGroup(row) {
  const d = dayOf(row);
  return [...row.parentNode.children].filter((el) => el.matches?.('.row') && dayOf(el) === d);
}

function dragEnd(commit) {
  const dg = drag;
  if (!dg) return;
  drag = null;
  clearTimeout(dg.timer);
  cancelAnimationFrame(dg.raf);
  if (!dg.active) return;
  vibra('rilascio');
  const { row } = dg;
  const da = row.getBoundingClientRect().top;
  row.classList.remove('dragging');
  row.style.transform = '';
  const dy = da - row.getBoundingClientRect().top;
  if (Math.abs(dy) > 0.5) anima(row, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { durata: '--t-move', curva: '--e-spring' });
  root?.classList.remove('is-dragging');
  dragClick = true;
  setTimeout(() => { dragClick = false; }, 60);
  const ids = dragGroup(row).map((el) => el.dataset.id);
  if (!row.isConnected) return;
  if (!commit) { // ripristina l'ordine di partenza
    const parent = row.parentNode;
    for (const id of dg.orig) parent.insertBefore(parent.querySelector(`.row[data-id="${CSS.escape(id)}"]`), dg.anchor);
    return;
  }
  if (ids.join() !== dg.orig.join()) saveOrder(ids);
}

// Rinumera `ord` per tutti i movimenti del giorno: quelli trascinati prendono i posti già occupati dal loro gruppo
function saveOrder(ids) {
  const d = store.get(ids[0])?.data.d ?? null;
  const day = M.movsOf(state.y, state.m).filter((r) => (r.data.d ?? null) === d);
  const set = new Set(ids);
  let k = 0;
  day.map((r) => (set.has(r.id) ? ids[k++] : r.id)).forEach((id, i) => {
    if (store.get(id)?.data.ord !== i) store.patch(id, { ord: i });
  });
}

function dragMove(e) {
  const dg = drag;
  const { row } = dg;
  if (!row.isConnected) { dragEnd(false); return; }
  dg.cy = e.clientY;
  // Il movimento segue il dito; se ha passato metà di un altro movimento del gruppo, ne prende il posto
  const others = dg.group.filter((el) => el !== row);
  // la metà di un'altra riga si misura senza lo spostamento in corso (FLIP), cioè al suo posto d'arrivo
  const meta = (el) => { const b = el.getBoundingClientRect(); return b.top - spostamento(el) + b.height / 2; };
  const next = others.find((el) => e.clientY < meta(el));
  const sposta = (fn) => flip(row.parentNode, fn, { sel: '.row:not(.dragging)', durata: '--t-move', curva: '--e-out' });
  // ogni posizione superata vibra 'scatto'
  if (next) { if (row.nextElementSibling !== next) { vibra('scatto'); sposta(() => next.before(row)); } }
  else if (others.length && row.previousElementSibling !== others[others.length - 1]) { vibra('scatto'); sposta(() => others[others.length - 1].after(row)); }
  row.style.transform = '';
  row.style.transform = `translateY(${e.clientY - dg.grab - row.getBoundingClientRect().top}px)`;
}

// Spostamento verticale ancora in corso di una riga che sta scorrendo al suo posto (animazione FLIP)
function spostamento(el) {
  const t = getComputedStyle(el).transform;
  return t && t !== 'none' ? new DOMMatrixReadOnly(t).m42 : 0;
}

// Vicino al bordo dello schermo la pagina scorre da sola, mentre si trascina
function dragScroll() {
  const dg = drag;
  if (!dg?.active) return;
  const edge = 70;
  const dy = dg.cy < edge ? -Math.ceil((edge - dg.cy) / 5) : dg.cy > innerHeight - edge ? Math.ceil((dg.cy - (innerHeight - edge)) / 5) : 0;
  if (dy) {
    scrollBy(0, dy);
    dragMove({ clientY: dg.cy });
  }
  dg.raf = requestAnimationFrame(dragScroll);
}

function bindDrag(body) {
  body.addEventListener('pointerdown', (e) => {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const row = e.target.closest?.(ROW);
    if (!row || e.target.closest('.details, button, a, input, select, textarea, label')) return;
    const group = dragGroup(row);
    if (group.length < 2) return;
    drag = { row, id: row.dataset.id, pid: e.pointerId, x: e.clientX, y: e.clientY, cy: e.clientY, active: false, group, orig: group.map((el) => el.dataset.id), anchor: group[group.length - 1].nextElementSibling };
    drag.timer = setTimeout(() => {
      const dg = drag;
      if (!dg || !dg.row.isConnected) return;
      dg.active = true;
      const open = dg.row.classList.contains('open');
      if (open) toggleDetails(dg.row, false, true); // una riga aperta è alta: la si chiude per trascinarla
      dg.grab = dg.y - dg.row.getBoundingClientRect().top;
      dg.row.classList.add('dragging');
      root.classList.add('is-dragging');
      try { dg.row.setPointerCapture(dg.pid); } catch {}
      vibra('presa');
      dg.raf = requestAnimationFrame(dragScroll);
    }, HOLD_MS);
  });

  body.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (drag.active) { e.preventDefault(); dragMove(e); return; }
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > HOLD_SLOP) dragEnd(false); // si sta scorrendo, non premendo
  });
  const fine = (commit) => (e) => { if (drag && e.pointerId === drag.pid) dragEnd(commit); };
  body.addEventListener('pointerup', fine(true));
  body.addEventListener('pointercancel', fine(false));
  // Sul telefono, una volta iniziato il trascinamento la pagina non deve scorrere né aprire il menu del tasto lungo
  body.addEventListener('touchmove', (e) => { if (drag?.active) e.preventDefault(); }, { passive: false });
  body.addEventListener('contextmenu', (e) => { if (drag && e.target.closest?.(ROW)) e.preventDefault(); });
  body.addEventListener('click', (e) => { if (dragClick) { e.stopPropagation(); e.preventDefault(); dragClick = false; } }, true);
}

function addTag(row, raw, refocus = false) {
  const r = rec(row);
  if (!r) return;
  const tags = [...(r.data.tags || [])];
  const prima = tags.length;
  for (const part of raw.split(',')) {
    const t = M.normTag(part);
    if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
  }
  if (tags.length > prima) vibra('tocco'); // tag aggiunto
  store.patch(r.id, { tags });
  replaceRow(r.id, true);
  if (refocus) root.querySelector(`.row[data-id="${CSS.escape(r.id)}"] [data-tagin]`)?.focus();
}

// Nei riquadri separati di entrate e uscite il tipo lo ha già scelto chi preme il pulsante: nella finestra non si chiede di nuovo.
// Nell'elenco unico e nel calendario, dove i movimenti sono mescolati, si sceglie nella finestra.
const sceglieTipo = () => mode() === 'cal' || layout() === 'all';

// "+ Aggiungi uscita/entrata" apre una finestra come quella dei trasferimenti, con i pulsanti Annulla e Aggiungi
function addRow(tipo, day, sceltaTipo = sceglieTipo()) {
  const t = today();
  movDialog({
    tipo, sceltaTipo, y: state.y, m: state.m, d: day ?? (state.y === t.y && state.m === t.m ? t.d : null),
    onDone: (id, data) => {
      if (!data || (data.y === state.y && data.m === state.m)) { renderBody(id ?? undefined, 'nuovo'); return; }
      renderBody(undefined, 'modifica');
      toast(`Aggiunto in ${M.MESI[data.m - 1]} ${data.y}`, { action: 'Vai', onAction: () => { location.hash = `#mese/${ymHash(data.y, data.m)}/${id}`; } });
    },
  });
}

// Pulsante "Nuovo" del telefono: un'uscita nel mese mostrato (nel calendario il giorno scelto), con la scelta del tipo
export function nuovoMovimento() {
  addRow('out', mode() === 'cal' && selDay ? selDay : undefined, true);
}

// ---------------------------------------------------------------- ricerca
function renderSearch(body) {
  const raw = state.q.trim();
  const isTag = raw.startsWith('#');
  const q = (isTag ? M.normTag(raw) : raw).toLowerCase();
  const qNum = q.replace(',', '.');
  const res = M.movs().filter((r) => {
    const d = r.data;
    const tags = (d.tags || []).map((t) => t.toLowerCase());
    if (isTag) return tags.includes(q);
    const cat = (M.catById(d.cat)?.data.nome || '') + ' ' + (M.subOf(r)?.data.nome || '');
    return (d.desc || '').toLowerCase().includes(q) || (d.note || '').toLowerCase().includes(q) ||
      cat.toLowerCase().includes(q) || tags.some((t) => t.includes(q)) ||
      M.contiLabel(r).toLowerCase().includes(q) || (d.val != null && String(d.val).includes(qNum));
  }).sort((a, b) => b.data.y - a.data.y || b.data.m - a.data.m || (b.data.d ?? 0) - (a.data.d ?? 0));
  searchList = res;
  const s = M.sums(res);
  let html = `<div class="search-res"><div class="search-sum"><p>${res.length} ${res.length === 1 ? 'movimento' : 'movimenti'}`;
  if (res.length) html += `: entrate <b class="in">${fmtEur(s.tin)}</b>, uscite <b class="out">${fmtEur(s.tout)}</b>`;
  html += `</p>${res.length ? '<button class="btn ghost small" data-bulktag>Aggiungi un tag a tutti</button>' : ''}</div>`;
  // Con un tag: come si ripartiscono le spese e le entrate tra le categorie
  if (isTag && res.length) {
    for (const [t, titolo] of [['in', 'Entrate'], ['out', 'Uscite']]) {
      if (res.some((r) => r.data.tipo === t && !r.data.escl && typeof r.data.val === 'number')) {
        html += `<section class="card"><h2>${titolo} per categoria</h2>${catBars(res, t)}</section>`;
      }
    }
  }
  let lastKey = '';
  for (const r of res.slice(0, 400)) {
    const d = r.data;
    const key = `${d.y}-${d.m}`;
    if (key !== lastKey) { html += `<h3>${M.MESI[d.m - 1]} ${d.y}</h3>`; lastKey = key; }
    const cat = M.catById(d.cat);
    html += `<a class="res-row t-${d.tipo}${d.escl ? ' excluded' : ''}" href="#mese/${ymHash(d.y, d.m)}/${r.id}">
      <span class="res-day">${d.d ?? ''}</span>
      <span class="res-desc">${esc(d.desc || '(senza descrizione)')}${d.note ? `<small>${esc(d.note)}</small>` : ''}</span>
      <span class="res-meta">${esc(M.catLabel(cat))}${M.subOf(r) ? ' · ' + esc(M.subOf(r).data.nome) : ''}${d.conti?.length ? ', ' + esc(M.contiLabel(r)) : ''}
        ${(d.tags || []).map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}</span>
      <span class="res-amt">${d.tipo === 'in' ? '+' : '−'}${fmt(d.val)}</span>
    </a>`;
  }
  if (res.length > 400) html += '<p class="muted">Mostro i 400 più recenti: affina la ricerca per vedere gli altri.</p>';
  body.innerHTML = html + '</div>';
  const bulk = $('[data-bulktag]', body);
  if (bulk) bulk.onclick = async () => {
    const t = M.normTag((await promptBox(`Tag da aggiungere a ${res.length} movimenti`, '', { ok: 'Aggiungi' })) || '');
    if (!t) return;
    for (const r of res) {
      const tags = r.data.tags || [];
      if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) store.patch(r.id, { tags: [...tags, t] });
    }
    vibra('tocco');
    toast(`Tag #${t} aggiunto`);
    renderBody();
  };
}

// ---------------------------------------------------------------- calendario
const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

function renderCalendar(body) {
  const { y, m } = state;
  const list = M.movsOf(y, m);
  const n = daysIn(y, m);
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const per = Array.from({ length: n + 1 }, () => ({ tin: 0, tout: 0, items: [] }));
  for (const r of list) {
    if (r.data.d == null) continue;
    const o = per[r.data.d];
    o.items.push(r);
    if (r.data.escl || typeof r.data.val !== 'number') continue;
    if (r.data.tipo === 'in') o.tin += r.data.val; else o.tout += r.data.val;
  }
  const max = Math.max(1, ...per.map((o) => Math.abs(o.tin - o.tout))); // saldo giornaliero più alto (in valore assoluto) del mese
  const t = today();
  const isNow = y === t.y && m === t.m;
  let cells = GIORNI.map((g) => `<div class="cal-h">${g}</div>`).join('');
  for (let i = 0; i < first; i++) cells += '<div class="cal-pad"></div>';
  for (let d = 1; d <= n; d++) {
    const o = per[d];
    // Sfondo: una delle cinque tinte verdi (saldo del giorno positivo) o rosse (negativo), più intensa quanto più è grande
    const sal = Math.round((o.tin - o.tout) * 100) / 100;
    const liv = sal ? Math.min(5, Math.max(1, Math.ceil(Math.sqrt(Math.abs(sal) / max) * 5))) : 0;
    // --r: riga della griglia, per la comparsa delle caselle riga per riga (CSS, sotto .entra)
    const riga = Math.floor((first + d - 1) / 7);
    cells += `<button class="cal-day${isNow && d === t.d ? ' today' : ''}${d === selDay ? ' sel' : ''}${liv ? ' tinta' : ''}" data-day="${d}" style="--r:${riga}${liv ? `;--cal:var(--cal-${sal > 0 ? 'in' : 'out'}-${liv})` : ''}">
      <span class="cal-n">${d}</span>
      ${o.tin ? `<span class="cal-in">${calAmt('+', o.tin)}</span>` : ''}
      ${o.tout ? `<span class="cal-out">${calAmt('−', o.tout)}</span>` : ''}
      ${o.tin && o.tout ? calSaldo(o.tin - o.tout) : ''}
    </button>`;
  }
  const senza = list.filter((r) => r.data.d == null);
  body.innerHTML = `
    <section class="cal-card">
      <div class="cal-grid">${cells}</div>
    </section>
    <div id="cal-panel"></div>
    ${senza.length ? G.gruppoHTML({ id: 'mese-senza', cls: 'cal-senza', titolo: 'Senza giorno', n: senza.length, nomi: ['movimento', 'movimenti'],
      anteprima: senza.map(anteprimaMov), corpo: `<div class="rows">${senza.map(calItem).join('')}</div>` }) : ''}
    ${footerHTML()}`;
  paintDay(per);
  body.querySelector('.cal-grid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b) return;
    if (Number(b.dataset.day) === selDay) return;
    vibra('tocco');
    selDay = Number(b.dataset.day);
    $$('.cal-day', body).forEach((x) => x.classList.toggle('sel', x === b));
    paintDay(per);
    ingresso($('#cal-panel', root), 'dissolvi'); // il pannello del giorno cambia contenuto in dissolvenza
  });
}

// Importo nella cella: intero con i decimali sul computer; su telefono con i decimali sotto i 100 €, poi abbreviato,
// con il segno come sul computer (da 100 senza decimali, da 1.000 in migliaia, "1,2k"; da 10.000 senza decimali, "12k"). Se non entra, il testo termina con "…".
const calAmt = (sg, n) => {
  const corto = n < 100 ? fmt(n) : n >= 10000 ? `${Math.round(n / 1000).toLocaleString('it-IT')}k`
    : n >= 1000 ? `${(Math.round(n / 100) / 10).toLocaleString('it-IT')}k` : Math.round(n).toLocaleString('it-IT');
  return `<span class="full">${sg}${fmt(n)}</span><span class="short">${sg}${corto}</span>`;
};

// Saldo del giorno nella cella del calendario (solo se ci sono sia entrate sia uscite)
const calSaldo = (v) => {
  const r = Math.round(v * 100) / 100;
  const sg = r > 0 ? '+' : r < 0 ? '−' : '';
  return `<span class="cal-sal ${saldoCls(r)}">${calAmt(sg, Math.abs(r))}</span>`;
};

// Voce del calendario: identica alla riga dell'elenco, senza il giorno
const calItem = (r) => rowHTML(r, { nodate: true, open: openCal.has(r.id) });

function paintDay(per) {
  const panel = $('#cal-panel', root);
  if (!panel) return;
  if (!selDay) { panel.innerHTML = '<p class="muted cal-hint">Tocca un giorno per vedere i movimenti.</p>'; return; }
  const o = per[selDay];
  const nome = new Date(state.y, state.m - 1, selDay).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  // I movimenti del giorno sono un gruppo espandibile, con il saldo del giorno come totale
  panel.innerHTML = G.gruppoHTML({
    id: 'mese-giorno', cls: 'cal-giorno', titolo: nome.charAt(0).toUpperCase() + nome.slice(1), tono: 'prim',
    totale: o.tin || o.tout ? fmtSigned(o.tin - o.tout) : '', totCls: saldoCls(o.tin - o.tout), n: o.items.length, nomi: ['movimento', 'movimenti'],
    anteprima: o.items.map((r) => anteprimaMov(r, { senzaData: true })), corpo: `<div class="rows">${o.items.map(calItem).join('')}</div>`,
    piede: '<button class="add-row" data-calnew>+ Aggiungi movimento</button>', vuoto: 'Nessun movimento in questo giorno.',
  });
  $$('[data-calnew]', panel).forEach((b) => b.addEventListener('click', () => {
    addRow('out', selDay); // il tipo si sceglie nella finestra
  }));
}
