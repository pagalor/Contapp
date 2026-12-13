// Gruppi espandibili, come le notifiche raggruppate dei telefoni Pixel (STILE.md, "Gruppi espandibili").
// Chiuso: titolo, totale, contatore e un'anteprima di al massimo 4 voci. Aperto: le righe complete, a blocchi.
// Lo stato di ogni gruppo si ricorda sul dispositivo (localStorage "contabilita.gruppi": { idGruppo: true/false });
// senza una scelta il gruppo è chiuso sul telefono e aperto da 900 px in su.
import { esc, apriChiudi, anima, cascata, animazioniAttive, vibra } from './ui.js';

const KEY = 'contabilita.gruppi';
const ANTEPRIMA = 4;
const CHEV = '<svg class="gr-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5l5.5 5.5 5.5-5.5"/></svg>';

function memoria() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
export function ricorda(id, aperto) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...memoria(), [id]: !!aperto })); } catch {}
}
export function aperto(id) {
  const v = memoria()[id];
  return typeof v === 'boolean' ? v : matchMedia('(min-width: 900px)').matches;
}

// Markup di un gruppo.
// id: identificativo stabile (anche per la memoria); cls/attrs: classi e attributi in più della sezione;
// titolo, tono (in, out, warn, prim: colore della capsula), totale (HTML già formattato) e totCls;
// n: numero di voci; nomi: [singolare, plurale] per l'etichetta del contatore;
// anteprima: [{ desc, det, amt, cls }] (se ne mostrano 4); corpo: HTML delle righe complete;
// piede: HTML sotto le righe (per esempio il pulsante per aggiungere); vuoto: testo quando non ci sono voci;
// contatore: false toglie il numero dal pulsante (resta solo la freccia).
export function gruppoHTML({ id, cls = '', attrs = '', titolo, tono = '', totale = '', totCls = '', n, nomi = ['voce', 'voci'],
  anteprima = [], corpo = '', piede = '', vuoto = '', contatore = true }) {
  const multi = n > 1;
  const open = multi && aperto(id);
  const etichetta = `${n} ${n === 1 ? nomi[0] : nomi[1]}`;
  const testa = `<span class="cap ${tono}"></span><span class="gr-tit">${esc(titolo)}</span>${totale ? `<span class="gr-tot ${totCls}" data-gr-tot>${totale}</span>` : ''}`;
  const head = multi
    ? `<button type="button" class="gr-head" aria-expanded="${open}" aria-controls="gr-${id}-body" data-gr-label="${esc(etichetta)}"
        aria-label="${esc(`${titolo}: ${etichetta}, ${open ? 'mostra meno' : 'mostra tutto'}`)}">
        ${testa}<span class="gr-count${contatore ? '' : ' solo'}">${contatore ? n : ''}${CHEV}</span></button>`
    : `<div class="gr-head">${testa}</div>`;
  // In un gruppo con più voci anteprima e contenuto stanno in due contenitori che si aprono e chiudono in altezza
  // (ui.apriChiudi): .gr-pv con l'anteprima, .gr-ap con le righe complete e il piede.
  const prev = multi ? `<div class="gr-pv"${open ? ' hidden' : ''}><div class="gr-prev" aria-hidden="true">${anteprima.slice(0, ANTEPRIMA).map((v) => `
      <div class="gr-pr"><b>${esc(v.desc)}</b><span class="gr-det">${esc(v.det || '')}</span><span class="gr-amt ${v.cls || ''}">${esc(v.amt || '')}</span></div>`).join('')}
      ${n > ANTEPRIMA ? `<div class="gr-more">e altri ${n - ANTEPRIMA}</div>` : ''}</div></div>` : '';
  const body = n
    ? `<div class="gr-body" id="gr-${id}-body">${corpo}</div>`
    : `<p class="gr-vuoto muted">${esc(vuoto)}</p>`;
  const foot = piede ? `<div class="gr-foot">${piede}</div>` : '';
  const dentro = multi ? `<div class="gr-ap"${open ? '' : ' hidden'}><div class="gr-in">${body}${foot}</div></div>` : body + foot;
  return `<section class="gruppo ${cls}${multi ? ' multi' : ''}${open ? ' aperto' : ''}" id="gr-${id}" data-gruppo="${id}" ${attrs}>${head}${prev}${dentro}</section>`;
}

// Intestazione e classe dello stato aperto o chiuso
function segna(sec, open) {
  sec.classList.toggle('aperto', open);
  const head = sec.querySelector(':scope > .gr-head');
  if (head?.dataset.grLabel) {
    head.setAttribute('aria-expanded', String(open));
    head.setAttribute('aria-label', `${sec.querySelector('.gr-tit')?.textContent}: ${head.dataset.grLabel}, ${open ? 'mostra meno' : 'mostra tutto'}`);
  }
}

// Apre o chiude (ANIMAZIONI.md, "Gruppi espandibili"). Apertura: l'altezza cresce a molla (--t-spring), il fondo
// diventa --surface-2 (CSS), la freccia ruota, l'anteprima svanisce in --t-exit e le righe complete entrano in
// cascata salendo di 6 px. Chiusura: al contrario, più rapida (--t-move, --e-out) e senza cascata.
// Con il movimento ridotto o anima = false cambia subito.
function cambia(sec, open, anima_ = true) {
  if (sec.classList.contains('aperto') === open) return;
  ricorda(sec.dataset.gruppo, open);
  segna(sec, open);
  const ap = sec.querySelector(':scope > .gr-ap');
  const pv = sec.querySelector(':scope > .gr-pv');
  if (!anima_ || !animazioniAttive()) {
    for (const [box, vis] of [[ap, open], [pv, !open]]) if (box) { box._sfuma?.cancel(); apriChiudi(box, vis); }
    return;
  }
  const tempi = open ? { durata: '--t-spring', curva: '--e-spring' } : { durata: '--t-move', curva: '--e-out' };
  apriChiudi(ap, open, tempi);
  if (pv) {
    pv._sfuma?.cancel();
    pv._sfuma = open
      ? anima(pv, [{ opacity: 1 }, { opacity: 0 }], { durata: '--t-exit', curva: 'linear', fill: 'forwards' })
      : anima(pv, [{ opacity: 0 }, { opacity: 1 }], { durata: '--t-fast', curva: 'linear' });
    // l'anteprima si chiude con gli stessi tempi del contenuto, così l'altezza totale cambia in un solo movimento
    apriChiudi(pv, !open, tempi).then(() => { if (open && sec.classList.contains('aperto')) { pv._sfuma?.cancel(); pv._sfuma = null; } });
  }
  if (open && ap) {
    const righe = [...ap.querySelectorAll('.gr-body .rows > *, .gr-body .gr-blocchi > *, .gr-body .bud-list > *, .gr-body .alerts-grid > *, .gr-body .gr-riga')]
      .filter((r) => !r.closest('.gr-ap[hidden]')).slice(0, 16);
    cascata(righe, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { durata: '--t-spring', curva: '--e-spring' });
  }
}

// Apre un gruppo (anche se non è ancora disegnato: vale per il prossimo disegno)
export function apri(id, anima = false) {
  const sec = document.getElementById('gr-' + id);
  if (sec?.classList.contains('multi')) cambia(sec, true, anima);
  else ricorda(id, true);
}

// Un solo ascolto sul documento, da agganciare una volta all'avvio: l'intestazione apre e chiude,
// un tocco sull'anteprima di un gruppo chiuso lo apre (con la vibrazione 'tocco')
export function avvia() {
  document.addEventListener('click', (e) => {
    const head = e.target.closest('.gruppo.multi > button.gr-head');
    const prev = !head && e.target.closest('.gruppo.multi:not(.aperto) > .gr-prev');
    const sec = (head || prev)?.closest('.gruppo');
    if (!sec) return;
    vibra('tocco');
    cambia(sec, !sec.classList.contains('aperto'));
  });
}
