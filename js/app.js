import { CHAPTERS } from './content.js';
import { createViewer } from './viewer.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

let viewer = null, current = null, spinning = !matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- циферблат на обложке: каждая глава стоит на своём часу ----------
function buildDial() {
  const dial = $('dial');
  for (let h = 0; h < 24; h++) {
    const tick = el('i', { className: 'tick' });
    tick.style.setProperty('--a', `${h * 15}deg`);
    dial.append(tick);
  }
  for (const c of CHAPTERS) {
    const h = parseInt(c.hour, 10);
    const a = el('a', { className: 'spot', href: `#${c.id}` },
      el('img', { src: `posters/${c.id}.png`, alt: '' }),
      el('span', {}, el('b', { textContent: c.hour }), c.system));
    a.style.setProperty('--x', Math.sin(h * Math.PI / 12).toFixed(4));
    a.style.setProperty('--y', (-Math.cos(h * Math.PI / 12)).toFixed(4));
    a.style.setProperty('--c', c.deep);
    a.querySelector('img').onerror = e => e.target.remove();
    dial.append(a);
  }
  dial.append(el('div', { className: 'core' }, el('img', { src: 'posters/bones.png', alt: 'Скелет человека' })));
}

function buildRuler() {
  for (const c of CHAPTERS) {
    const a = el('a', { href: `#${c.id}`, title: `${c.hour} ${c.title}: ${c.system}` }, c.hour.slice(0, 2));
    a.dataset.id = c.id;
    $('ruler').append(a);
  }
}

// ---------- глава ----------
function pick(key) {
  if (!current) return;
  const info = key && current.parts[key];
  viewer.select(info ? key : null);
  const card = $('card');
  card.replaceChildren();
  if (info) card.append(el('strong', { textContent: info[0] }), el('p', { textContent: info[1] }),
    el('button', { type: 'button', textContent: 'Показать всё', onclick: () => pick(null) }));
  for (const b of $('parts').querySelectorAll('button.name')) b.setAttribute('aria-pressed', b.dataset.key === key);
}

function hover(key, e) {
  const tip = $('tip');
  if (!key || !current?.parts[key]) { tip.hidden = true; return; }
  const r = $('view').getBoundingClientRect();
  tip.hidden = false;
  tip.textContent = current.parts[key][0];
  tip.style.left = `${e.clientX - r.left}px`;
  tip.style.top = `${e.clientY - r.top}px`;
}

async function open(c) {
  current = c;
  $('cover').hidden = true; $('chapter').hidden = false;
  document.body.style.setProperty('--sky', c.sky);
  document.body.style.setProperty('--deep', c.deep);
  document.body.classList.toggle('night', c.dark);
  document.title = `${c.hour} ${c.title} — Сутки внутри тебя`;
  for (const k of ['hour', 'title', 'system', 'lead', 'try']) $(k).textContent = c[k];
  $('note').textContent = c.note || '';
  $('facts').replaceChildren(...c.facts.map(f => el('li', { textContent: f })));
  $('card').replaceChildren(); $('parts').replaceChildren(); $('tip').hidden = true;
  $('explode').value = 0;
  $('ar').href = `ar.html?c=${c.id}`;

  $('q').textContent = c.quiz.q;
  $('why').textContent = '';
  $('options').replaceChildren(...c.quiz.options.map((o, i) => el('button', {
    type: 'button', textContent: o, onclick: e => {
      const ok = i === c.quiz.right;
      e.target.className = ok ? 'right' : 'wrong';
      $('why').textContent = ok ? `Верно. ${c.quiz.why}` : 'Нет, попробуй ещё раз.';
    }
  })));

  const n = CHAPTERS.indexOf(c);
  for (const [id, d, label] of [['prev', -1, 'Раньше'], ['next', 1, 'Позже']]) {
    const t = CHAPTERS[(n + d + CHAPTERS.length) % CHAPTERS.length];
    $(id).href = `#${t.id}`;
    $(id).replaceChildren(el('small', { textContent: `${label}, ${t.hour}` }), t.title);
  }

  $('loading').hidden = false; $('loading').textContent = 'Собираю модель…';
  try {
    viewer ??= createViewer($('view'), { onPick: pick, onHover: hover });
    if (!await viewer.load(c.id)) return;
  } catch (err) {
    console.error(err);
    $('loading').textContent = 'Модель не загрузилась. Проверьте интернет и откройте сайт через serve.py, затем обновите страницу.';
    return;
  }
  $('loading').hidden = true;
  viewer.rotate(spinning);
  $('parts').replaceChildren(...Object.entries(c.parts).filter(([k]) => viewer.has(k)).map(([key, [name]]) => {
    const b = el('button', { type: 'button', className: 'name', textContent: name, onclick: () => pick(b.getAttribute('aria-pressed') === 'true' ? null : key) });
    b.dataset.key = key; b.setAttribute('aria-pressed', 'false');
    b.style.setProperty('--dot', viewer.color(key));
    const eye = el('button', { type: 'button', className: 'eye', textContent: 'скрыть', onclick: () => {
      const on = viewer.toggle(key); eye.textContent = on ? 'скрыть' : 'вернуть'; b.classList.toggle('off', !on);
      if (!on && b.getAttribute('aria-pressed') === 'true') pick(null);
    } });
    return el('li', {}, b, eye);
  }));
}

function route() {
  const c = CHAPTERS.find(x => x.id === location.hash.slice(1));
  for (const a of $('ruler').children) a.toggleAttribute('aria-current', a.dataset.id === c?.id);
  if (c) open(c);
  else {
    current = null;
    $('cover').hidden = false; $('chapter').hidden = true;
    document.body.removeAttribute('style'); document.body.classList.add('night');
    document.title = 'Сутки внутри тебя — атлас анатомии в 3D и дополненной реальности';
  }
  scrollTo(0, 0);
}

$('explode').addEventListener('input', e => viewer?.explode(+e.target.value));
$('spin').addEventListener('click', e => {
  spinning = !spinning; viewer?.rotate(spinning);
  e.target.textContent = spinning ? 'Остановить' : 'Вращать';
});
if (!spinning) $('spin').textContent = 'Вращать';

buildDial(); buildRuler(); addEventListener('hashchange', route); route();
