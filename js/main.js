import * as store from './store.js';
import * as M from './model.js';
import * as sync from './sync.js';
import * as vMese from './view-mese.js';
import * as vRie from './view-riepilogo.js';
import * as vPat from './view-patrimonio.js';
import * as vSync from './view-sync.js';
import * as vCat from './view-categorie.js';
import * as vDati from './view-dati.js';
import * as vAspetto from './view-aspetto.js';
import * as vConti from './view-conti.js';
import * as vDebiti from './view-debiti.js';
import * as vRic from './view-ricorrenti.js';
import * as vRate from './view-rate.js';
import * as vBudget from './view-budget.js';
import * as vInv from './view-investimenti.js';
import * as demo from './demo.js';
import * as pannelli from './pannelli.js';
import * as dispositivi from './dispositivi.js';
import * as gruppi from './gruppi.js';
import { $, $$, setupTooltips, debounce, toast, avviaSelect, avviaStepper, senzaAnimazioni } from './ui.js';
import { fmtEur } from './expr.js';

const checkTargetsSoon = debounce(() => { checkTargets(); checkBudgets(); }, 400);

const view = () => $('#view');
let current = '';
let pendingRemote = false;

const NAV_OF = { mese: 'mese', cerca: 'mese', tag: 'mese', riepilogo: 'riepilogo', patrimonio: 'patrimonio', conti: 'patrimonio', conto: 'patrimonio', investimenti: 'investimenti', investimento: 'investimenti', debiti: 'debiti', rate: 'debiti', ricorrenti: 'account', budget: 'account', sincronizzazione: 'sync', categorie: 'account', dati: 'account', aspetto: 'account' };
const TITLES = { mese: 'Mese', cerca: 'Cerca', tag: 'Tag', riepilogo: 'Riepilogo', patrimonio: 'Patrimonio', conti: 'Fondi', conto: 'Fondo', investimenti: 'Investimenti', investimento: 'Investimento', debiti: 'Debiti e crediti', rate: 'Pagamenti a rate', ricorrenti: 'Movimenti ricorrenti', budget: 'Budget', sincronizzazione: 'Sincronizzazione', categorie: 'Categorie', dati: 'Importa ed esporta', aspetto: 'Aspetto' };

// Cronologia: ogni pagina aperta andando avanti ricorda da quale pagina si arrivava (history.state.da, con il titolo),
// così il pulsante «‹» in cima alle pagine torna alla schermata precedente. n numera le voci della cronologia.
let ultimo = null; // { titolo, n } dell'ultima pagina mostrata
function titoloDi(name, a) {
  if (name === 'mese' && a) { const [y, m] = a.split('-').map(Number); if (m >= 1 && m <= 12) return `${M.MESI[m - 1]} ${y}`; }
  if (name === 'conto') return store.get(a)?.data.nome || 'Fondo';
  if (name === 'investimento') return store.get(a)?.data.nome || 'Investimento';
  return TITLES[name] || 'Mese';
}

function route() {
  const h = location.hash.replace(/^#/, '');
  const [name, a, b] = h.split('/').map((x) => (x == null ? x : decodeURIComponent(x)));
  // La vecchia pagina Altro non c'è più: il suo indirizzo apre il Mese con il pannello dell'account
  if (name === 'altro') {
    history.replaceState(null, '', location.pathname + location.search + '#mese');
    route();
    pannelli.apriAccount();
    return;
  }
  current = NAV_OF[name || 'mese'] ? (name || 'mese') : 'mese';
  const st = history.state || {};
  if (st.n == null) {
    // pagina nuova (non un passo indietro o avanti nella cronologia)
    history.replaceState({ ...st, n: (ultimo?.n ?? -1) + 1, da: ultimo ? { titolo: ultimo.titolo } : null }, '');
  }
  $$('.nav a').forEach((l) => {
    const on = l.dataset.view === NAV_OF[current];
    l.classList.toggle('on', on);
    if (on) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current');
  });
  // Le pagine che si aprono dal pannello dell'account evidenziano l'avatar
  $('#account-btn')?.classList.toggle('on', NAV_OF[current] === 'account');
  $('#sync-ind')?.classList.toggle('on', NAV_OF[current] === 'sync');
  // Pulsante "Nuovo" (solo telefono) nelle pagine del mese
  const fab = $('#fab');
  if (fab) fab.hidden = NAV_OF[current] !== 'mese';
  document.body.classList.toggle('has-fab', NAV_OF[current] === 'mese');
  window.scrollTo(0, 0);
  if (current === 'mese' || current === 'cerca' || current === 'tag') {
    let y, m;
    if (current === 'mese' && a) [y, m] = a.split('-').map(Number);
    const q = current === 'cerca' ? a || '' : current === 'tag' ? '#' + (a || '') : '';
    vMese.render(view(), { y, m, q, highlight: current === 'mese' ? b : undefined });
  } else if (current === 'riepilogo') vRie.render(view(), { anno: a });
  else if (current === 'patrimonio') vPat.render(view());
  else if (current === 'conti') vConti.renderConfig(view());
  else if (current === 'conto') vConti.renderConto(view(), a);
  else if (current === 'investimenti') vInv.render(view());
  else if (current === 'investimento') vInv.renderDettaglio(view(), a);
  else if (current === 'debiti') vDebiti.render(view());
  else if (current === 'ricorrenti') vRic.render(view());
  else if (current === 'rate') vRate.render(view());
  else if (current === 'budget') vBudget.render(view());
  else if (current === 'sincronizzazione') vSync.render(view());
  else if (current === 'categorie') vCat.render(view());
  else if (current === 'dati') vDati.render(view());
  else if (current === 'aspetto') vAspetto.render(view());
  document.title = TITLES[current] + ' · Rationes' + (demo.attiva ? ' (demo)' : '');
  ultimo = { titolo: titoloDi(current, a), n: history.state?.n ?? 0 };
  pannelli.ricordaStato();
  paintTargetDot();
}

// Pallino sulla voce Patrimonio quando un conto è sotto il target
let lastBelow = null;
function paintTargetDot() {
  const below = M.sottoTarget();
  const dot = $('#target-ind');
  if (dot) { dot.hidden = !below.length; dot.title = below.map((x) => `${x.c.data.nome}: mancano ${fmtEur(x.manca)}`).join('\n'); }
  return below;
}
function checkTargets() {
  const below = paintTargetDot();
  const now = new Map(below.map((x) => [x.c.id, x]));
  if (lastBelow) {
    for (const [id, x] of now) {
      if (!lastBelow.has(id)) toast(`${x.c.data.nome} è sotto il target: mancano ${fmtEur(x.manca)}`, { action: 'Vedi', onAction: () => { location.hash = '#conto/' + id; }, ms: 6000 });
    }
  }
  lastBelow = now;
}

// Avvisi sui budget del periodo in corso: un toast quando uno arriva all'80% o viene sforato.
// Come per i target, al primo controllo si prende solo nota dello stato.
const BUDGET_RANGO = { ok: 0, ritmo: 1, vicino: 2, sforato: 3 };
let lastBudget = null;
function checkBudgets() {
  const t = new Date();
  const now = new Map(M.budgetsStato(t.getFullYear(), t.getMonth() + 1, t).map((s) => [s.b.id, s]));
  if (lastBudget) {
    for (const [id, s] of now) {
      const prima = BUDGET_RANGO[lastBudget.get(id)?.stato ?? 'ok'];
      if (BUDGET_RANGO[s.stato] < 2 || BUDGET_RANGO[s.stato] <= prima) continue;
      const nome = M.budgetLabel(s.b);
      const msg = s.stato === 'sforato' ? `Budget sforato: ${nome}, oltre di ${fmtEur(s.ecc)}`
        : `Budget quasi esaurito: ${nome}, usato il ${Math.floor(s.pct * 100)}%`;
      toast(msg, { action: 'Vedi', onAction: () => { location.hash = '#mese'; }, ms: 6000 });
    }
  }
  lastBudget = now;
}

// Aggiorna la vista quando arrivano dati da un altro dispositivo, senza disturbare chi sta scrivendo
function refreshAfterRemote() {
  const ae = document.activeElement;
  // rimando solo se si sta modificando una riga (non per la casella di ricerca)
  const typing = ae && view().contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName) && ae.id !== 'q';
  if (typing || document.querySelector('dialog[open]')) { pendingRemote = true; return; }
  pendingRemote = false;
  // ridisegno automatico: nessuna animazione (ANIMAZIONI.md, "Niente animazioni sui ridisegni automatici")
  senzaAnimazioni(() => {
    if (current === 'mese' || current === 'cerca' || current === 'tag') vMese.renderBody();
    else if (current === 'riepilogo') vRie.redraw();
    else if (current === 'patrimonio') vPat.redraw();
    else if (current === 'conto') route();
    else if (current === 'investimenti' || current === 'investimento') vInv.redraw();
    else if (current === 'debiti') vDebiti.redraw();
    else if (current === 'ricorrenti') vRic.redraw();
    else if (current === 'rate') vRate.redraw();
    else if (current === 'budget') vBudget.redraw();
  });
}

// Aggiunge i movimenti ricorrenti e le rate arrivati a scadenza. Dopo l'avvio avvisa e aggiorna la vista.
function runScadenze(avvisa = true) {
  const n = M.generaRicorrenti();
  const r = M.generaRate();
  if ((n || r.tot) && avvisa) {
    if (n || r.rate) toast(avvisoScadenze(n, r.rate));
    refreshAfterRemote();
  }
  return { n, r };
}
function avvisoScadenze(n, rate) {
  const parti = [];
  if (n) parti.push(n === 1 ? '1 movimento ricorrente' : `${n} movimenti ricorrenti`);
  if (rate) parti.push(rate === 1 ? '1 rata' : `${rate} rate`);
  return (n + rate === 1 ? (n ? 'Aggiunto ' : 'Aggiunta ') : n ? 'Aggiunti ' : 'Aggiunte ') + parti.join(' e ');
}

async function boot() {
  vAspetto.applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', vAspetto.applyTheme);
  if (demo.attiva) {
    demo.mostraAvviso();
    await demo.controllaVersione().catch(() => {});
  }
  try {
    // in demo un archivio separato: i dati veri non vengono né letti né modificati
    await store.init(demo.attiva ? demo.DB : undefined);
  } catch (e) {
    view().innerHTML = `<div class="empty-hint"><p>Impossibile aprire l'archivio locale del browser (${e.message}).
      Se stai usando la navigazione privata, aprila in una finestra normale.</p></div>`;
    return;
  }
  if (demo.attiva) await demo.prepara().catch((e) => console.error('Dati di esempio non caricati', e));
  M.ensureCategories();
  M.migrate();
  const avvio = runScadenze(false);
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  setupTooltips();
  store.subscribe((info) => { if (info.remote) { M.migrate(); const g = runScadenze(); if (!g.n && !g.r.tot) refreshAfterRemote(); } checkTargetsSoon(); });
  document.addEventListener('focusout', () => {
    if (pendingRemote) setTimeout(() => { if (!view().contains(document.activeElement)) refreshAfterRemote(); }, 50);
  });
  pannelli.avvia();
  gruppi.avvia();
  avviaSelect(); // i select si aprono con la finestra di scelta dell'app
  avviaStepper(); // pulsanti − e + dei campi numerici
  $('#fab')?.addEventListener('click', () => vMese.nuovoMovimento());
  if (!demo.attiva) { dispositivi.avvia(); sync.start(); }
  addEventListener('hashchange', route);
  let lastW = innerWidth;
  addEventListener('resize', debounce(() => {
    if (Math.abs(innerWidth - lastW) < 40) return;
    lastW = innerWidth;
    if (current === 'riepilogo') vRie.redraw();
    if (current === 'patrimonio') vPat.redraw();
    if (current === 'investimento') vInv.redraw();
  }, 200));
  route();
  checkTargets();
  checkBudgets();
  if (avvio.n || avvio.r.rate) toast(avvisoScadenze(avvio.n, avvio.r.rate));
  // le scadenze arrivano anche con l'app aperta (cambio di giorno) o ripresa dopo ore in secondo piano
  document.addEventListener('visibilitychange', () => { if (!document.hidden) runScadenze(); });
  setInterval(() => { if (!document.hidden) runScadenze(); }, 10 * 60 * 1000);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            toast('È disponibile una nuova versione dell\'app', { action: 'Aggiorna', onAction: () => location.reload(), ms: 60000 });
          }
        });
      });
      // Il browser cerca un service worker nuovo solo quando si apre la pagina (o ogni tanto, a caso):
      // con l'app lasciata aperta bisogna chiederlo noi, altrimenti l'avviso non arriva senza riaprirla.
      const cercaAggiornamento = () => { if (navigator.onLine) reg.update().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (!document.hidden) cercaAggiornamento(); });
      addEventListener('online', cercaAggiornamento);
      setInterval(() => { if (!document.hidden) cercaAggiornamento(); }, 30 * 60 * 1000);
    }).catch(() => {});
  }
}

boot();
