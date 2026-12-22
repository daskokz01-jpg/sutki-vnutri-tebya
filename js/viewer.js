// 3D-сцена: загрузка главы, выбор слоя, «разобрать», дыхание и сердцебиение.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createViewer(canvas, { onPick = () => {}, onHover = () => {}, preserve = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: preserve });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xfff1e0, 1.7); key.position.set(2, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb4ff, 2.0); rim.position.set(-3, 1.5, -3); scene.add(rim);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotate = !still;
  controls.autoRotateSpeed = 0.8;
  const loader = new GLTFLoader();
  const pivot = new THREE.Group(); scene.add(pivot);

  let parts = new Map(), selected = null, hidden = new Set(), explode = 0, size = new THREE.Vector3(1, 1, 1), pulse = null, token = 0;

  function fit() {
    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    const tall = size.y / 2 / Math.tan(half);
    const wide = Math.max(size.x, size.z) / 2 / (Math.tan(half) * camera.aspect);
    const d = Math.max(tall, wide) * 1.12 * (1 + explode * 0.7) + size.z / 2;
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0.05, 1);
    camera.position.copy(controls.target).add(dir.setLength(d));
    camera.near = d / 100; camera.far = d * 10; camera.updateProjectionMatrix();
    controls.minDistance = d * 0.25; controls.maxDistance = d * 2.2;
  }

  async function load(id) {
    const mine = ++token;
    const gltf = await loader.loadAsync(`models/${id}.glb`);
    if (mine !== token) return false;
    pivot.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    pivot.clear(); parts = new Map(); selected = null; hidden = new Set(); explode = 0;
    const root = gltf.scene;
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3());
    box.getSize(size);
    root.position.sub(center);
    pivot.add(root);
    root.traverse(o => {
      if (!o.isMesh) return;
      const name = o.name.replace(/_\d+$/, '');
      const mat = o.material;
      mat.side = THREE.DoubleSide;
      const base = { opacity: mat.opacity, transparent: mat.transparent };
      mat.depthWrite = base.opacity > 0.5;
      o.geometry.computeBoundingBox();
      const c = o.geometry.boundingBox.getCenter(new THREE.Vector3()).sub(center);
      parts.set(name, { mesh: o, base, dir: c });
    });
    pulse = id === 'heart' ? { per: 60 / 70, amp: 0.035, sharp: true } : id === 'lungs' ? { per: 4, amp: 0.035 } : null;
    controls.target.set(0, 0, 0);
    camera.position.set(0, 0.05, 1);
    resize();
    return true;
  }

  function paint() {
    for (const [name, p] of parts) {
      const m = p.mesh.material;
      const dim = selected && selected !== name;
      p.mesh.visible = !hidden.has(name);
      m.opacity = dim ? Math.min(0.1, p.base.opacity) : selected === name ? Math.max(0.95, p.base.opacity) : p.base.opacity;
      const transparent = m.opacity < 1;
      if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
      m.depthWrite = m.opacity > 0.5;
      m.emissive.copy(selected === name ? m.color : new THREE.Color(0)).multiplyScalar(0.22);
    }
  }

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const list = ray.intersectObjects([...parts.values()].filter(p => p.mesh.visible && p.mesh.material.opacity > 0.3).map(p => p.mesh), false);
    return list.length ? list[0].object.name.replace(/_\d+$/, '') : null;
  }
  let down = null, lastHover = 0;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; controls.autoRotate = false; });
  canvas.addEventListener('pointerup', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) onPick(hit(e)); down = null; });
  canvas.addEventListener('pointermove', e => {
    if (down || e.pointerType === 'touch' || performance.now() - lastHover < 70) return;
    lastHover = performance.now(); onHover(hit(e), e);
  });
  canvas.addEventListener('pointerleave', () => onHover(null));

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); fit();
  }
  new ResizeObserver(resize).observe(canvas);

  function draw(t = 0) {
    if (pulse && !still) {
      const phase = (t / 1000 / pulse.per) % 1;
      const wave = pulse.sharp ? Math.exp(-((phase - 0.1) ** 2) / 0.004) + 0.5 * Math.exp(-((phase - 0.3) ** 2) / 0.004) : (1 - Math.cos(phase * Math.PI * 2)) / 2;
      pivot.scale.setScalar(1 + pulse.amp * wave);
    } else pivot.scale.setScalar(1);
    controls.update();
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(draw);

  return {
    load,
    select(name) { selected = name; if (name) hidden.delete(name); paint(); },
    toggle(name) { hidden.has(name) ? hidden.delete(name) : hidden.add(name); if (selected === name) selected = null; paint(); return !hidden.has(name); },
    explode(v) {
      explode = v;
      for (const p of parts.values()) p.mesh.position.set(p.dir.x * v * 1.1, p.dir.y * v * 0.6, p.dir.z * v * 1.1);
      fit();
    },
    rotate(on) { controls.autoRotate = on; },
    has: name => parts.has(name),
    color: name => '#' + parts.get(name).mesh.material.color.getHexString(),
    snapshot(w, h) {
      renderer.setAnimationLoop(null); controls.autoRotate = false;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false);
      camera.aspect = w / h; fit(); pivot.scale.setScalar(1); controls.update();
      renderer.render(scene, camera);
      return canvas.toDataURL('image/png');
    }
  };
}
