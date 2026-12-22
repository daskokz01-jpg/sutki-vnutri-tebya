// «Кинематографичная» основа: чёрная сцена, влажные ткани с рельефом, стеклянный контур тела, подписи.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const BG = 0x04060a;

// ---------- процедурные ткани: пятна и рельеф считаются в шейдере, без картинок-текстур ----------
const NOISE = `
varying vec3 vObj;
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return .55 * noise3(p) + .3 * noise3(p * 2.7) + .15 * noise3(p * 6.1); }
`;

// freq — масштаб пятен, stretch — вытягивание (волокна), bump — высота рельефа в метрах, spot — контраст пятен
const KINDS = {
  organ:  { rough: .42, coat: .55, freq: 120, stretch: [1, 1, 1], bump: .0009, spot: .5 },
  brain:  { rough: .45, coat: .45, freq: 190, stretch: [1, 1, 1], bump: .0007, spot: .35 },
  lung:   { rough: .5,  coat: .35, freq: 170, stretch: [1, 1, 1], bump: .0009, spot: .8 },
  muscle: { rough: .5,  coat: .3,  freq: 260, stretch: [1, .06, 1], bump: .0012, spot: .55 },
  bone:   { rough: .7,  coat: .05, freq: 240, stretch: [1, 1, 1], bump: .0008, spot: .4 },
  vessel: { rough: .3,  coat: .8,  freq: 150, stretch: [1, 1, 1], bump: .0002, spot: .15 },
  gloss:  { rough: .12, coat: 1,   freq: 90,  stretch: [1, 1, 1], bump: 0,     spot: .1 }
};

export function tissue(color, kind = 'organ', { opacity = 1, scale = 1 } = {}) {
  const k = KINDS[kind];
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color), roughness: k.rough, clearcoat: k.coat, clearcoatRoughness: .28,
    sheen: .35, sheenColor: new THREE.Color(color).multiplyScalar(.6), side: THREE.DoubleSide,
    opacity, transparent: opacity < 1, depthWrite: opacity > .5
  });
  const freq = new THREE.Vector3(...k.stretch).multiplyScalar(k.freq * scale);
  const flow = { value: 0 }, time = { value: 0 };
  mat.userData = { flow, time };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uFreq: { value: freq }, uBump: { value: k.bump / scale }, uSpot: { value: k.spot }, uFlow: flow, uTime: time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uFreq; uniform float uBump, uSpot, uFlow, uTime;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float tone = fbm(vObj * uFreq);
        diffuseColor.rgb *= 1. + uSpot * (tone - .5) * 1.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.15, .72, .7), smoothstep(.58, .8, noise3(vObj * uFreq * .35)) * uSpot);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float hgt = fbm(vObj * uFreq * 1.8) * uBump;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uFlow * diffuseColor.rgb * 1.6 * pow(.5 + .5 * sin(length(vObj.xz) * 26. + abs(vObj.y - 1.15) * 34. - uTime * 5.), 10.);`);
  };
  mat.customProgramCacheKey = () => 'tissue';
  return mat;
}

// ---------- стеклянное тело: светится только по краям ----------
export function glass(color = 0x5f86c4, strength = .55, power = 2.2) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength }, uPower: { value: power } },
    vertexShader: 'varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uColor; uniform float uStrength, uPower; varying vec3 vN, vV; void main(){ float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), uPower); gl_FragColor = vec4(uColor * rim * uStrength, rim * uStrength); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}

// ---------- естественные цвета тканей ----------
const N = {
  brain: { frontal: '#c9857f', motor: '#c47a76', sensory: '#cd8c84', parietal: '#c6837e', temporal: '#c07d79', occipital: '#bd7c7c', limbic: '#b9706f', cerebellum: '#a45a50', stem: '#c9a084', white: '#e3d3c2' },
  skin: { skin: '#c98e73', bones: '#d9c9a5' },
  digest: { mouth: '#b4525a', esophagus: '#b9695f', stomach: '#c26a66', liver: '#6e2b22', gall: '#4f7a35', pancreas: '#d3a562', duodenum: '#c98474', small: '#cf8079', colon: '#a9675a', appendix: '#b5565a' },
  bones: { skull: '#d8c7a0', discs: '#9fb9c4', spine: '#d4c29a', cartilage: '#b9c8c4', chest: '#d6c49c', shoulder: '#d8c7a0', arm: '#d3c198', hand: '#d8c7a0', pelvis: '#cfbc92', leg: '#d6c49c', foot: '#d0be95' },
  lungs: { trachea: '#c9c2b6', upper: '#d08a7c', middle: '#c97c72', lower: '#bd6f69', arteries: '#2f5fc4', veins: '#c92f2c', diaphragm: '#8e3b32' },
  heart: { atria: '#b45a4e', rheart: '#38539f', lheart: '#a82a28', valves: '#e8dcc4', papillary: '#8f3a30', coronary: '#d8372c', cveins: '#3f68b8', aorta: '#c23a2f', ptrunk: '#3b62b5', cava: '#2e4a94', pveins: '#c44840' },
  vessels: { heart: '#a03a36', portal: '#7a4fb0', veins: '#2f60d0', arteries: '#d42a26' },
  eyes: { sclera: '#e9e4da', cornea: '#cfe8f5', iris: '#4a7a62', lens: '#e8d9a0', ligament: '#cfc8b8', vitreous: '#a9cfdc', choroid: '#5e241e', muscles: '#a8453c', tears: '#c98f86', lids: '#c8937a' },
  muscles: { chest: '#8f2a22', serratus: '#98342a', abdomen: '#862a26', back: '#93302a', hip: '#7c231f', arm: '#9a3a2c', fascia: '#cfc4a8', diaphragm: '#a4433a', bones: '#cbbb95' },
  water: { kidneys: '#76261f', ureters: '#c9a06a', bladder: '#c6806a', urethra: '#b4705e', renal: '#cf2b26', veins: '#2f5cc0', adrenal: '#d8a53e' },
  hormones: { hypothalamus: '#c56f66', pituitary: '#d9a04a', pineal: '#a9737e', thymus: '#c99a7a', adrenal: '#d8a53e', pancreas: '#d3a562', kidneys: '#76261f' },
  immunity: { thymus: '#c99a7a', marrow: '#c98f48', appendix: '#b5565a' }
};
export const natural = (chapter, key) => N[chapter]?.[key] || '#b98078';

const BONY = /^(skull|spine|chest|shoulder|arm|hand|pelvis|leg|foot|cartilage|bones|marrow|discs|lids)$/;
export function kindOf(chapter, key) {
  if (chapter === 'muscles') return key === 'bones' ? 'bone' : key === 'fascia' ? 'bone' : 'muscle';
  if (chapter === 'brain') return 'brain';
  if (/^(arteries|veins|aorta|ptrunk|cava|pveins|coronary|cveins|renal|portal)$/.test(key)) return 'vessel';
  if (/^(cornea|lens|vitreous|sclera|iris)$/.test(key)) return 'gloss';
  if (BONY.test(key) && !(chapter === 'water' && key === 'arm')) return 'bone';
  if (chapter === 'lungs') return key === 'diaphragm' ? 'muscle' : key === 'trachea' ? 'bone' : 'lung';
  return 'organ';
}

// ---------- сцена: свет, окружение, пылинки в воздухе ----------
export function createStage(canvas, { preserve = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: preserve });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = .28;
  const key = new THREE.DirectionalLight(0xffe6d2, 2.4); key.position.set(2, 2.5, 3);
  const fill = new THREE.DirectionalLight(0x9fb8ff, .5); fill.position.set(-3, .2, 2);
  const rim = new THREE.DirectionalLight(0x6f9dff, 3.2); rim.position.set(-2.5, 1.5, -3);
  const rim2 = new THREE.DirectionalLight(0xff8a66, 1.6); rim2.position.set(3, -.5, -2.5);
  scene.add(key, fill, rim, rim2);
  return { renderer, scene };
}

export function dust(radius, count = 260) {
  const p = new Float32Array(count * 3);
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < p.length; i++) p[i] = (rnd() - .5) * radius * 5;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const c = dot.getContext('2d'), grad = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(190,210,255,.9)'); grad.addColorStop(1, 'rgba(190,210,255,0)');
  c.fillStyle = grad; c.fillRect(0, 0, 32, 32);
  return new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), size: radius * .028, transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending }));
}

// ---------- подписи с выносными линиями (и на сайте, и в видео) ----------
const v = new THREE.Vector3();
export function drawLabels(ctx, list, camera, w, h, { font = 14, alpha = 1 } = {}) {
  if (!list.length || alpha <= 0) return;
  const pts = list.map(l => { v.copy(l.pos); l.object?.localToWorld(v); v.project(camera); return { text: l.text, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, z: v.z }; })
    .filter(p => p.z < 1 && p.x > 0 && p.x < w && p.y > 0 && p.y < h);
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = `500 ${font}px 'Golos Text', sans-serif`; ctx.textBaseline = 'middle';
  for (const side of [0, 1]) {
    const col = pts.filter(p => (p.x >= w / 2) === !!side).sort((a, b) => a.y - b.y);
    let last = -1e9;
    for (const p of col) {
      const ly = Math.max(p.y, last + font * 2.3); last = ly;
      const tw = ctx.measureText(p.text).width + font * 1.4;
      const x = side ? w - tw - font * .7 : font * .7;
      const edge = side ? x : x + tw;
      ctx.strokeStyle = 'rgba(220,232,255,.65)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(edge, ly); ctx.lineTo(edge + (side ? -font : font), ly); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, font * .22, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(10,16,28,.78)'; ctx.beginPath(); ctx.roundRect(x, ly - font * .95, tw, font * 1.9, font * .35); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eef3ff'; ctx.fillText(p.text, x + font * .7, ly + 1);
    }
  }
  ctx.restore();
}
