import * as store from './store.js';
import * as M from './model.js';
import { parseAmount, fmt, fmtEur, saldoCls, plain, round2 } from './expr.js';
import { esc, $, $$, modal, toast, confirmBox, errore, lampeggia, vibra } from './ui.js';
import { dateInput } from './datepick.js';
import * as G from './gruppi.js';

let root;
const FILTER_KEY = 'contabilita.debitiFiltro';
const filtro = () => { try { return localStorage.getItem(FILTER_KEY) || 'aperti'; } catch { return 'aperti'; } };
const fmtD = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

export function render(el) { root = el; draw(); }
export function redraw() { if (root && root.isConnected) draw(); }

function draw() {
  const t = M.debtTotals();
  const f = filtro();
  const all = M.debts().sort((a, b) => (b.data.data || '').localeCompare(a.data.data || '') || b.data.ord - a.data.ord);
  const list = all.filter((r) => f === 'tutti' || (f === 'aperti' ? M.residuo(r) > 0.005 : M.residuo(r) <= 0.005));
  // raggruppo per persona
  const byP = new Map();
  for (const r of list) {
    const k = r.data.persona || '(senza nome)';
    if (!byP.has(k)) byP.set(k, []);
    byP.get(k).push(r);
  }
  // quante persone ti devono soldi e a quante ne devi (saldo per persona, solo sulle voci aperte)
  const netti = new Map();
  for (const r of all) { const k = r.data.persona || '(senza nome)'; netti.set(k, (netti.get(k) || 0) + (r.data.tipo === 'credito' ? 1 : -1) * M.residuo(r)); }
  const nCred = [...netti.values()].filter((v) => v > 0.005).length, nDeb = [...netti.values()].filter((v) => v < -0.005).length;
  const persone = (n) => (n === 1 ? '1 persona' : `${n} persone`);
  root.innerHTML = `
    <section class="debiti">
      <header class="page-head">
        <h1>Debiti e crediti</h1>
        <button class="btn primary" data-act="new">Nuovo</button>
      </header>
      <dl class="stats stats-sub debiti-stats">
        <div class="st-in"><dt>Ti devono</dt><dd class="in">${fmtEur(t.crediti)}</dd><small>${persone(nCred)}</small></div>
        <div class="st-out"><dt>Devi</dt><dd class="out">${fmtEur(t.debiti)}</dd><small>${persone(nDeb)}</small></div>
        <div><dt>Saldo</dt><dd class="${saldoCls(t.netto)}">${t.netto >= 0 ? '+' : '−'}${fmtEur(Math.abs(t.netto))}</dd></div>
      </dl>
      ${rateBox()}
      <nav class="chips" aria-label="Filtro" data-scorre>
        ${[['aperti', 'Da saldare'], ['saldati', 'Saldati'], ['tutti', 'Tutti']].map(([k, n]) =>
          `<button class="chip${k === f ? ' on' : ''}" data-filter="${k}">${n}</button>`).join('')}
      </nav>
      ${list.length ? [...byP.entries()].map(([p, items]) => personBlock(p, items)).join('') : `
        <div class="empty-hint"><p>${all.length ? 'Nessuna voce in questo elenco.' : `Qui tieni traccia dei soldi che hai prestato o che ti hanno prestato.
          Per esempio: paghi una cena da 68 € per quattro, segni 17 € come tua uscita e un credito di 51 € verso gli altri.`}</p></div>`}
    </section>`;
  bind();
}

// Pagamenti a rate: il residuo è un debito calcolato dai piani (non ci sono voci qui)
function rateBox() {
  const t = M.rateTotali();
  const prossima = M.rateInScadenza(31)[0];
  if (!M.piani().length) return `<a class="rate-box empty" href="#rate"><span>Pagamenti a rate</span><small>Acquisti pagati a rate (PayPal, Klarna, finanziamenti…)</small></a>`;
  return `<a class="rate-box" href="#rate">
    <span>Rate ancora da pagare<small>${t.aperti ? `${t.aperti === 1 ? '1 pagamento a rate in corso' : `${t.aperti} pagamenti a rate in corso`}${prossima ? `, prossima rata il ${fmtD(prossima.date)}` : ''}` : 'Nessun pagamento a rate in corso'}</small></span>
    <b class="${t.residuo > 0.005 ? 'out' : 'muted'}">${fmtEur(t.residuo)}</b>
  </a>`;
}

// Una persona è un gruppo espandibile: nel titolo il nome e quanto ti deve (o gli devi), sotto le sue voci
const slug = (p) => p.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'senza-nome';
function personBlock(p, items) {
  let net = 0;
  for (const r of items) net += (r.data.tipo === 'credito' ? 1 : -1) * M.residuo(r);
  net = round2(net);
  return G.gruppoHTML({
    id: 'debiti-p-' + slug(p), cls: 'person', titolo: p, tono: net > 0.005 ? 'in' : net < -0.005 ? 'out' : '',
    totale: net > 0.005 ? `ti deve ${fmtEur(net)}` : net < -0.005 ? `gli devi ${fmtEur(-net)}` : 'in pari',
    totCls: net > 0.005 ? 'in' : net < -0.005 ? 'out' : 'muted', n: items.length, nomi: ['voce', 'voci'],
    anteprima: items.map((r) => { const res = M.residuo(r); return { desc: r.data.desc || '(senza descrizione)', det: fmtD(r.data.data),
      amt: res <= 0.005 ? 'Saldato' : fmt(res), cls: res <= 0.005 ? '' : r.data.tipo === 'credito' ? 'in' : 'out' }; }),
    corpo: `<div class="debt-list">${items.map(item).join('')}</div>`,
  });
}

function item(r) {
  const d = r.data;
  const res = M.residuo(r);
  const saldato = res <= 0.005;
  const pct = d.val > 0 ? Math.min(100, ((d.val - res) / d.val) * 100) : 0;
  // con dei rimborsi la voce è la barra (riempita per la parte già restituita)
  const parziale = (d.rimborsi || []).length && !saldato;
  return `<button class="debt ${d.tipo}${saldato ? ' done' : ''}${parziale ? ' riempi' : ''}" data-id="${r.id}"${parziale ? ` style="--p:${pct.toFixed(1)}%"` : ''}>
    <span class="debt-kind">${d.tipo === 'credito' ? 'Ti deve' : 'Devi'}</span>
    <span class="debt-desc">${esc(d.desc || '(senza descrizione)')}<small>${fmtD(d.data)}${d.fondo ? ', ' + esc(M.accName(d.fondo)) : ''}</small></span>
    <span class="debt-amt">${saldato ? 'Saldato' : fmtEur(res)}${!saldato && res < d.val ? `<small>di ${fmtEur(d.val)}</small>` : ''}</span>
  </button>`;
}

function bind() {
  $('[data-act="new"]', root).onclick = () => editor(null);
  $$('[data-filter]', root).forEach((b) => b.addEventListener('click', () => {
    try { localStorage.setItem(FILTER_KEY, b.dataset.filter); } catch {}
    draw();
  }));
  $$('.debt[data-id]', root).forEach((b) => b.addEventListener('click', () => editor(store.get(b.dataset.id))));
}

const fondoOptions = (sel) => '<option value="">Nessuno (non tocca i fondi)</option>' +
  M.accounts().map((c) => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.data.nome)}</option>`).join('');

function amountBinding(input, get, set) {
  input.addEventListener('focus', () => { const v = get(); input.value = v ? (v.espr || plain(v.val)) : ''; input.select(); });
  input.addEventListener('blur', () => {
    try { const p = parseAmount(input.value); set(p); } catch (e) { vibra('errore'); toast(e.message); }
    const v = get(); input.value = v ? fmt(v.val) : '';
  });
}

function editor(rec) {
  const isNew = !rec;
  const d = rec ? JSON.parse(JSON.stringify(rec.data)) : {
    tipo: 'credito', persona: '', desc: '', val: null, espr: null, data: M.todayIso(), fondo: '', rimborsi: [], note: null, ord: Date.now(),
  };
  const auto = M.autoAttivo();
  const dlg = modal(`
    <form class="dlg" method="dialog">
      <header class="dlg-head"><h2>${isNew ? 'Nuovo debito o credito' : 'Debito o credito'}</h2><button type="button" class="icon-btn" data-x aria-label="Chiudi">×</button></header>
      <div class="seg wide" role="group">
        <button type="button" data-tipo="credito" aria-pressed="${d.tipo === 'credito'}">Mi deve dei soldi</button>
        <button type="button" data-tipo="debito" aria-pressed="${d.tipo === 'debito'}">Devo dei soldi</button>
      </div>
      <div class="form-grid">
        <label class="field"><span>Persona</span><input name="persona" list="dl-persone" value="${esc(d.persona)}" required autocomplete="off"></label>
        <label class="field"><span>Importo</span><input name="val" class="amt" inputmode="decimal" value="${d.val == null ? '' : fmt(d.val)}" required></label>
        <label class="field"><span>Per cosa</span><input name="desc" value="${esc(d.desc)}" placeholder="es. cena di sabato" autocomplete="off"></label>
        <label class="field"><span>Data</span>${dateInput({ name: 'data', value: d.data })}</label>
      </div>
      ${auto ? `<label class="field"><span data-fondo-label></span><select name="fondo">${fondoOptions(d.fondo)}</select></label>
      <p class="muted small-note">Se i soldi sono usciti o entrati davvero da un tuo fondo, sceglilo: il saldo del fondo resta corretto
        senza contare il prestito come spesa o entrata.</p>` : ''}
      <label class="field"><span>Nota</span><input name="note" value="${esc(d.note || '')}" autocomplete="off"></label>
      ${isNew ? '' : '<div class="rimborsi"><h3>Rimborsi</h3><div data-rimb></div><div class="btn-row"><button type="button" class="btn small" data-addr>+ Registra un rimborso</button><button type="button" class="btn small ghost" data-full>Segna come saldato</button></div></div>'}
      <div class="actions">
        ${isNew ? '' : '<button type="button" class="btn ghost danger" data-del>Elimina</button><span class="spacer"></span>'}
        <button type="button" class="btn ghost" data-x>Annulla</button><button class="btn primary" value="save">Salva</button>
      </div>
    </form>
    <datalist id="dl-persone">${M.persone().map((p) => `<option value="${esc(p)}">`).join('')}</datalist>`, { wide: true });
  const f = $('form', dlg);
  let amount = d.val == null ? null : { val: d.val, espr: d.espr };
  amountBinding(f.val, () => amount, (p) => { amount = p; paintRimb(); });

  function paintTipo() {
    $$('[data-tipo]', f).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tipo === d.tipo)));
    const lab = $('[data-fondo-label]', f);
    if (lab) lab.textContent = d.tipo === 'credito' ? 'Soldi usciti da' : 'Soldi entrati in';
    paintRimb();
  }
  function paintRimb() {
    const box = $('[data-rimb]', f);
    if (!box) return;
    const res = round2((amount?.val || 0) - d.rimborsi.reduce((s, p) => s + (p.val || 0), 0));
    box.innerHTML = (d.rimborsi.length ? d.rimborsi.map((p, i) => `
      <div class="rimb-row" data-i="${i}">
        ${dateInput({ value: p.data, attrs: 'data-rk="data"', label: 'Data' })}
        <input class="amt" data-rk="val" inputmode="decimal" value="${p.val == null ? '' : fmt(p.val)}" aria-label="Importo">
        ${auto ? `<select data-rk="fondo" aria-label="${d.tipo === 'credito' ? 'Ricevuto su' : 'Pagato con'}">${fondoOptions(p.fondo).replace('Nessuno (non tocca i fondi)', 'Nessun fondo')}</select>` : ''}
        <button type="button" class="icon-btn small" data-rmr aria-label="Togli">×</button>
      </div>`).join('') : '<p class="muted">Nessun rimborso registrato.</p>') +
      `<p class="rimb-res">${res > 0.005 ? `Ancora da ${d.tipo === 'credito' ? 'ricevere' : 'restituire'}: <b>${fmtEur(res)}</b>` : res < -0.005 ? `Rimborsato ${fmtEur(-res)} in più` : '<b>Saldato</b>'}</p>`;
    $$('.rimb-row', box).forEach((row) => {
      const i = Number(row.dataset.i);
      amountBinding($('[data-rk="val"]', row), () => (d.rimborsi[i].val == null ? null : d.rimborsi[i]), (p) => {
        d.rimborsi[i].val = p?.val ?? null; d.rimborsi[i].espr = p?.espr ?? null; paintRimb();
      });
      $('[data-rk="data"]', row).addEventListener('change', (e) => { d.rimborsi[i].data = e.target.value; });
      $('[data-rk="fondo"]', row)?.addEventListener('change', (e) => { d.rimborsi[i].fondo = e.target.value; });
    });
  }
  paintTipo();

  f.addEventListener('click', async (e) => {
    const tb = e.target.closest('[data-tipo]');
    if (tb) { d.tipo = tb.dataset.tipo; paintTipo(); }
    if (e.target.closest('[data-x]')) dlg.close();
    const res = () => round2((amount?.val || 0) - d.rimborsi.reduce((s, p) => s + (p.val || 0), 0));
    if (e.target.closest('[data-addr]')) {
      d.rimborsi.push({ data: M.todayIso(), val: res() > 0 ? res() : null, espr: null, fondo: M.cfg().contoIn || '' });
      paintRimb();
    }
    if (e.target.closest('[data-full]')) {
      if (res() > 0.005) { d.rimborsi.push({ data: M.todayIso(), val: res(), espr: null, fondo: '' }); vibra('traguardo'); }
      paintRimb();
      toast(auto ? 'Indica su quale fondo sono arrivati o da quale sono usciti i soldi, poi salva.' : 'Segnato come saldato: premi Salva.');
    }
    const rm = e.target.closest('[data-rmr]');
    if (rm) { d.rimborsi.splice(Number(rm.closest('.rimb-row').dataset.i), 1); paintRimb(); }
    if (e.target.closest('[data-del]')) {
      if (!(await confirmBox('Eliminare questa voce e i suoi rimborsi?', { ok: 'Elimina', danger: true }))) return;
      store.remove(rec.id); vibra('elimina'); dlg.close(); draw();
      toast('Voce eliminata', { action: 'Annulla', onAction: () => { store.save('debt', rec.id, rec.data); draw(); } });
    }
  });
  f.addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value !== 'save') return;
    document.activeElement?.blur?.();
    if (!amount || !(amount.val > 0)) { e.preventDefault(); errore(f.val, "Indica un importo maggiore di zero."); return; }
    if (!f.persona.value.trim()) { e.preventDefault(); errore(f.persona, 'Indica la persona.'); return; }
    const data = {
      ...d, persona: f.persona.value.trim(), desc: f.desc.value.trim(), val: amount.val, espr: amount.espr,
      data: f.data.value, fondo: f.fondo ? f.fondo.value : d.fondo || '', note: f.note.value.trim() || null,
      rimborsi: d.rimborsi.filter((p) => typeof p.val === 'number' && p.val > 0 && p.data),
    };
    store.save('debt', rec ? rec.id : store.newId(), data);
    vibra('conferma');
    toast(isNew ? 'Registrato' : 'Aggiornato');
    draw();
    if (!isNew) lampeggia(root, `.debt[data-id="${CSS.escape(rec.id)}"]`);
  });
}
