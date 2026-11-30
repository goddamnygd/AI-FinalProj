// Visual helpers only. Nothing here reads or writes data.
import { el } from './ui.js';
import { placeIcons } from './icons.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A progress track. `current` is how many steps are complete. */
export function steps(labels, current, stopped = false) {
  return el('ol', { class: stopped ? 'steps-track is-stopped' : 'steps-track', 'aria-label': 'Progress' },
    ...labels.map((label, index) => {
      const state = index < current ? 'is-done' : index === current ? 'is-now' : '';
      const node = el('li', { class: state }, label);
      if (index === current) node.setAttribute('aria-current', 'step');
      return node;
    }));
}

export function countUp(node, value) {
  const end = Number(value);
  if (calm() || !Number.isFinite(end) || end === 0) { node.textContent = String(value); return; }
  const start = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - start) / 700);
    node.textContent = String(Math.round(end * (1 - (1 - progress) ** 3)));
    if (progress < 1) requestAnimationFrame(tick);
  };
  node.textContent = '0';
  requestAnimationFrame(tick);
}

/** Show thumbnails of the photos chosen in a file input. */
function previews(input) {
  const strip = el('div', { class: 'previews', 'aria-live': 'polite' });
  input.closest('label').after(strip);
  let urls = [];
  const draw = () => {
    urls.forEach(URL.revokeObjectURL);
    urls = [...input.files].filter((f) => f.type.startsWith('image/')).map((f) => URL.createObjectURL(f));
    strip.replaceChildren(...urls.map((src, i) => el('img', { src, alt: `Selected photo ${i + 1}` })));
  };
  input.addEventListener('change', draw);
  input.form?.addEventListener('reset', () => setTimeout(draw));
}

placeIcons();
document.querySelectorAll('input[type="file"]').forEach((input) => {
  input.closest('label')?.classList.add('dropzone');
  previews(input);
});
