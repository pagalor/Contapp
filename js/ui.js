import { fmtEur, fmtSigned } from './expr.js';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// Toast: sale dal basso di 16 px con un rimbalzo e scende in dissolvenza (ANIMAZIONI.md). Ne esiste uno alla volta:
// se ne arriva un altro, quello vecchio svanisce subito e il nuovo sale al suo posto.
let toastTimer;
export function toast(msg, { action, onAction, ms = 3500 } = {}) {
  const el = $('#toast');
  for (const a of el.getAnimations()) a.cancel();
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  el.hidden = false;
  anima(el, [{ translate: '0 16px' }, { translate: '0 0' }], { durata: '--t-spring', curva: '--e-lively' });
  anima(el, [{ opacity: 0 }, { opacity: 1 }], { durata: '--t-fast', curva: 'linear' });
  // «Annulla» in un toast: vibra il ritorno indietro (VIBRAZIONI.md); il toast in sé non vibra mai
  if (action) $('button', el).onclick = () => { if (action === 'Annulla') vibra('annulla'); hide(); onAction && onAction(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, ms);
  function hide() {
    clearTimeout(toastTimer);
    for (const a of el.getAnimations()) a.cancel();
    const a = anima(el, [{ translate: '0 0', opacity: 1 }, { translate: '0 16px', opacity: 0 }], { durata: '--t-move', curva: '--e-in', fill: 'forwards' });
    if (!a) { el.hidden = true; return; }
    a.onfinish = () => { el.hidden = true; a.cancel(); };
  }
}

// Finestra modale basata su <dialog>. Restituisce il dialog; chiamare dlg.close() per chiudere.
// Con { sheet: true } la finestra occupa tutto lo schermo e segue l'area visibile, così la tastiera non copre i pulsanti.
// cls aggiunge altre classi (per esempio i pannelli dell'account e della sincronizzazione, i calendari 'picker').
// Movimento (ANIMAZIONI.md, «Finestre, pannelli e toast»): l'entrata è in style.css; l'uscita la fa una copia della
// finestra (vedi esceFinestra), così il dialog si chiude subito (onClose, focus, finestra successiva) e nulla aspetta
// l'animazione. Sul telefono le finestre si chiudono anche trascinandole in basso dalla striscia in cima.
const mqTelefono = typeof matchMedia === 'function' ? matchMedia('(max-width: 899.98px)') : null;
export function modal(html, { onClose, wide, sheet, cls } = {}) {
  const apertaDa = document.activeElement;
  const dlg = document.createElement('dialog');
  dlg.className = 'modal' + (wide ? ' wide' : '') + (sheet ? ' sheet' : '') + (cls ? ' ' + cls : '');
  dlg.innerHTML = html;
  const pannello = dlg.classList.contains('panel');
  if (!pannello && !sheet) dlg.insertAdjacentHTML('afterbegin', '<div class="maniglia" aria-hidden="true"></div>');
  document.body.appendChild(dlg);
  aperture++; ultimaFinestra = dlg; // per la vibrazione dei pulsanti che aprono una finestra (avviaVibrazioni)
  // Sul telefono le finestre salgono dal basso (CSS): --kb è l'altezza della tastiera, così il foglio resta sopra
  const vv = window.visualViewport;
  const fit = sheet
    ? () => { dlg.style.height = vv.height + 'px'; dlg.style.top = vv.offsetTop + 'px'; }
    : () => { dlg.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px'); };
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); }
  // Prima di chiudersi la finestra si fotografa (posizione e copia del contenuto): dopo la chiusura non è più visibile.
  // Le vie di chiusura sono dlg.close(), un form method="dialog" (submit) ed Esc (cancel).
  let foto = null, uscita = false;
  const fotografa = () => { if (dlg.open && animazioniAttive()) foto = { r: dlg.getBoundingClientRect(), top: dlg.scrollTop, copia: dlg.cloneNode(true) }; };
  const esci = () => { if (uscita) return; uscita = true; if (foto) esceFinestra(dlg, foto); foto = null; };
  const chiudi = dlg.close.bind(dlg);
  dlg.close = (v) => { const aperta = dlg.open; fotografa(); chiudi(v); if (aperta) esci(); };
  dlg.addEventListener('submit', fotografa, true);
  dlg.addEventListener('cancel', fotografa);
  dlg.addEventListener('close', () => {
    esci();
    if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
    dlg.remove(); onClose && onClose();
  });
  // Nelle finestre a tutto schermo un tocco accidentale fuori dai campi non deve chiudere nulla
  if (!sheet) dlg.addEventListener('click', (e) => { if (e.target === dlg && !dlg._trascinata) dlg.close(); dlg._trascinata = false; });
  if (!pannello && !sheet) trascinaPerChiudere(dlg);
  dlg.showModal();
  // I calendari su schermo largo si espandono dal pulsante che li ha aperti (transform-origin, in style.css)
  if (dlg.classList.contains('picker') && apertaDa?.getBoundingClientRect && apertaDa !== document.body) {
    const b = apertaDa.getBoundingClientRect(), r = dlg.getBoundingClientRect();
    dlg.style.setProperty('--orig', `${Math.round(b.left + b.width / 2 - r.left)}px ${Math.round(b.top + b.height / 2 - r.top)}px`);
  }
  return dlg;
}

// Uscita di una finestra già chiusa: una copia inerte nello stesso punto (nello strato superiore, sopra le finestre
// ancora aperte, grazie al popover) con il suo velo scuro. Su telefono scende (--t-move, --e-in); su desktop
// svanisce scalando a 0,97 (--t-fast); i pannelli si richiudono verso il pulsante; i calendari svaniscono.
function esceFinestra(dlg, { r, top, copia }) {
  const telefono = mqTelefono?.matches;
  const pannello = dlg.classList.contains('panel');
  const velo = document.createElement('div');
  velo.className = 'dlg-velo';
  if (pannello) velo.style.top = dlg.style.getPropertyValue('--bar-bottom') || '0px';
  const f = document.createElement('div');
  f.className = dlg.className + ' dlg-fantasma';
  f.style.cssText = dlg.style.cssText;
  Object.assign(f.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', transform: '' });
  // la copia non deve avere id né gruppi di radio in comune con la pagina
  for (const el of copia.querySelectorAll('[id]')) el.removeAttribute('id');
  for (const el of copia.querySelectorAll('input[type="radio"][name]')) el.removeAttribute('name');
  f.append(...copia.childNodes);
  f.inert = true; velo.inert = true;
  f.setAttribute('aria-hidden', 'true');
  for (const el of [velo, f]) {
    document.body.appendChild(el);
    if (el.showPopover) { el.popover = 'manual'; try { el.showPopover(); } catch { /* resta sopra con lo z-index */ } }
  }
  f.scrollTop = top;
  let kf, opz;
  if (pannello) {
    kf = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.7)' }]; opz = { durata: '--t-move', curva: '--e-in' };
  } else if (telefono) {
    const da = dlg._trascinato || 0;
    kf = [{ transform: `translateY(${da}px)` }, { transform: `translateY(${Math.max(r.height, window.innerHeight - r.top)}px)` }];
    opz = { durata: '--t-move', curva: '--e-in' };
  } else if (dlg.classList.contains('picker')) {
    kf = [{ opacity: 1 }, { opacity: 0 }]; opz = { durata: '--t-fast', curva: 'linear' };
  } else {
    kf = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }]; opz = { durata: '--t-fast', curva: '--e-in' };
  }
  const a = anima(f, kf, { ...opz, fill: 'forwards' });
  anima(velo, [{ opacity: 1 }, { opacity: 0 }], { durata: opz.durata, curva: 'linear', fill: 'forwards' });
  const via = () => { f.remove(); velo.remove(); };
  if (a) a.finished.then(via, via); else via();
}

// Su telefono una finestra si trascina in basso dalla striscia in cima (.maniglia o intestazione), solo se il suo
// contenuto è in cima: segue il dito e, oltre un terzo della sua altezza, si chiude; altrimenti torna su a molla.
// Superando quel punto (e tornando indietro) vibra 'soglia'.
function trascinaPerChiudere(dlg) {
  let y0 = null, dy = 0, id = null, oltre = false;
  dlg.addEventListener('pointerdown', (e) => {
    if (!mqTelefono?.matches || e.button > 0 || dlg.scrollTop > 0) return;
    if (!e.target.closest('.maniglia') && !(e.target.closest('.dlg-head') && !e.target.closest('button, a, input, select, textarea, label'))) return;
    y0 = e.clientY; dy = 0; id = e.pointerId; oltre = false;
    for (const a of dlg.getAnimations()) a.finish(); // l'entrata, se non è ancora finita
    try { dlg.setPointerCapture(id); } catch { /* niente cattura: il gesto segue comunque */ }
  });
  dlg.addEventListener('pointermove', (e) => {
    if (y0 === null || e.pointerId !== id) return;
    dy = Math.max(0, e.clientY - y0);
    dlg.style.transform = dy ? `translateY(${dy}px)` : '';
    const ora = dy > dlg.offsetHeight / 3;
    if (ora !== oltre) { oltre = ora; vibra('soglia'); }
  });
  const fine = (e) => {
    if (y0 === null || e.pointerId !== id) return;
    y0 = null;
    if (dy > 4) dlg._trascinata = true; // il click che segue il rilascio non chiude la finestra
    if (dy > dlg.offsetHeight / 3) { dlg._trascinato = dy; dlg.close(); return; }
    dlg.style.transform = '';
    if (dy) anima(dlg, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { durata: '--t-spring', curva: '--e-spring' });
  };
  dlg.addEventListener('pointerup', fine);
  dlg.addEventListener('pointercancel', fine);
}

export function confirmBox(msg, { ok = 'Conferma', danger = false } = {}) {
  return new Promise((resolve) => {
    let result = false;
    const dlg = modal(`
      <form method="dialog" class="confirm">
        <p>${esc(msg)}</p>
        <div class="actions">
          <button value="no" class="btn ghost">Annulla</button>
          <button value="ok" class="btn primary${danger ? ' danger' : ''}">${esc(ok)}</button>
        </div>
      </form>`, { onClose: () => resolve(result), cls: 'chiede-conferma' });
    dlg.querySelector('form').addEventListener('submit', (e) => { result = e.submitter?.value === 'ok'; });
  });
}

export function promptBox(label, value = '', { ok = 'Salva' } = {}) {
  return new Promise((resolve) => {
    let result = null;
    const dlg = modal(`
      <form method="dialog" class="confirm">
        <label class="field"><span>${esc(label)}</span><input name="v" value="${esc(value)}" autocomplete="off"></label>
        <div class="actions">
          <button value="no" class="btn ghost" formnovalidate>Annulla</button>
          <button value="ok" class="btn primary">${esc(ok)}</button>
        </div>
      </form>`, { onClose: () => resolve(result) });
    const inp = dlg.querySelector('input');
    inp.focus(); inp.select();
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value === 'ok' || !e.submitter) result = inp.value.trim();
    });
  });
}

// Finestra di scelta con lo stile dell'app (al posto degli elenchi del sistema): titolo con la × per chiudere,
// voci a blocchi (con i titoli dei gruppi, se ci sono), la voce scelta evidenziata con la spunta.
// voci: [{ value, label, disabled, gruppo }]. Restituisce il valore scelto, oppure null se si chiude senza scegliere.
const SPUNTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9.5"/></svg>';
export function sceltaBox({ titolo, voci, valore }) {
  return new Promise((resolve) => {
    let scelto = null, gruppo;
    const righe = voci.map((v, i) => {
      const testa = v.gruppo !== gruppo && v.gruppo ? `<li class="scelta-gruppo" role="presentation">${esc(v.gruppo)}</li>` : '';
      gruppo = v.gruppo;
      const on = String(v.value) === String(valore);
      return `${testa}<li role="presentation"><button type="button" class="scelta-voce${on ? ' on' : ''}" role="option" aria-selected="${on}" data-i="${i}"${v.disabled ? ' disabled' : ''}>
        <span>${esc(v.label)}</span>${on ? SPUNTA : ''}</button></li>`;
    }).join('');
    const dlg = modal(`<div class="dlg scelta">
      <header class="dlg-head"><h2>${esc(titolo)}</h2><button type="button" class="icon-btn" data-x aria-label="Chiudi">×</button></header>
      <ul class="scelta-list" role="listbox" aria-label="${esc(titolo)}">${righe}</ul></div>`, { onClose: () => resolve(scelto) });
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-x]')) { dlg.close(); return; }
      const b = e.target.closest('.scelta-voce');
      if (b && !b.disabled) { scelto = { value: voci[+b.dataset.i].value }; dlg.close(); }
    });
    const on = dlg.querySelector('.scelta-voce.on') || dlg.querySelector('.scelta-voce:not([disabled])');
    on?.focus({ preventScroll: true });
    on?.scrollIntoView({ block: 'center' });
  }).then((r) => (r ? r.value : null));
}

// Tutti i <select> dell'app si aprono con sceltaBox invece dell'elenco del sistema. Il select resta nella pagina
// (si legge e si scrive come sempre, con .value) ma non riceve i tocchi (CSS: pointer-events: none): il tocco arriva
// all'elemento sotto, e qui si cerca il select che si trova in quel punto. Da tastiera: Invio, Spazio, Alt+↓ o F4.
// Da agganciare una volta all'avvio.
function titoloSelect(sel) {
  return sel.getAttribute('aria-label') || sel.closest('label')?.querySelector('span')?.textContent.trim() || 'Scegli';
}
export async function apriSelect(sel) {
  if (sel.disabled || sel.multiple) return;
  const voci = [...sel.options].filter((o) => !o.hidden).map((o) => ({
    value: o.value, label: o.textContent.trim() || '—', disabled: o.disabled,
    gruppo: o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : '',
  }));
  const v = await sceltaBox({ titolo: titoloSelect(sel), voci, valore: sel.value });
  sel.focus({ preventScroll: true });
  if (v === null || v === sel.value) return;
  sel.value = v;
  sel.dispatchEvent(new Event('input', { bubbles: true }));
  sel.dispatchEvent(new Event('change', { bubbles: true }));
}
export function avviaSelect() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || !(e.target instanceof Element)) return;
    const { clientX: x, clientY: y } = e;
    const dentro = (s) => { const r = s.getBoundingClientRect(); return r.width && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
    const sel = [e.target, ...e.target.querySelectorAll('select')].find((s) => s instanceof HTMLSelectElement && dentro(s));
    if (!sel) return;
    e.preventDefault();
    e.stopPropagation();
    apriSelect(sel);
  }, true);
  document.addEventListener('keydown', (e) => {
    const s = e.target;
    if (!(s instanceof HTMLSelectElement)) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'F4' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); apriSelect(s); }
  });
}

// Campo numerico con i pulsanti − e + dell'app al posto delle frecce del sistema (nascoste in CSS).
// input: l'HTML di un <input type="number"> con min, max e step. I pulsanti li gestisce avviaStepper.
const SEGNO = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const stepper = (input) => `<span class="stepper"><button type="button" class="st-btn" data-step="-1" aria-label="Diminuisci">${SEGNO('M6 12h12')}</button>${input}<button type="button" class="st-btn" data-step="1" aria-label="Aumenta">${SEGNO('M6 12h12M12 6v12')}</button></span>`;
// Un solo ascolto sul documento, da agganciare una volta all'avvio: − e + cambiano il valore entro min e max
// e lanciano input e change, come se l'avesse scritto l'utente
export function avviaStepper() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.st-btn[data-step]');
    if (!b) return;
    e.preventDefault();
    const inp = b.parentElement.querySelector('input');
    if (!inp || inp.disabled) return;
    const step = Number(inp.step) || 1;
    const min = inp.min === '' ? -Infinity : Number(inp.min), max = inp.max === '' ? Infinity : Number(inp.max);
    const cur = inp.value === '' ? (Number(b.dataset.step) > 0 ? min - step : min) : Number(inp.value);
    const v = Math.min(max, Math.max(min === -Infinity ? 0 : min, (Number.isFinite(cur) ? cur : 0) + Number(b.dataset.step) * step));
    if (String(v) === inp.value) return;
    inp.value = String(v);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

export function download(filename, content, mime) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Tooltip per i grafici (hover su desktop, tocco su telefono)
export function setupTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  document.body.appendChild(tip);
  let current = null;
  const show = (el, x, y) => {
    if (current !== el) { current?.classList.remove('tip-su'); el.classList.add('tip-su'); }
    current = el;
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = x - r.width / 2, top = y - r.height - 12;
    left = Math.max(8, Math.min(left, innerWidth - r.width - 8));
    if (top < 8) top = y + 16;
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  };
  const hide = () => { tip.hidden = true; current?.classList.remove('tip-su'); current = null; };
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-tip]');
    if (el && e.pointerType === 'mouse') show(el, e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', (e) => {
    if (current && e.pointerType === 'mouse') show(current, e.clientX, e.clientY);
  });
  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'mouse' && e.target.closest?.('[data-tip]')) hide();
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('[data-tip]');
    // al tocco: una fetta della torta vibra 'tocco', una barra (punto scelto su un grafico) 'scatto'
    if (el && el !== current) vibra(el.matches('.slice') ? 'tocco' : 'scatto');
    if (el) show(el, e.clientX, e.clientY); else if (current) hide();
  });
  addEventListener('scroll', hide, { passive: true });
}

// ---------------------------------------------------------------- movimento (ANIMAZIONI.md)
// Funzioni condivise per le animazioni. Durate e curve si leggono sempre dalle variabili di palette.css.
// Nessuna animazione parte se l'utente ha chiesto il movimento ridotto o durante un ridisegno automatico
// (sincronizzazione, generazione di ricorrenti e rate): vedi senzaAnimazioni.

const radice = () => getComputedStyle(document.documentElement);
const durate = new Map();
// Durata di una variabile (per esempio '--t-move') in millisecondi
export function durata(nome) {
  if (!durate.has(nome)) {
    const v = radice().getPropertyValue(nome).trim();
    const n = parseFloat(v);
    durate.set(nome, Number.isFinite(n) ? (/\d\s*s$/.test(v) && !/ms$/.test(v) ? n * 1000 : n) : 0);
  }
  return durate.get(nome);
}
// Curva di una variabile (per esempio '--e-spring'), come stringa per element.animate; se il browser non conosce
// linear() nelle animazioni da JavaScript si ripiega su --e-out
const curve = new Map();
export function curva(nome) {
  if (!nome.startsWith('--')) return nome; // 'linear': colori e opacità (ANIMAZIONI.md, principio 2)
  if (!curve.has(nome)) {
    let v = radice().getPropertyValue(nome).trim();
    try { document.documentElement.animate([], { easing: v }).cancel(); }
    catch { v = nome === '--e-out' ? undefined : curva('--e-out'); }
    curve.set(nome, v || undefined); // undefined: la curva predefinita del browser
  }
  return curve.get(nome);
}

const mqRidotto = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const ridotto = () => !!mqRidotto?.matches;

// Ridisegni automatici: fn gira senza animazioni (e senza le animazioni d'ingresso già in corso nella pagina).
// Il silenzio dura fino al secondo fotogramma dopo, così copre anche ciò che fn rimanda a requestAnimationFrame.
let quiete = 0, quieteFrame = 0;
export function senzaAnimazioni(fn) {
  quiete++; quieteFrame++;
  for (const el of document.querySelectorAll('.entra')) el.classList.remove('entra');
  try { return fn(); }
  finally {
    quiete--;
    requestAnimationFrame(() => requestAnimationFrame(() => { quieteFrame--; }));
  }
}
// true se in questo momento si può animare
export const animazioniAttive = () => !quiete && !quieteFrame && !ridotto();

// Animazione di un elemento con le variabili dell'app: opz.durata e opz.curva sono nomi di variabili
// ('--t-move', '--e-spring'), opz.ritardo un numero di millisecondi (già calcolato da variabili).
// Restituisce l'Animation, oppure null se non si anima (movimento ridotto, ridisegno automatico).
// opz.pseudo anima uno pseudo-elemento ('::before', '::after').
export function anima(el, keyframes, { durata: d = '--t-move', curva: c = '--e-out', ritardo = 0, fill = 'none', id = '', pseudo } = {}) {
  if (!el?.animate || !animazioniAttive()) return null;
  const opz = conCurva({ duration: durata(d), delay: ritardo, fill }, c);
  if (pseudo) opz.pseudoElement = pseudo;
  let a;
  try { a = el.animate(keyframes, opz); } catch { return null; }
  if (id) a.id = id;
  return a;
}
function conCurva(opz, c) { const e = curva(c); if (e) opz.easing = e; return opz; }
// Ferma le animazioni con un certo id già in corso su un elemento (una nuova azione parte dallo stato attuale)
function ferma(el, id) {
  for (const a of el.getAnimations?.() || []) if (a.id === id) a.cancel();
}

// Ritardo della cascata per l'elemento i: --t-stagger l'uno dall'altro, dal nono tutti insieme
export const ritardoCascata = (i, passo = '--t-stagger') => Math.min(i, 8) * durata(passo);
// Fa entrare una serie di elementi in cascata con gli stessi keyframes
export function cascata(elementi, keyframes, opz = {}) {
  [...elementi].forEach((el, i) => anima(el, keyframes, { fill: 'backwards', ...opz, ritardo: (opz.ritardo || 0) + ritardoCascata(i) }));
}

// Animazioni d'ingresso di una pagina, di un mese, di una vista o di un periodo, fatte in CSS: el riceve la classe
// .entra (le regole in style.css animano solo sotto .entra) e la perde quando le animazioni sono finite, così un
// ridisegno successivo non le fa ripartire. dir: 'avanti', 'indietro', 'su' o 'giu' (data-entra), per il verso.
export function ingresso(el, dir = '') {
  if (!el) return;
  el.classList.remove('entra');
  if (!animazioniAttive()) return;
  if (dir) el.dataset.entra = dir; else delete el.dataset.entra;
  void el.offsetWidth;
  el.classList.add('entra');
  const tok = (el._ingresso = (el._ingresso || 0) + 1);
  requestAnimationFrame(() => {
    const finite = el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    Promise.allSettled(finite.map((a) => a.finished)).then(() => { if (el._ingresso === tok) fineIngresso(el); });
  });
}
// Toglie le animazioni d'ingresso (per esempio prima di un ridisegno dovuto a un'azione nella pagina)
export function fineIngresso(el) { el?.classList.remove('entra'); }

// FLIP per le liste: fotografa la posizione degli elementi con chiave dentro contenitore, esegue cambia() (che può
// ridisegnare tutto con innerHTML) e anima ogni elemento ritrovato dalla vecchia posizione alla nuova.
// opz.sel: selettore degli elementi da seguire (predefinito [data-id]); opz.chiave(el): la loro chiave;
// opz.entra(el): chiamata per gli elementi nuovi; opz.esce: gli elementi spariti svaniscono e si stringono al loro
// posto (una copia, dentro il nuovo contenitore con le stesse classi) mentre gli altri scorrono.
// Gli elementi annidati (un gruppo e le sue righe) si muovono una volta sola: il figlio non ripete lo spostamento
// del genitore. Restituisce quello che restituisce cambia().
export function flip(contenitore, cambia, { sel = '[data-id]', chiave = (el) => el.dataset.id, entra, esce = false,
  durata: d = '--t-move', curva: c = '--e-out' } = {}) {
  if (!contenitore || !animazioniAttive()) return cambia();
  const prima = new Map();
  for (const el of contenitore.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width || r.height) prima.set(chiave(el), { el, r, genitore: el.parentElement });
  }
  const esito = cambia();
  const dopo = new Map();
  for (const el of contenitore.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width || r.height) dopo.set(chiave(el), { el, r });
  }
  // spostamento di ogni elemento ritrovato, meno quello già fatto dal suo antenato con chiave
  const delta = new Map();
  for (const [k, n] of dopo) {
    const o = prima.get(k);
    if (o) delta.set(n.el, { x: o.r.left - n.r.left, y: o.r.top - n.r.top });
  }
  for (const [el, dl] of delta) {
    let a = el.parentElement;
    while (a && a !== contenitore && !delta.has(a)) a = a.parentElement;
    const da = a && a !== contenitore ? delta.get(a) : null;
    const x = dl.x - (da ? da.x : 0), y = dl.y - (da ? da.y : 0);
    ferma(el, 'flip');
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) continue;
    anima(el, [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { durata: d, curva: c, id: 'flip' });
  }
  if (entra) for (const [k, n] of dopo) if (!prima.has(k)) entra(n.el);
  if (esce) for (const [k, o] of prima) if (!dopo.has(k)) fantasma(contenitore, o, d);
  return esito;
}
// Copia di un elemento sparito che svanisce e si stringe dove si trovava. Va nel nuovo contenitore con le stesse
// classi del vecchio (così mantiene il suo aspetto); se non c'è più, l'elemento sparisce senza animazione.
function fantasma(contenitore, { el, r, genitore }, d) {
  if (!genitore?.className) return;
  const cls = '.' + [...genitore.classList].map((c) => CSS.escape(c)).join('.');
  // si cerca il contenitore con le stesse classi dentro l'antenato con id più vicino che esiste ancora
  let anc = genitore, nuovo = null;
  while (anc && anc !== contenitore && !nuovo) {
    const a = anc.id ? contenitore.querySelector('#' + CSS.escape(anc.id))
      : anc.dataset?.id ? contenitore.querySelector(`[data-id="${CSS.escape(anc.dataset.id)}"]`) : null;
    if (a) nuovo = a.matches(cls) ? a : a.querySelector(cls);
    anc = anc.parentElement;
  }
  nuovo ||= contenitore.querySelectorAll(cls).length === 1 ? contenitore.querySelector(cls) : null;
  if (!nuovo) return;
  const gr = nuovo.getBoundingClientRect();
  const g = el.cloneNode(true);
  g.removeAttribute('id');
  g.setAttribute('aria-hidden', 'true');
  g.inert = true;
  Object.assign(g.style, { position: 'absolute', left: (r.left - gr.left) + 'px', top: (r.top - gr.top + nuovo.scrollTop) + 'px',
    width: r.width + 'px', height: r.height + 'px', margin: '0', pointerEvents: 'none', zIndex: '0', boxSizing: 'border-box' });
  if (getComputedStyle(nuovo).position === 'static') { nuovo.style.position = 'relative'; g._pos = true; }
  nuovo.appendChild(g);
  const a = anima(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], { durata: d, curva: '--e-out', fill: 'forwards' });
  const via = () => { g.remove(); if (g._pos && !nuovo.querySelector(':scope > [aria-hidden="true"][inert]')) nuovo.style.position = ''; };
  if (a) a.finished.then(via, via); else via();
}

// Conteggio di un importo principale: il testo di el va da `da` ad `a` con --e-out. formato(v) scrive il numero.
// Il segno resta quello di partenza fino alla fine (si conta il valore assoluto); alla fine si scrive formato(a) e si
// chiama fine(), dove chi chiama cambia il colore. Se un conteggio è già in corso riparte dal numero mostrato.
// opz.durata: '--t-count' (primo ingresso, da zero) oppure '--t-count-update' (modifica dell'utente).
const conteggi = new WeakMap();
export function conta(el, da, a, formato, { durata: d = '--t-count', fine } = {}) {
  if (!el) return;
  const prec = conteggi.get(el);
  if (prec) { prec.anim.cancel(); da = prec.valore; conteggi.delete(el); }
  const chiudi = () => { conteggi.delete(el); el.textContent = formato(a); fine?.(); };
  if (!animazioniAttive() || !Number.isFinite(da) || !Number.isFinite(a) || Math.abs(a - da) < 0.005) { chiudi(); return; }
  // un'animazione senza keyframes fa da orologio: il suo avanzamento è già passato per la curva
  const anim = document.documentElement.animate([], conCurva({ duration: durata(d) }, '--e-out'));
  const segno = Math.sign(da) || Math.sign(a) || 1; // da zero si conta già con il segno d'arrivo
  const m0 = Math.abs(da), m1 = Math.abs(a);
  const stato = { anim, valore: da };
  conteggi.set(el, stato);
  el.textContent = formato(da);
  const passo = () => {
    if (conteggi.get(el) !== stato) return;
    const p = anim.effect.getComputedTiming().progress;
    if (p == null || anim.playState === 'finished') { chiudi(); return; }
    stato.valore = segno * (m0 + (m1 - m0) * p);
    el.textContent = formato(stato.valore);
    requestAnimationFrame(passo);
  };
  anim.finished.then(() => { if (conteggi.get(el) === stato) chiudi(); }, () => {});
  requestAnimationFrame(passo);
}

// Importo principale di un riquadro (saldo del mese, patrimonio, totali del Riepilogo…): al primo ingresso nella
// pagina (el dentro un .entra, vedi ingresso) conta da zero in --t-count; quando cambia per una modifica dell'utente
// conta dal valore di prima in --t-count-update. chiave distingue i riquadri; nuovaPagina() (da main.js, a ogni
// cambio di pagina) li dimentica. opz.colore(v): classe del colore di el per il valore v; opz.segno(v): altre modifiche
// legate al segno (per esempio la tinta di una capsula). Colore e segno cambiano solo alla fine del conteggio.
const importi = new Map();
export function nuovaPagina() { importi.clear(); }
export function importoPrincipale(el, chiave, valore, formato, { colore, segno } = {}) {
  if (!el) return;
  const prima = importi.get(chiave);
  importi.set(chiave, valore);
  const tutte = [colore?.(prima ?? valore), colore?.(valore)].filter(Boolean);
  const applica = (v) => { el.classList.remove(...tutte); const c = colore?.(v); if (c) el.classList.add(c); segno?.(v); };
  if (prima === undefined) {
    applica(valore);
    if (el.closest('.entra')) conta(el, 0, valore, formato, { durata: '--t-count' });
    else el.textContent = formato(valore);
    return;
  }
  applica(prima);
  conta(el, prima, valore, formato, { durata: '--t-count-update', fine: () => applica(valore) });
}

// Elemento modificato in una finestra, nelle pagine con elenchi semplici (rate, ricorrenti, budget, debiti,
// operazioni degli investimenti): dopo il ridisegno il suo fondo lampeggia una volta (ANIMAZIONI.md, "Righe e liste")
export function lampeggia(box, sel) { lampo(box?.querySelector(sel), 'lampo'); }

// Importi principali di una pagina appena disegnata: ogni elemento con data-conta="chiave" e data-val (il numero)
// conta come importoPrincipale. Con data-fmt="segno" il numero ha il segno e i colori del saldo (hb-pos, hb-neg), e la
// terza capsula del riquadro (.mh-caps) cambia tinta insieme a lui; altrimenti è un importo in euro.
export function contaImporti(box) {
  for (const el of box?.querySelectorAll('[data-conta]') || []) {
    const v = Number(el.dataset.val);
    if (!Number.isFinite(v)) continue;
    if (el.dataset.fmt !== 'segno') { importoPrincipale(el, el.dataset.conta, v, fmtEur); continue; }
    importoPrincipale(el, el.dataset.conta, v, fmtSigned, {
      colore: (x) => (x > 0.004 ? 'hb-pos' : x < -0.004 ? 'hb-neg' : ''),
      segno: (x) => {
        const cap = el.closest('.hero-box')?.querySelector('.mh-caps i:nth-child(3)');
        if (cap) { cap.classList.toggle('neg', x < 0); cap.classList.toggle('pos', !(x < 0)); }
      },
    });
  }
}

// Lampeggio una tantum fatto in CSS (classe con un'animazione, per esempio .lampo o .evidenzia sulle righe):
// la classe si toglie a fine animazione, così può ripartire.
export function lampo(el, cls) {
  if (!el || !animazioniAttive()) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  const via = (e) => { if (e.target !== el) return; el.classList.remove(cls); el.removeEventListener('animationend', via); el.removeEventListener('animationcancel', via); };
  el.addEventListener('animationend', via);
  el.addEventListener('animationcancel', via);
}

// Apertura in altezza (gruppi, voci extra di una riga, pannelli a scomparsa): box è un contenitore con un solo
// figlio senza padding verticale; chiuso ha [hidden]. Durante l'animazione diventa una griglia (.apri, in style.css)
// la cui riga passa da 0fr a 1fr (o al contrario), senza misurare altezze. Si può invertire a metà.
// Apertura: --t-spring con --e-spring; chiusura: --t-move con --e-out (si possono cambiare con opz).
// Restituisce una Promise che si risolve a fine animazione.
export function apriChiudi(box, aperto, { durata: d, curva: c } = {}) {
  if (!box) return Promise.resolve();
  const tok = (box._apri = (box._apri || 0) + 1);
  const pulisci = () => { box.classList.remove('apri', 'aperto'); box.style.removeProperty('--apri-t'); box.style.removeProperty('--apri-e'); box.inert = false; };
  const animando = box.classList.contains('apri');
  if (!animazioniAttive()) { pulisci(); box.hidden = !aperto; return Promise.resolve(); }
  if (!animando && box.hidden === !aperto) return Promise.resolve();
  box.style.setProperty('--apri-t', `var(${d || (aperto ? '--t-spring' : '--t-move')})`);
  box.style.setProperty('--apri-e', `var(${c || (aperto ? '--e-spring' : '--e-out')})`);
  if (!animando) {
    // punto di partenza: chiuso (0fr) per aprire, aperto (1fr) per chiudere
    box.hidden = false;
    box.classList.add('apri');
    box.classList.toggle('aperto', !aperto);
    void box.offsetHeight;
  }
  box.inert = !aperto; // il focus non finisce su ciò che si sta chiudendo
  box.classList.toggle('aperto', aperto);
  return new Promise((ok) => {
    const fine = (e) => {
      if (e && (e.target !== box || e.propertyName !== 'grid-template-rows')) return;
      box.removeEventListener('transitionend', fine);
      clearTimeout(t);
      if (box._apri !== tok) { ok(); return; }
      pulisci();
      box.hidden = !aperto;
      ok();
    };
    box.addEventListener('transitionend', fine);
    // riserva, se transitionend non arriva (elemento tolto dalla pagina)
    const t = setTimeout(fine, durata(d || (aperto ? '--t-spring' : '--t-move')) + durata('--t-fast'));
  });
}

// Campo che si scuote in orizzontale per un errore di compilazione: 3 oscillazioni di 4 px in --t-shake
export function scuoti(el) {
  if (!el) return;
  ferma(el, 'scuoti');
  const x = (v) => ({ transform: `translateX(${v}px)` });
  anima(el, [{ transform: 'none' }, x(-4), x(4), x(-4), x(4), x(-4), x(4), { transform: 'none' }], { durata: '--t-shake', curva: '--e-out', id: 'scuoti' });
}
// Errore di compilazione in una finestra: vibrazione 'errore', toast con il messaggio, cursore sul campo e campo che si scuote.
// Per i campi data, mese e anno (input nascosto con data-pick) si usa il pulsante che mostra il valore.
// focus: false quando il cursore ha appena lasciato il campo.
export function errore(campo, msg, { focus = true } = {}) {
  vibra('errore');
  if (msg) toast(msg);
  const vis = campo?.dataset?.pick ? campo.nextElementSibling : campo;
  if (!vis) return;
  if (focus) vis.focus();
  scuoti(vis);
}

// Controlli, da agganciare una volta all'avvio (main.js):
// - gruppi collegati (.seg) e filtri a chip con [data-scorre]: quando cambia la voce scelta un indicatore pieno
//   scorre dalla vecchia alla nuova (--t-move, --e-spring), anche se chi gestisce il clic ridisegna il gruppo
//   (lo si ritrova dalla sua aria-label). Se parte un altro cambio a metà, riparte dal punto in cui si trova.
// - interruttori (input.switch): cambiando stato il segno (spunta o ×) si scopre da sinistra a destra (--t-fast).
const GRUPPI_SCELTA = '.seg, [data-scorre]';
const SCELTA = ':scope > [aria-pressed="true"], :scope > .on';
function ritaglio(voce, box) {
  const r = voce.getBoundingClientRect(), b = box.getBoundingClientRect();
  return { x: r.left - b.left - box.clientLeft + box.scrollLeft, y: r.top - b.top - box.clientTop + box.scrollTop, w: r.width, h: r.height,
    raggio: getComputedStyle(voce).borderRadius, colore: getComputedStyle(voce, '::before').backgroundColor };
}
const inset = (c, W, H) => `inset(${c.y}px ${W - c.x - c.w}px ${H - c.y - c.h}px ${c.x}px round ${c.raggio})`;
function scorriScelta(box, da, a) {
  const W = box.scrollWidth, H = box.scrollHeight;
  box.querySelector(':scope > .scelta-ind')?.remove();
  const ind = document.createElement('span');
  ind.className = 'scelta-ind';
  ind.setAttribute('aria-hidden', 'true');
  Object.assign(ind.style, { width: W + 'px', height: H + 'px', background: a.colore });
  box.appendChild(ind);
  box.classList.add('scorre');
  const anim = anima(ind, [{ clipPath: da.clip || inset(da, W, H), backgroundColor: da.colore }, { clipPath: inset(a, W, H), backgroundColor: a.colore }],
    { durata: '--t-move', curva: '--e-spring' });
  // alla fine lo sfondo vero della voce compare sotto l'indicatore, che si toglie quando è comparso
  const via = () => {
    if (ind.parentNode !== box) return;
    box.classList.remove('scorre');
    setTimeout(() => ind.remove(), durata('--t-fast'));
  };
  if (anim) anim.finished.then(via, () => {}); else via();
}
export function avviaControlli() {
  document.addEventListener('click', (e) => {
    const voce = e.target.closest?.('button, a');
    const box = voce?.parentElement;
    if (!box?.matches(GRUPPI_SCELTA) || !animazioniAttive()) return;
    const prima = box.querySelector(SCELTA);
    if (!prima || prima === voce) return;
    // punto di partenza: la voce scelta, oppure l'indicatore dove si trova adesso
    const ind = box.querySelector(':scope > .scelta-ind');
    const da = ritaglio(prima, box);
    if (ind) { const cs = getComputedStyle(ind); da.clip = cs.clipPath; da.colore = cs.backgroundColor; }
    const etichetta = box.getAttribute('aria-label');
    requestAnimationFrame(() => {
      const nuovo = box.isConnected ? box
        : etichetta ? document.querySelector(`:is(${GRUPPI_SCELTA})[aria-label="${CSS.escape(etichetta)}"]`) : null;
      const dopo = nuovo?.querySelector(SCELTA);
      if (!dopo || (nuovo === box && dopo === prima)) return;
      nuovo.classList.remove('scorre'); // per leggere il colore vero della voce nuova (scorriScelta lo rimette)
      const a = ritaglio(dopo, nuovo);
      if (Math.abs(a.x - da.x) < 1 && Math.abs(a.y - da.y) < 1 && !da.clip) return;
      scorriScelta(nuovo, da, a);
    });
  }, true);
  document.addEventListener('change', (e) => {
    const sw = e.target;
    if (!sw.matches?.('input.switch')) return;
    anima(sw, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { durata: '--t-fast', curva: '--e-out', pseudo: '::after' });
  });
}

// ---------------------------------------------------------------- vibrazioni (VIBRAZIONI.md)
// L'unico punto dell'app che chiama navigator.vibrate. Dodici vibrazioni, ognuna con un significato fisso: durate in
// millisecondi; nelle sequenze si alternano vibrazione e pausa (nessuna supera i 250 ms in tutto).
export const VIBRAZIONI = Object.freeze({
  tocco: 8, pressione: 12, scatto: 6, presa: 20, rilascio: 10, soglia: 14,
  conferma: [12, 60, 18], annulla: [8, 40, 8], elimina: 30, avviso: [20, 80, 20],
  errore: [30, 50, 30, 50, 30], traguardo: [10, 50, 10, 50, 30],
});
const ESITI = new Set(['conferma', 'annulla', 'elimina', 'avviso', 'errore', 'traguardo']);
const ESSENZIALI = new Set(['presa', ...ESITI]); // le sole vibrazioni dell'impostazione «Essenziale»
const INTERVALLO = { tocco: 60, scatto: 60 }; // ms minimi tra due vibrazioni uguali (grafici, riordino veloce)
const lunghezza = (seq) => (Array.isArray(seq) ? seq.reduce((a, b) => a + b, 0) : seq);

// Impostazione «Vibrazione» (Account → Aspetto), solo su questo dispositivo: completa (predefinita), essenziale, spenta
const KEY_VIBRAZIONE = 'contabilita.vibrazione';
export const VOCI_VIBRAZIONE = ['completa', 'essenziale', 'spenta'];
export function vibrazione() {
  try { const v = localStorage.getItem(KEY_VIBRAZIONE); return VOCI_VIBRAZIONE.includes(v) ? v : 'completa'; } catch { return 'completa'; }
}
export function impostaVibrazione(v) {
  if (!VOCI_VIBRAZIONE.includes(v)) return;
  try { localStorage.setItem(KEY_VIBRAZIONE, v); } catch { /* resta la scelta di prima */ }
}
// Il dispositivo può vibrare: c'è l'API e il puntatore principale è un dito (non su desktop né su iPhone)
const mqDito = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;
export const puoVibrare = () => typeof navigator !== 'undefined' && 'vibrate' in navigator && !!mqDito?.matches;

// main.js registra qui una funzione che dice se lo stato attuale ha appena fatto scattare un avviso (fondo sotto il
// target, budget vicino al limite o sforato) non ancora segnalato: dopo un salvataggio 'conferma' diventa 'avviso'.
let nuovoAvviso = null;
export function controlloAvvisi(fn) { nuovoAvviso = fn; }

let chiamate = 0; // vibrazioni chieste finora (anche quelle saltate): avviaVibrazioni le usa per «una per gesto»
let esito = { nome: '', fine: 0 }; // esito in corso e quando finisce
const ultimoGesto = {};
// Fa vibrare il telefono con una delle VIBRAZIONI. Non fa nulla se l'API manca, il puntatore non è un dito,
// l'impostazione la esclude o la pagina non è visibile; non lancia mai errori.
// Precedenza: un esito interrompe qualsiasi vibrazione in corso; un gesto non interrompe un esito.
export function vibra(nome) {
  chiamate++;
  try {
    if (!(nome in VIBRAZIONI) || !puoVibrare() || document.visibilityState !== 'visible') return;
    const imp = vibrazione();
    if (imp === 'spenta') return;
    if (nome === 'conferma' && nuovoAvviso?.()) nome = 'avviso';
    if (imp === 'essenziale' && !ESSENZIALI.has(nome)) return;
    const seq = VIBRAZIONI[nome];
    const ora = performance.now();
    if (ESITI.has(nome)) {
      // lo stesso esito già in corso (per esempio l'errore all'uscita dal campo e poi al salvataggio) non riparte
      if (esito.nome === nome && ora < esito.fine) return;
      navigator.vibrate(0);
      esito = { nome, fine: ora + lunghezza(seq) };
    } else {
      if (ora < esito.fine) return;
      if (INTERVALLO[nome] && ora - (ultimoGesto[nome] ?? -Infinity) < INTERVALLO[nome]) return;
      ultimoGesto[nome] = ora;
    }
    navigator.vibrate(seq);
  } catch { /* il dispositivo non vibra: nessun errore */ }
}

// Vibrazioni dei gesti comuni a tutta l'app, con un solo ascolto sul documento (da agganciare una volta, main.js):
// - una nuova voce della navigazione e una nuova scelta in un gruppo collegato o tra i chip: 'tocco';
// - il pulsante «Nuovo» e i pulsanti (.btn, .add-row) che aprono una finestra (non una conferma né un calendario): 'pressione';
// - interruttori e caselle cambiati dall'utente: 'tocco'.
// Se chi gestisce il clic ha già fatto vibrare qualcosa (un esito, una freccia), qui non vibra nulla: una per gesto.
let aperture = 0, ultimaFinestra = null; // finestre aperte da modal()
const SCELTE = '.seg > button, [data-scorre] > button, [data-scorre] > a, .chip';
export function avviaVibrazioni() {
  let clic = null;
  document.addEventListener('click', (e) => {
    clic = null;
    const el = e.target.closest?.('button, a');
    if (!el || el.disabled) return;
    let gesto = '';
    if (el.matches('#fab')) gesto = 'pressione';
    else if (el.matches('.nav a')) gesto = el.classList.contains('on') ? '' : 'tocco';
    else if (el.matches(SCELTE)) gesto = el.matches('[aria-pressed="true"], .on') ? '' : 'tocco';
    else if (el.matches('.btn, .add-row')) gesto = 'finestra';
    if (gesto) clic = { gesto, chiamate, aperture };
  }, true);
  document.addEventListener('click', () => {
    const c = clic;
    clic = null;
    if (!c || c.chiamate !== chiamate) return;
    if (c.gesto !== 'finestra') { vibra(c.gesto); return; }
    const f = ultimaFinestra;
    if (aperture !== c.aperture && f?.open && !f.matches('.picker, .chiede-conferma')) vibra('pressione');
  });
  document.addEventListener('change', (e) => {
    if (e.isTrusted && e.target.matches?.('input[type="checkbox"]')) vibra('tocco');
  });
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
