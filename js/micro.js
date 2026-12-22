// Три собственные сцены «под микроскопом» и схематичная нервная сеть. Это учебные схемы, не данные сканирования.
import * as THREE from 'three';
import { tissue, glass } from './cine.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function seeded(seed) { let s = seed; return (a = 0, b = 1) => a + (b - a) * ((s = (s * 16807) % 2147483647) / 2147483647); }
const curve = pts => new THREE.CatmullRomCurve3(pts);
const mesh = (geo, mat, group, pos) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.copy(pos); group.add(m); return m; };
const tube = (pts, r, mat, group, seg = 80) => mesh(new THREE.TubeGeometry(curve(pts), seg, r, 10, false), mat, group);
const mat = (color, kind = 'organ', opts) => {
  const m = tissue(color, kind, { scale: .03, ...opts });
  m.name = `${kind}_${color.slice(1)}_${Math.round((opts?.opacity ?? 1) * 100)}`;  // по имени Blender подбирает ткань
  return m;
};
function instances(geo, material, group, list) {
  const im = new THREE.InstancedMesh(geo, material, list.length), o = new THREE.Object3D();
  list.forEach((it, i) => { o.position.copy(it.p); o.scale.setScalar(it.s ?? 1); o.rotation.set(...(it.r ?? [0, 0, 0])); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  group.add(im); return im;
}

// ---------- 1. кожа в разрезе ----------
export function skinSection() {
  const group = new THREE.Group(), rnd = seeded(11);
  const W = 3.2, D = 2.2;
  const wave = (x, z) => .07 * Math.sin(x * 4.2) * Math.cos(z * 3.6) + .035 * Math.sin(x * 9 + z * 7);
  // пласт с волнистой верхней и нижней границей
  function slab(y0, y1, amp0, amp1, material) {
    const g = new THREE.BoxGeometry(W, 1, D, 90, 6, 60), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), t = p.getY(i) + .5;
      p.setY(i, THREE.MathUtils.lerp(y0 + wave(x, z) * amp0, y1 + wave(x, z) * amp1, t));
    }
    g.computeVertexNormals();
    return mesh(g, material, group);
  }
  const epi = slab(.78, 1.02, 1.6, .8, mat('#c98e6e', 'organ'));
  slab(.72, .8, 1.6, 1.6, mat('#d8778a', 'lung'));
  const dermis = slab(-.35, .71, .5, 1.6, mat('#a9535a', 'muscle', { opacity: .42 }));
  slab(-1.12, -.36, .4, .5, mat('#b9812f', 'organ', { opacity: .28 }));
  slab(-1.2, -1.13, .4, .4, mat('#8d4a3c', 'muscle'));

  // жировые дольки
  const fat = [];
  for (let i = 0; i < 420; i++) fat.push({ p: V(rnd(-W / 2 + .1, W / 2 - .1), rnd(-1.04, -.46), rnd(-D / 2 + .1, D / 2 - .06)), s: rnd(.6, 1.35) });
  instances(new THREE.SphereGeometry(.095, 16, 12), mat('#e0a93e', 'gloss'), group, fat);
  // клетки нижнего края эпидермиса
  const cells = [];
  for (let x = -W / 2 + .03; x < W / 2; x += .065) for (const z of [D / 2, D / 2 - .065]) cells.push({ p: V(x, .755 + wave(x, z) * 1.6, z), s: rnd(.8, 1.15) });
  instances(new THREE.SphereGeometry(.034, 10, 8), mat('#cf6f8e', 'gloss'), group, cells);

  const hairMat = mat('#3a1f14', 'gloss'), folMat = mat('#8a4a2c', 'organ');
  const hair = (x, z, len, lean) => tube([V(x, -.02, z), V(x + .04, .5, z), V(x + lean * .4, 1.05, z), V(x + lean, 1.05 + len, z - lean * .2)], .022, hairMat, group);
  hair(-.35, D / 2 - .08, .75, .3);
  for (let i = 0; i < 11; i++) hair(rnd(-1.5, 1.5), rnd(-1, .6), rnd(.2, .5), rnd(.08, .24));
  // волосяная луковица
  const bulbPos = V(-.35, -.1, D / 2 - .06);
  mesh(new THREE.SphereGeometry(.15, 32, 24), mat('#b8705a', 'organ', { opacity: .38 }), group, bulbPos).scale.set(1, 1.4, 1);
  mesh(new THREE.SphereGeometry(.085, 24, 18), folMat, group, bulbPos.clone().add(V(0, .03, .02))).scale.set(1, 1.5, 1);
  mesh(new THREE.ConeGeometry(.05, .15, 16), mat('#d0342c', 'vessel'), group, bulbPos.clone().add(V(0, -.13, .03)));
  tube([bulbPos.clone().add(V(0, .05, .05)), V(-.31, .4, D / 2 + .01), V(-.27, .82, D / 2)], .03, hairMat, group, 40);
  for (let k = 0; k < 9; k++) mesh(new THREE.TorusGeometry(.082, .009, 8, 28), mat('#e3a08a', 'gloss'), group, V(-.348 + k * .0092, .08 + k * .083, D / 2 - .06 - k * .0022)).rotation.x = Math.PI / 2;
  tube([V(-.35, -.1, D / 2 - .06), V(-.31, .4, D / 2 - .07), V(-.27, .82, D / 2 - .08)], .075, mat('#7d3d2a', 'muscle', { opacity: .85 }), group);
  // сальная железа
  const seb = [];
  for (let i = 0; i < 34; i++) seb.push({ p: V(-.1 + rnd(-.11, .11), .32 + rnd(-.17, .17), D / 2 - .02 + rnd(-.08, .05)), s: rnd(.7, 1.3) });
  instances(new THREE.SphereGeometry(.052, 14, 10), mat('#e8c35a', 'gloss'), group, seb);
  // мышца, поднимающая волос
  const muscle = mesh(new THREE.CylinderGeometry(.045, .045, .75, 14, 1), mat('#b4352c', 'muscle'), group, V(.18, .38, D / 2 - .02));
  muscle.rotation.z = -.72; muscle.scale.set(1.35, 1, .8);
  // потовая железа: клубок и проток наружу
  const coil = [];
  for (let i = 0; i < 90; i++) coil.push(V(.82 + Math.sin(i * 1.9) * rnd(.08, .17), -.22 + Math.cos(i * 1.3) * rnd(.06, .15), D / 2 + .02 + Math.sin(i * .77) * .08));
  const sweatMat = mat('#8d3f9e', 'gloss');
  tube(coil, .028, sweatMat, group, 600);
  tube([coil.at(-1), V(.8, .1, D / 2), V(.72, .4, D / 2), V(.86, .65, D / 2), V(.76, .9, D / 2), V(.8, 1.06, D / 2 - .03)], .024, sweatMat, group);
  // рецептор давления (тельце Пачини): слоистая луковица
  const rec = V(1.3, .2, D / 2 + .02);
  for (let k = 0; k < 5; k++) mesh(new THREE.TorusGeometry(.04 + k * .033, .012, 8, 40), mat('#d9b04a', 'gloss'), group, rec).scale.set(.75, 1.4, 1);
  mesh(new THREE.SphereGeometry(.035, 14, 10), mat('#f2d27a', 'gloss'), group, rec);
  // сосуды и нервы
  const red = mat('#c22a26', 'vessel'), blue = mat('#2c57b8', 'vessel'), yellow = mat('#e2bd42', 'vessel');
  const run = (y, z, amp, r, m, phase) => {
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push(V(-W / 2 + i * W / 8, y + Math.sin(i * 1.7 + phase) * amp, z + Math.cos(i * 2.3 + phase) * .05));
    tube(pts, r, m, group, 160);
  };
  run(-.48, D / 2 + .02, .06, .034, red, 0); run(-.56, D / 2 + .02, .07, .036, blue, 1.2); run(-.4, D / 2 + .01, .05, .014, yellow, 2.1);
  run(-.3, D / 2, .08, .016, red, 3); run(-.9, D / 2 + .03, .09, .022, blue, 4);
  for (let i = 0; i < 16; i++) {
    const x = rnd(-1.5, 1.5), z = D / 2 - rnd(0, .05), up = rnd(.25, .62);
    tube([V(x, -.45, z), V(x + rnd(-.15, .15), -.15, z), V(x + rnd(-.2, .2), up * .5, z), V(x + rnd(-.2, .2), up, z)], .008, [red, blue, yellow][i % 3], group, 24);
  }
  tube([rec.clone().add(V(0, -.22, 0)), V(1.34, -.2, D / 2), V(1.5, -.4, D / 2)], .014, yellow, group, 30);

  const z = D / 2 + .05;
  return {
    group, center: V(0, .15, 0), size: V(3.5, 2.9, 2.4), view: V(.28, .2, 1),
    labels: [
      { text: 'Эпидермис', pos: V(-1.35, .98, z) }, { text: 'Дерма', pos: V(-1.35, .3, z) }, { text: 'Жировая клетчатка', pos: V(-1.3, -.82, z) },
      { text: 'Волосяная луковица', pos: bulbPos.clone().add(V(0, 0, .14)) }, { text: 'Мышца волоса', pos: V(.3, .5, z) },
      { text: 'Сальная железа', pos: V(-.06, .3, z) }, { text: 'Потовая железа', pos: V(.86, -.24, z) },
      { text: 'Рецептор давления', pos: rec.clone() }, { text: 'Сосуды и нервы', pos: V(1.2, -.55, z) }
    ],
    details: [
      { name: 'Волосяная луковица', target: bulbPos, dist: 1.25 }, { name: 'Сальная железа', target: V(-.1, .32, D / 2), dist: 1.1 },
      { name: 'Потовая железа', target: V(.82, -.2, D / 2), dist: 1.15 }, { name: 'Рецептор давления', target: rec, dist: 1.05 },
      { name: 'Мышца волоса', target: V(.18, .38, D / 2), dist: 1.5 }
    ],
    update(t) { muscle.scale.y = 1 - .06 * Math.max(0, Math.sin(t * 1.5)); }, epi, dermis
  };
}

// ---------- 2. почечный клубочек ----------
export function glomerulus() {
  const group = new THREE.Group(), rnd = seeded(23);
  const wall = mat('#b45a58', 'vessel', { opacity: .3 }), cap = mat('#c4666a', 'vessel', { opacity: .72 });
  const C = V(.25, .35, 0);
  const inPath = curve([V(-2.3, 2.1, .1), V(-1.5, 1.35, .25), V(-.75, 1.15, .2), V(-.35, .75, .15), C.clone().add(V(-.45, .1, .1))]);
  const outPath = curve([C.clone().add(V(-.35, -.25, .15)), V(-.45, -.35, .35), V(-.8, -.95, .4), V(-.5, -1.55, .3), V(-1, -2.3, .2)]);
  mesh(new THREE.TubeGeometry(inPath, 120, .2, 20), wall, group);
  mesh(new THREE.TubeGeometry(outPath, 120, .17, 20), wall, group);
  const loops = [];
  for (let k = 0; k < 9; k++) {
    const pts = [C.clone().add(V(-.45, .1, .1))];
    for (let i = 0; i < 6; i++) {
      const a = rnd(0, 6.28), u = rnd(-1, 1), r = rnd(.38, .8), s = Math.sqrt(1 - u * u);
      pts.push(C.clone().add(V(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r)));
    }
    pts.push(C.clone().add(V(-.35, -.25, .15)));
    const c = curve(pts); loops.push(c);
    mesh(new THREE.TubeGeometry(c, 140, .055, 10), cap, group);
  }
  mesh(new THREE.SphereGeometry(1.08, 64, 48), glass(0xbfd4ff, .7, 2.6), group, C);
  tube([C.clone().add(V(.9, -.35, 0)), V(1.6, -.4, 0), V(2.2, -.9, -.2), V(2.4, -1.9, -.2)], .26, mat('#c9a06a', 'organ', { opacity: .45 }), group);
  // эритроцит: двояковогнутый диск
  const prof = [[0, .022], [.035, .026], [.068, .047], [.096, .043], [.105, 0], [.096, -.043], [.068, -.047], [.035, -.026], [0, -.022]].map(([x, y]) => new THREE.Vector2(x, y));
  const rbcMat = mat('#c4241e', 'gloss');
  const flows = [[inPath, 16, 0], [outPath, 12, .37], ...loops.map((c, i) => [c, 4, i * .11])];
  const rbcs = [];
  for (const [path, n, off] of flows) for (let i = 0; i < n; i++) {
    const m = mesh(new THREE.LatheGeometry(prof, 24), rbcMat, group);
    if (path !== inPath && path !== outPath) m.scale.setScalar(.45);
    rbcs.push({ m, path, t: i / n + off, spin: rnd(0, 6) });
  }
  const drops = [];
  const dropColors = ['#9fd8ff', '#f2e36a', '#ffffff'];
  for (let i = 0; i < 70; i++) {
    const m = mesh(new THREE.SphereGeometry(rnd(.018, .034), 10, 8), mat(dropColors[i % 3], 'gloss'), group);
    drops.push({ m, seed: rnd(0, 1), a: rnd(0, 6.28), u: rnd(-.7, .7) });
  }
  function update(t) {
    for (const r of rbcs) {
      const k = (r.t + t * .06) % 1;
      r.path.getPointAt(k, r.m.position);
      r.m.rotation.set(r.spin + t * .8, r.spin * 2, r.spin + t * .5);
    }
    // отфильтрованные молекулы: из клубочка в каналец
    for (const d of drops) {
      const k = (d.seed + t * .09) % 1;
      if (k < .55) {
        const r = .5 + k;
        d.m.position.set(C.x + Math.cos(d.a) * r * .8 + k * .5, C.y + d.u * r - k * .5, C.z + Math.sin(d.a) * r * .8);
      } else {
        const j = (k - .55) / .45;
        d.m.position.set(1.25 + j * 1.15, -.35 - j * j * 1.5 + Math.sin(d.a * 3) * .1, Math.cos(d.a) * .12);
      }
    }
  }
  update(0);
  return {
    group, center: V(0, 0, 0), size: V(4.4, 4.4, 2.2), view: V(.05, .05, 1),
    labels: [
      { text: 'Приносящая артериола', pos: V(-1.5, 1.35, .25) }, { text: 'Клубочек капилляров', pos: C.clone().add(V(.35, .45, .5)) },
      { text: 'Капсула клубочка', pos: C.clone().add(V(.75, .72, .2)) }, { text: 'Эритроциты остаются в крови', pos: V(-.8, -.95, .45) },
      { text: 'Вода и мелкие молекулы', pos: V(1.5, -.4, .15) }, { text: 'Почечный каналец', pos: V(2.35, -1.6, 0) },
      { text: 'Выносящая артериола', pos: V(-.75, -2.0, .25) }
    ],
    details: [{ name: 'Клубочек', target: C, dist: 3.6 }, { name: 'Кровь в артериоле', target: V(-1.4, 1.3, .2), dist: 1.8 }, { name: 'Каналец', target: V(1.8, -.6, 0), dist: 2.2 }],
    update
  };
}

// ---------- 3. мембрана клетки и гормоны ----------
export function membrane() {
  const group = new THREE.Group(), rnd = seeded(37);
  const W = 4.4, D = 2.4, surf = (x, z) => .14 * Math.sin(x * 1.6) + .08 * Math.cos(z * 2.4 + x);
  const holes = [[-1.1, .55, .3], [.35, .1, .33], [1.45, .75, .26], [.9, -.6, .3], [-.3, -.7, .25]];
  const free = (x, z) => holes.every(([hx, hz, r]) => Math.hypot(x - hx, z - hz) > r);
  const heads = [], tails = [];
  for (let x = -W / 2; x <= W / 2; x += .105) for (let z = -D / 2; z <= D / 2; z += .105) {
    if (!free(x, z)) continue;
    const y = surf(x, z) + rnd(-.012, .012);
    for (const s of [1, -1]) {
      heads.push({ p: V(x, y + s * .3, z) });
      if (z > D / 2 - .45 || Math.abs(x) > W / 2 - .25) for (const dx of [-.022, .022])
        tails.push({ p: V(x + dx, y + s * .15, z), r: [rnd(-.14, .14), 0, rnd(-.14, .14)] });
    }
  }
  instances(new THREE.SphereGeometry(.058, 14, 10), mat('#8fa3c8', 'gloss'), group, heads);
  instances(new THREE.CylinderGeometry(.012, .012, .25, 6), mat('#d9b878', 'organ'), group, tails);
  // белки: пучок спиралей вокруг отверстия
  const protein = (x, z, r, color, height) => {
    const m = mat(color, 'organ');
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * 6.28, pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, y = surf(x, z) - height + 2 * height * t;
        pts.push(V(x + Math.cos(a + t * 1.6) * r * .55 * (1 + .25 * Math.sin(t * 7 + k)), y, z + Math.sin(a + t * 1.6) * r * .55));
      }
      tube(pts, r * .2, m, group, 30);
    }
  };
  protein(-1.1, .55, .3, '#6d62b8', .42); protein(.35, .1, .33, '#4f86c4', .52); protein(1.45, .75, .26, '#c46a9a', .4);
  protein(.9, -.6, .3, '#5aa67a', .45); protein(-.3, -.7, .25, '#c48a4f', .4);
  const dock = V(.35, surf(.35, .1) + .68, .1);
  const cluster = (color, n, r, spread) => {
    const g = new THREE.Group(), m = mat(color, 'gloss');
    for (let i = 0; i < n; i++) mesh(new THREE.SphereGeometry(r * rnd(.75, 1.2), 14, 10), m, g, V(rnd(-spread, spread), rnd(-spread, spread), rnd(-spread, spread)));
    group.add(g); return g;
  };
  const hormone = cluster('#e6b13e', 16, .075, .1);
  const floaters = [];
  const colors = ['#b7c96a', '#d96a5a', '#6ac0c9', '#c9a4e0', '#e6b13e'];
  for (let i = 0; i < 34; i++) {
    const inside = i % 3 === 0;
    const g = cluster(colors[i % 5], 5, .045, .06);
    floaters.push({ g, p: V(rnd(-2.1, 2.1), inside ? rnd(-1.5, -.6) : rnd(.7, 1.9), rnd(-1.3, .9)), ph: rnd(0, 6.28) });
  }
  const signal = [];
  for (let i = 0; i < 18; i++) signal.push(mesh(new THREE.SphereGeometry(.028, 10, 8), mat('#ffe58a', 'gloss'), group));
  const from = V(-1.0, 1.55, .6);
  function update(t) {
    const k = (t % 7) / 7, go = Math.min(1, k / .45), e = go * go * (3 - 2 * go);
    hormone.position.lerpVectors(from, dock, e); hormone.position.y += Math.sin(go * Math.PI) * .25; hormone.rotation.y = t * (1 - e) * 1.5;
    for (const f of floaters) { f.g.position.set(f.p.x + Math.sin(t * .4 + f.ph) * .14, f.p.y + Math.sin(t * .6 + f.ph * 2) * .1, f.p.z); f.g.rotation.set(t * .3 + f.ph, t * .2, f.ph); }
    signal.forEach((s, i) => {
      const j = (k - .48) * 2.2 - i * .02;
      s.visible = j > 0 && j < 1;
      s.position.set(.35 + Math.sin(i * 2.4) * j * .7, surf(.35, .1) - .55 - j * .9, .1 + Math.cos(i * 2.4) * j * .5);
    });
  }
  update(3.2);
  return {
    group, center: V(0, .1, 0), size: V(4.6, 3.6, 2.6), view: V(.12, .28, 1),
    labels: [
      { text: 'Снаружи клетки', pos: V(-1.6, 1.3, .6) }, { text: 'Гормон', object: hormone, pos: V(0, .14, 0) },
      { text: 'Рецептор', pos: V(.35, surf(.35, .1) + .45, .25) }, { text: 'Мембрана: два слоя липидов', pos: V(1.9, surf(1.9, 1.2) + .32, 1.2) },
      { text: 'Белок-канал', pos: V(-1.1, surf(-1.1, .55) + .42, .65) }, { text: 'Сигнал внутрь клетки', pos: V(.45, -.95, .2) },
      { text: 'Внутри клетки', pos: V(-1.5, -1.0, .8) }
    ],
    details: [{ name: 'Рецептор', target: dock, dist: 2.2 }, { name: 'Липидный бислой', target: V(1.4, surf(1.4, 1.2), 1.2), dist: 1.7 }, { name: 'Канал', target: V(-1.1, .1, .55), dist: 1.9 }],
    update
  };
}

export const MICRO = {
  skin: { title: 'Кожа в разрезе', tab: 'Разрез кожи', text: 'Учебная схема. Три слоя кожи и то, что в них спрятано: луковица волоса с мышцей, сальная и потовая железы, рецептор давления, сосуды и нервы.', build: skinSection },
  water: { title: 'Почечный клубочек', tab: 'Под микроскопом', text: 'Учебная схема. В клубочке капилляров кровь фильтруется: вода и мелкие молекулы уходят в каналец, а эритроциты и крупные белки остаются в крови.', build: glomerulus },
  hormones: { title: 'Как гормон стучится в клетку', tab: 'Под микроскопом', text: 'Учебная схема. Многие гормоны не проходят сквозь мембрану: они садятся на рецептор снаружи, а тот передаёт сигнал внутрь. Стероидные гормоны, например кортизол, проходят через мембрану сами.', build: membrane }
};

// ---------- схематичная нервная сеть вокруг головного мозга ----------
export function nerves(box) {
  const group = new THREE.Group(), rnd = seeded(5);
  const m = tissue('#d9b64a', 'vessel');
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const root = V(c.x, box.min.y + s.y * .05, c.z - s.z * .06);
  const branch = (start, dir, len, r, depth) => {
    const pts = [start.clone()]; const p = start.clone(), d = dir.clone();
    for (let i = 0; i < 4; i++) { d.add(V(rnd(-.45, .45), rnd(-.25, .2), rnd(-.4, .4))).normalize(); p.addScaledVector(d, len / 4); pts.push(p.clone()); }
    mesh(new THREE.TubeGeometry(curve(pts), 14, r, 5, false), m, group);
    if (depth > 0) for (let i = 1; i < 4; i++) branch(pts[i], d.clone().add(V(rnd(-.9, .9), rnd(-.5, .2), rnd(-.9, .9))).normalize(), len * .55, r * .55, depth - 1);
  };
  tube([root.clone().add(V(0, s.y * .12, 0)), root.clone().add(V(0, -s.y * .5, -s.z * .03)), root.clone().add(V(0, -s.y * 1.25, -s.z * .06))], s.x * .042, tissue('#b98a62', 'muscle'), group);
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1, lvl = rnd(0, 1.15);
    branch(root.clone().add(V(side * s.x * .03, -s.y * lvl, -s.z * .04)), V(side * rnd(.5, 1), rnd(-.8, -.2), rnd(-.4, .4)).normalize(), s.x * rnd(.45, .75), s.x * .008, 1);
  }
  // тонкие веточки поверх мозга
  for (let i = 0; i < 12; i++) {
    const a = rnd(0, 6.28), pts = [];
    for (let k = 0; k <= 7; k++) {
      const u = k / 7, el = -1 + u * rnd(1.4, 2.2), az = a + Math.sin(k * 1.7 + i) * .22;
      pts.push(V(c.x + Math.cos(az) * Math.cos(el) * s.x * .54, c.y + Math.sin(el) * s.y * .55, c.z + Math.sin(az) * Math.cos(el) * s.z * .54));
    }
    mesh(new THREE.TubeGeometry(curve(pts), 50, s.x * .0042, 5, false), m, group);
  }
  return group;
}
