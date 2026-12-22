// 3D-сцена: органы главы внутри стеклянного тела, сцены «под микроскопом», выбор слоя, подписи.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage, tissue, glass, natural, kindOf, dust, drawLabels } from './cine.js';
import { MICRO, nerves } from './micro.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CONTEXT = { brain: ['body'], bones: ['body'], digest: ['body', 'cage'], lungs: ['body', 'cage'], heart: ['cage'], water: ['body', 'cage'] };
const GLASS_PARTS = /^(ghost)$/;
const loader = new GLTFLoader();
let originsPromise, contextPromise;

export function createViewer(canvas, { overlay = null, onPick = () => {}, onHover = () => {}, preserve = false, auto = true } = {}) {
  const { renderer, scene } = createStage(canvas, { preserve });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 80);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: false, autoRotate: !still && auto, autoRotateSpeed: .6 });

  let pivot = new THREE.Group(); scene.add(pivot);
  let state = null, token = 0, colored = false, showLabels = true;

  const dispose = root => root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });

  function fit(k = 1) {
    if (!state) return;
    const { size } = state;
    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    const tall = size.y / 2 / Math.tan(half);
    const wide = Math.max(size.x, size.z * .8) / 2 / (Math.tan(half) * camera.aspect);
    const d = (Math.max(tall, wide) * 1.14 + size.z / 2) * (1 + state.explode * .6) * k;
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0.05, 1);
    camera.position.copy(controls.target).add(dir.setLength(d));
    camera.near = d / 100; camera.far = d * 12; camera.updateProjectionMatrix();
    controls.minDistance = d * 0.2; controls.maxDistance = d * 2.4;
    state.dist = d;
  }

  function place(next) {
    scene.remove(pivot); dispose(pivot);
    pivot = next.pivot; scene.add(pivot);
    next.view ||= new THREE.Vector3(0, .05, 1);
    state = next;
    controls.target.set(0, 0, 0);
    camera.position.copy(next.view || new THREE.Vector3(0, .05, 1));
    resize();
  }

  // точка выноски: вершина слоя, которая дальше всех смотрит «наружу» и вперёд
  function anchor(meshObj, modelCenter) {
    const p = meshObj.geometry.attributes.position, c = meshObj.geometry.boundingBox.getCenter(new THREE.Vector3());
    const dir = c.clone().sub(modelCenter).normalize().add(new THREE.Vector3(0, 0, 1.2)).normalize();
    let best = -1e9; const out = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i); const s = v.clone().sub(c).dot(dir); if (s > best) { best = s; out.copy(v); } }
    return out;
  }

  async function load(id, mode = 'organ') {
    const mine = ++token;
    if (mode === 'micro' && MICRO[id]) {
      const m = MICRO[id].build(), group = new THREE.Group(), inner = new THREE.Group();
      inner.add(m.group); inner.position.copy(m.center).negate(); group.add(inner, dust(Math.max(m.size.x, m.size.y) / 2));
      place({ id, mode, pivot: group, size: m.size, view: m.view.clone(), micro: m, parts: new Map(), explode: 0, hidden: new Set(), selected: null });
      return true;
    }
    originsPromise ??= fetch('models/origins.json').then(r => r.json());
    contextPromise ??= loader.loadAsync('models/context.glb');
    const [gltf, origins, ctx] = await Promise.all([loader.loadAsync(`models/${id}.glb`), originsPromise, contextPromise]);
    if (mine !== token) return false;
    const root = gltf.scene, group = new THREE.Group(), model = new THREE.Group();
    const box = new THREE.Box3().setFromObject(root);
    if (id === 'hormones' || id === 'immunity') {  // кадрируем по самим органам, а не по фигуре в полный рост
      box.makeEmpty();
      root.traverse(o => { if (o.isMesh && !/^(ghost|skin)/.test(o.name)) box.expandByObject(o); });
    }
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    model.position.copy(center).negate(); model.add(root); group.add(model);
    const parts = new Map();
    root.traverse(o => {
      if (!o.isMesh) return;
      const name = o.name.replace(/_\d+$/, '');
      const source = o.material, opacity = source.opacity;
      source.dispose();
      o.geometry.computeBoundingBox();
      const c = o.geometry.boundingBox.getCenter(new THREE.Vector3()).sub(center);
      const isGlass = GLASS_PARTS.test(name) || (id === 'skin' && name === 'skin') || (id === 'immunity' && name === 'skin');
      const soft = id === 'muscles' && name === 'bones' ? .55 : id === 'eyes' ? opacity : opacity < .5 ? opacity : 1;
      o.material = isGlass ? glass(name === 'skin' && id === 'skin' ? 0xd99a82 : 0x5f86c4, id === 'skin' ? .9 : .55, id === 'skin' ? 1.6 : 2.2)
        : tissue(natural(id, name), kindOf(id, name), { opacity: id === 'heart' && name === 'atria' ? .55 : soft });
      parts.set(name, { mesh: o, glass: isGlass, opacity: o.material.opacity ?? 1, dir: c, natural: natural(id, name), study: source.color.clone(), anchor: anchor(o, center) });
    });
    // контур тела из той же системы координат
    for (const key of CONTEXT[id] || []) {
      const src = ctx.scene.getObjectByName(key);
      const shell = new THREE.Mesh(src.geometry, glass(key === 'cage' ? 0x8fb0e8 : 0x4f7ac4, key === 'cage' ? .5 : .42, key === 'cage' ? 1.8 : 2.4));
      shell.position.fromArray(origins.context).sub(new THREE.Vector3().fromArray(origins[id]));
      shell.userData.context = true;
      model.add(shell);
    }
    let extra = null;
    if (id === 'brain') { extra = nerves(box); model.add(extra); }
    group.add(dust(Math.max(size.x, size.y, size.z) / 2));
    const frame = size.clone();
    if (id === 'brain') { frame.multiply(new THREE.Vector3(1.25, 1.55, 1.1)); model.position.y += size.y * .24; }
    place({ id, mode, pivot: group, model, size: frame, parts, extra, explode: 0, hidden: new Set(), selected: null,
      pulse: id === 'heart' ? { per: 60 / 70, amp: .035, sharp: true } : id === 'lungs' ? { per: 4, amp: .035 } : null });
    paint();
    return true;
  }

  function paint() {
    if (!state) return;
    for (const [name, p] of state.parts) {
      p.mesh.visible = !state.hidden.has(name);
      if (p.glass) continue;
      const m = p.mesh.material, sel = state.selected;
      const dim = sel && sel !== name;
      if (colored) m.color.copy(p.study); else m.color.set(p.natural);
      m.sheenColor.copy(m.color).multiplyScalar(.6);
      m.opacity = dim ? Math.min(.1, p.opacity) : sel === name ? Math.max(.95, p.opacity) : p.opacity;
      const transparent = m.opacity < 1;
      if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
      m.depthWrite = m.opacity > .5;
      m.emissive.copy(sel === name ? m.color : new THREE.Color(0)).multiplyScalar(.35);
    }
    if (state.extra) state.extra.visible = !state.selected && !state.explode;
  }

  // ---------- подписи ----------
  let labelText = () => null;
  function labels() {
    if (!state) return [];
    if (state.micro) return state.micro.labels;
    const all = [...state.parts].filter(([k, p]) => !p.glass && p.mesh.visible && labelText(k));
    const pick = state.selected ? all.filter(([k]) => k === state.selected)
      : all.sort((a, b) => volume(b[1]) - volume(a[1])).slice(0, canvas.clientWidth < 560 ? 4 : 7);
    return pick.map(([k, p]) => ({ text: labelText(k), object: p.mesh, pos: p.anchor }));
  }
  const volume = p => { const s = p.mesh.geometry.boundingBox.getSize(new THREE.Vector3()); return s.x * s.y + s.y * s.z + s.x * s.z; };

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function hit(e) {
    if (!state || state.micro) return null;
    const r = canvas.getBoundingClientRect();
    ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const list = ray.intersectObjects([...state.parts.values()].filter(p => !p.glass && p.mesh.visible && p.mesh.material.opacity > .3).map(p => p.mesh), false);
    return list.length ? list[0].object.name.replace(/_\d+$/, '') : null;
  }
  let down = null, lastHover = 0, flight = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; controls.autoRotate = false; flight = null; });
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) onPick(hit(e)); down = null; });
  canvas.addEventListener('pointermove', e => {
    if (down || e.pointerType === 'touch' || performance.now() - lastHover < 80) return;
    lastHover = performance.now(); onHover(hit(e), e);
  });
  canvas.addEventListener('pointerleave', () => onHover(null));

  function resize(w = canvas.clientWidth, h = canvas.clientHeight) {
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); fit();
    if (overlay) { const r = renderer.getPixelRatio(); overlay.width = w * r; overlay.height = h * r; }
  }
  if (auto) new ResizeObserver(() => resize()).observe(canvas);

  // один кадр в момент t (секунды)
  function frame(t) {
    if (!state) return;
    const p = state.pulse;
    if (p && !still) {
      const phase = (t / p.per) % 1;
      const wave = p.sharp ? Math.exp(-((phase - .1) ** 2) / .004) + .5 * Math.exp(-((phase - .3) ** 2) / .004) : (1 - Math.cos(phase * Math.PI * 2)) / 2;
      state.model.scale.setScalar(1 + p.amp * wave);
      state.model.position.copy(state.centerOffset ??= state.model.position.clone()).multiplyScalar(1 + p.amp * wave);
    }
    state.micro?.update(still ? 3.2 : t);
    // бегущее свечение по сосудам и нервам
    if (state.mode === 'organ') {
      if (/^(vessels|water|lungs|heart)$/.test(state.id)) for (const [name, part] of state.parts) {
        const u = part.mesh.material.userData;
        if (u?.flow && /arteries|veins|renal|portal|coronary/.test(name)) { u.flow.value = still ? 0 : state.id === 'lungs' ? .9 : .55; u.time.value = t; }
      }
      state.extra?.traverse(o => { const u = o.material?.userData; if (u?.flow) { u.flow.value = still ? 0 : .9; u.time.value = t; } });
    }
    renderer.render(scene, camera);
  }

  function loop(ms) {
    if (flight) {
      controls.target.lerp(flight.target, .08);
      const dir = camera.position.clone().sub(controls.target);
      camera.position.copy(controls.target).add(dir.setLength(THREE.MathUtils.lerp(dir.length(), flight.dist, .08)));
    }
    controls.update();
    frame(ms / 1000);
    if (overlay) {
      const ctx = overlay.getContext('2d'), r = renderer.getPixelRatio();
      ctx.setTransform(r, 0, 0, r, 0, 0); ctx.clearRect(0, 0, overlay.width, overlay.height);
      if (showLabels) drawLabels(ctx, labels(), camera, canvas.clientWidth, canvas.clientHeight, { font: canvas.clientWidth < 560 ? 11 : 13 });
    }
  }
  if (auto) renderer.setAnimationLoop(loop);

  function explode(v) {
    if (!state || state.micro) return;
    state.explode = v;
    for (const p of state.parts.values()) if (!p.glass) p.mesh.position.set(p.dir.x * v * 1.1, p.dir.y * v * .6, p.dir.z * v * 1.1);
    if (state.extra) state.extra.visible = !v && !state.selected;
  }

  return {
    load, explode: v => { explode(v); fit(); },
    select(name) { state.selected = name; if (name) state.hidden.delete(name); paint(); },
    toggle(name) { const h = state.hidden; h.has(name) ? h.delete(name) : h.add(name); if (state.selected === name) state.selected = null; paint(); return !h.has(name); },
    rotate(on) { controls.autoRotate = on; },
    study(on) { colored = on; paint(); },
    showLabels(on) { showLabels = on; },
    names(fn) { labelText = fn; },
    has: name => !!state?.parts.has(name),
    color: name => '#' + new THREE.Color(colored ? state.parts.get(name).study : state.parts.get(name).natural).getHexString(),
    details: () => state?.micro?.details || [],
    fly(detail) {
      controls.autoRotate = false;
      if (!detail) { flight = { target: new THREE.Vector3(), dist: state.dist }; return; }
      const target = detail.target.clone().sub(state.micro.center);
      controls.minDistance = Math.min(controls.minDistance, detail.dist * .5);
      flight = { target, dist: detail.dist * (camera.aspect < 1 ? 1.35 : 1) };
    },
    // --- для рендера видео и иллюстраций ---
    api: { THREE, camera, controls, renderer, scene, resize, frame, fit, labels, explode, get state() { return state; }, paint }
  };
}
