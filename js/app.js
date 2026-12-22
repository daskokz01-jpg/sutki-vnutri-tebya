import { CHAPTERS } from './content.js';
import { createViewer } from './viewer.js';
import { MICRO } from './micro.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

let viewer = null, current = null, mode = 'organ', labelsOn = true, studyOn = false, spinning = !matchMedia('(prefers-reduced-motion: reduce)').matches;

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
      el('img', { src: `posters/${c.id}.jpg`, alt: '' }),
      el('span', {}, el('b', { textContent: c.hour }), c.system));
    a.style.setProperty('--x', Math.sin(h * Math.PI / 12).toFixed(4));
    a.style.setProperty('--y', (-Math.cos(h * Math.PI / 12)).toFixed(4));
    a.style.setProperty('--c', c.dark ? '#5a6fb8' : c.sky);
    a.querySelector('img').onerror = e => e.target.remove();
    dial.append(a);
  }
  dial.append(el('div', { className: 'core' }, el('video', { src: 'video/heart.mp4', poster: 'posters/heart.jpg', autoplay: true, muted: true, loop: true, playsInline: true })));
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
  if (!current || mode !== 'organ') return;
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
  if (mode !== 'organ') { tip.hidden = true; return; }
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
  document.body.style.setProperty('--accent', c.dark ? '#9db8ff' : c.sky);
  document.title = `${c.hour} ${c.title} — Сутки внутри тебя`;
  for (const k of ['hour', 'title', 'system', 'lead', 'try']) $(k).textContent = c[k];
  $('note').textContent = c.note || '';
  $('facts').replaceChildren(...c.facts.map(f => el('li', { textContent: f })));
  $('card').replaceChildren(); $('parts').replaceChildren(); $('tip').hidden = true;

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

  const tabs = [['organ', '3D-модель'], ...(MICRO[c.id] ? [['micro', MICRO[c.id].tab]] : []), ['film', 'Видео'], ...(MICRO[c.id] ? [['film_micro', 'Видео: микромир']] : [])];
  $('tabs').replaceChildren(...tabs.map(([key, name]) => el('button', { type: 'button', role: 'tab', textContent: name, onclick: () => show(c, key) })));
  [...$('tabs').children].forEach((b, i) => b.dataset.mode = tabs[i][0]);
  await show(c, 'organ');
}

// вкладка сцены: модель, «под микроскопом» или видео
async function show(c, next) {
  mode = next;
  for (const b of $('tabs').children) b.setAttribute('aria-selected', b.dataset.mode === mode);
  const film = $('film'), is3d = !mode.startsWith('film');
  $('view').hidden = $('over').hidden = !is3d; film.hidden = is3d;
  $('explodeBox').hidden = $('study').hidden = mode !== 'organ';
  $('labels').hidden = $('spin').hidden = !is3d;
  $('micro').hidden = mode !== 'micro';
  $('micro').textContent = mode === 'micro' ? MICRO[c.id].text : '';
  $('details').replaceChildren(); $('card').replaceChildren(); $('parts').replaceChildren(); $('tip').hidden = true;
  $('explode').value = 0;
  $('ar').href = `ar.html?c=${c.id}${mode === 'micro' ? '&m=1' : ''}`;
  if (!is3d) {
    const name = c.id + (mode === 'film_micro' ? '_micro' : '');
    film.poster = `posters/${name}.jpg`; film.src = `video/${name}.mp4`; film.play().catch(() => {});
    $('loading').hidden = true;
    return;
  }
  film.pause();
  $('loading').hidden = false; $('loading').textContent = 'Собираю модель…';
  try {
    viewer ??= createViewer($('view'), { overlay: $('over'), onPick: pick, onHover: hover });
    viewer.names(k => current?.parts[k]?.[0]);
    viewer.showLabels(labelsOn); viewer.study(studyOn);
    if (!await viewer.load(c.id, mode)) return;
  } catch (err) {
    console.error(err);
    $('loading').textContent = 'Модель не загрузилась. Проверьте интернет и откройте сайт через serve.py, затем обновите страницу.';
    return;
  }
  $('loading').hidden = true;
  viewer.rotate(spinning && mode === 'organ');
  if (mode === 'micro') {
    $('details').replaceChildren(el('button', { type: 'button', textContent: 'Вся сцена', onclick: () => viewer.fly(null) }),
      ...viewer.details().map(d => el('button', { type: 'button', textContent: d.name, onclick: () => viewer.fly(d) })));
    return;
  }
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
    document.body.removeAttribute('style'); $('film').pause();
    document.title = 'Сутки внутри тебя — атлас анатомии в 3D и дополненной реальности';
  }
  scrollTo(0, 0);
}

$('labels').addEventListener('click', e => { labelsOn = !labelsOn; viewer?.showLabels(labelsOn); e.target.setAttribute('aria-pressed', labelsOn); });
$('study').addEventListener('click', e => {
  studyOn = !studyOn; viewer?.study(studyOn); e.target.setAttribute('aria-pressed', studyOn);
  for (const b of $('parts').querySelectorAll('button.name')) b.style.setProperty('--dot', viewer.color(b.dataset.key));
});
$('explode').addEventListener('input', e => viewer?.explode(+e.target.value));
$('spin').addEventListener('click', e => {
  spinning = !spinning; viewer?.rotate(spinning);
  e.target.textContent = spinning ? 'Остановить' : 'Вращать';
});
if (!spinning) $('spin').textContent = 'Вращать';

buildDial(); buildRuler(); addEventListener('hashchange', route); route();
