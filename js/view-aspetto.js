// Pagina Aspetto (#aspetto): tema chiaro, scuro o di sistema, vibrazione (solo sui dispositivi che possono vibrare)
// e installazione come app.
import { $, $$, animazioniAttive, durata, puoVibrare, vibrazione, impostaVibrazione, vibra } from './ui.js';
import { testataAccount } from './pannelli.js';

let root;

export function render(el) {
  root = el;
  el.innerHTML = `
    <section class="impost">
      ${testataAccount('Aspetto')}
      <section class="card">
        <label class="field inline"><span>Tema</span>
          <select id="theme">
            <option value="auto">Come il sistema</option><option value="light">Chiaro</option><option value="dark">Scuro</option>
          </select></label>
        ${puoVibrare() ? vibrazioneHTML() : ''}
        <div id="install-box"></div>
      </section>
    </section>`;
  const theme = $('#theme', root);
  theme.value = localStorage.getItem('contabilita.theme') || 'auto';
  theme.addEventListener('change', () => {
    localStorage.setItem('contabilita.theme', theme.value);
    applyTheme(true);
  });
  // Vibrazione (VIBRAZIONI.md, «Impostazione»): scegliendo una voce parte subito una 'conferma', tranne per «Spenta».
  // Un solo ascolto sulla sezione, che è nuova a ogni visita della pagina.
  $('.impost', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-vibrazione]');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    impostaVibrazione(b.dataset.vibrazione);
    $$('[data-vibrazione]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    vibra('conferma');
  });
  paintInstall();
}

const VOCI_VIBRAZIONE = [['completa', 'Completa'], ['essenziale', 'Essenziale'], ['spenta', 'Spenta']];
function vibrazioneHTML() {
  const att = vibrazione();
  return `<div class="field"><span>Vibrazione</span>
    <div class="seg wide" role="group" aria-label="Vibrazione">${VOCI_VIBRAZIONE.map(([v, t]) =>
      `<button type="button" data-vibrazione="${v}" aria-pressed="${v === att}">${t}</button>`).join('')}</div>
    <p class="muted small-note">Essenziale: solo quando prendi un movimento per spostarlo, salvi, elimini, annulli, ricevi un avviso o c'è un errore.</p></div>`;
}

// Con anima (scelta dalla pagina Aspetto) sfondi, testi e bordi passano al nuovo tema in --t-move: la classe
// temporanea .cambio-tema su :root accende le transizioni solo per quel momento (ANIMAZIONI.md, «Tema»).
export function applyTheme(anima = false) {
  const t = localStorage.getItem('contabilita.theme') || 'auto';
  const rad = document.documentElement;
  if (anima && animazioniAttive()) {
    rad.classList.add('cambio-tema');
    clearTimeout(rad._cambioTema);
    rad._cambioTema = setTimeout(() => rad.classList.remove('cambio-tema'), durata('--t-move') + durata('--t-fast'));
  }
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = t;
  // Il colore della barra del browser segue lo sfondo del tema in uso (--bg di palette.css)
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
}

// --- Installazione come app ---
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; paintInstall(); });
function paintInstall() {
  const box = root?.isConnected && $('#install-box', root);
  if (!box) return;
  if (matchMedia('(display-mode: standalone)').matches) { box.innerHTML = ''; return; }
  box.innerHTML = installEvt
    ? '<button class="btn ghost" data-install>Installa come app</button>'
    : '<p class="muted">Per installarla: su Android, menu di Chrome e poi "Aggiungi a schermata Home"; su Windows, l\'icona di installazione nella barra degli indirizzi di Edge o Chrome.</p>';
  const b = $('[data-install]', box);
  if (b) b.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; paintInstall(); };
}
