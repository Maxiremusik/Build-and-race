import { tr } from './i18n.js';
import { actionKeys, keyLabel, throttleRiseSeconds } from './input.js';
import { STEP } from '../shared/physics.js';

// Metres along the Palm Sprint racing line, including the 10 m before the grid.
// The first S starts with a left turn, then bends right towards checkpoint one.
const lessons = [
  { at: 0, action: 'gas', title: 'Halte die Gastaste gedrückt.', touch: 'Halte GAS gedrückt, um loszufahren.', control: '.br-gas' },
  { at: 30, action: 'left', title: 'Lenke nach links.', touch: 'Zieh den Regler nach links.', control: '.br-stick' },
  { at: 79, action: 'brake', title: 'Bremse kurz vor der Kurve.', touch: 'Tippe kurz auf die Bremse.', control: '.br-brake' },
];

export function mountLesson(wrap, settings, signal) {
  const hint = document.createElement('aside');
  hint.className = 'br-lesson';
  hint.hidden = true;
  hint.setAttribute('role', 'status');
  hint.setAttribute('aria-atomic', 'true');
  hint.innerHTML = `<div><small></small><strong></strong><b></b></div>
    <div class="br-lesson-keys"></div><span aria-hidden="true">✓</span>`;
  wrap.append(hint);
  let index = 0, waiting = false, pulse, timer;

  function configure(next) {
    settings = next;
    if (!waiting) return;
    const keys = hint.querySelector('.br-lesson-keys');
    keys.replaceChildren();
    for (const code of actionKeys(lessons[index].action, settings.bindings)) {
      if (keys.childNodes.length) keys.append(tr('oder'));
      const key = document.createElement('kbd');
      key.textContent = keyLabel(code);
      keys.append(key);
    }
  }

  function advance(metres) {
    const step = lessons[index];
    if (!step || waiting || metres < step.at) return;
    clearTimeout(timer);
    waiting = true;
    wrap.dataset.lesson = step.action;
    wrap.querySelector(step.control).classList.add('br-required');
    hint.querySelector('small').textContent = tr('Fahrtraining') + ' · ' + (index + 1) + ' / ' + lessons.length;
    hint.querySelector('strong').textContent = tr(step.title);
    hint.querySelector('b').textContent = tr(step.touch);
    hint.classList.remove('accepted');
    hint.hidden = false;
    configure(settings);
  }

  function allow(action) {
    if (!waiting) return true;
    const step = lessons[index];
    if (action !== step.action) return false;
    pulse = action;
    waiting = false;
    index++;
    delete wrap.dataset.lesson;
    wrap.querySelector(step.control).classList.remove('br-required');
    hint.classList.add('accepted');
    timer = setTimeout(() => { hint.hidden = true; }, 650);
    return true;
  }

  function apply(controls) {
    // A short tap can end between two animation frames. Apply it for one
    // physics tick so that the command that released the pause always counts.
    if (pulse === 'gas') controls.gas ||= STEP / throttleRiseSeconds;
    if (pulse === 'left' && controls.steer >= 0) controls.steer = -1;
    if (pulse === 'brake') {
      controls.gas = 0;
      controls.brake = 1;
    }
    pulse = null;
  }

  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  advance(0);
  return {
    advance, configure, allow, apply,
    get waiting() { return waiting; },
    get complete() { return index === lessons.length; },
  };
}
