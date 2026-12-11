// Rendu du diorama : terrain peint, repères, soldats de bois laqué, fumée en ouate.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { MAP_W, MAP_H, heightAt, isLand, inWoods, landmarksById, roadList, distToPolyline } from './terrain.js';
import { NATIONS } from './scenarios.js';
import { TYPES, weatherAt, daylight, visibleFromHQ, hqPos, EYE_HEIGHT, viewRange } from './sim.js';

const M = 1400;               // marge autour du champ de bataille
const FIG = 17;               // hauteur d'une figurine (m)
const FULL_W = MAP_W + 2 * M, FULL_H = MAP_H + 2 * M;

/* ------------------------------------------------------------------ */
/* Échantillonneur d'altitude (grille précalculée)                     */
/* ------------------------------------------------------------------ */
function makeHeightGrid(scn) {
  const res = 20;
  const nx = Math.ceil(FULL_W / res) + 1, nz = Math.ceil(FULL_H / res) + 1;
  const a = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) a[j * nx + i] = heightAt(scn, i * res - M, j * res - M);
  return (x, z) => {
    const fx = Math.max(0, Math.min(nx - 1.001, (x + M) / res));
    const fz = Math.max(0, Math.min(nz - 1.001, (z + M) / res));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const k = j * nx + i;
    return a[k] * (1 - u) * (1 - v) + a[k + 1] * u * (1 - v) + a[k + nx] * (1 - u) * v + a[k + nx + 1] * u * v;
  };
}

function hashf(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

/* ------------------------------------------------------------------ */
/* Géométries des figurines                                            */
/* ------------------------------------------------------------------ */
function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return g;
}
function cyl(r1, r2, h, x, y, z, seg = 10, rx = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(r1, r2, h, seg);
  if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
  g.translate(x, y, z);
  return g;
}
function sph(r, x, y, z, seg = 10) { const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)); g.translate(x, y, z); return g; }
const merge = (arr) => { const m = mergeGeometries(arr.map((g) => g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g)); m.computeVertexNormals(); return m; };

function soldierParts() {
  // figurine de casse-noisette, hauteur 1, regarde vers -z
  return {
    base: merge([cyl(0.2, 0.22, 0.05, 0, 0.025, 0, 14)]),
    trousers: merge([box(0.075, 0.4, 0.11, -0.055, 0.25, 0), box(0.075, 0.4, 0.11, 0.055, 0.25, 0)]),
    boots: merge([box(0.085, 0.1, 0.14, -0.055, 0.1, -0.01), box(0.085, 0.1, 0.14, 0.055, 0.1, -0.01)]),
    coat: merge([box(0.24, 0.34, 0.16, 0, 0.62, 0), box(0.07, 0.3, 0.08, -0.155, 0.64, 0), box(0.07, 0.3, 0.08, 0.155, 0.64, 0), box(0.26, 0.1, 0.17, 0, 0.47, 0.01)]),
    belts: merge([box(0.03, 0.42, 0.172, 0, 0.62, 0, 0, 0, 0.62), box(0.03, 0.42, 0.172, 0, 0.62, 0, 0, 0, -0.62), box(0.25, 0.04, 0.175, 0, 0.47, 0)]),
    facing: merge([box(0.075, 0.05, 0.09, -0.155, 0.5, 0), box(0.075, 0.05, 0.09, 0.155, 0.5, 0), box(0.2, 0.05, 0.13, 0, 0.8, 0)]),
    skin: merge([sph(0.095, 0, 0.9, 0, 12), sph(0.035, -0.155, 0.46, 0, 6), sph(0.035, 0.155, 0.46, 0, 6)]),
    cheeks: merge([sph(0.022, -0.05, 0.88, -0.08, 6), sph(0.022, 0.05, 0.88, -0.08, 6)]),
    hat: merge([cyl(0.1, 0.09, 0.2, 0, 1.06, 0, 14), box(0.15, 0.025, 0.08, 0, 0.965, -0.08)]),
    plume: merge([cyl(0.022, 0.03, 0.14, 0, 1.22, -0.05, 6)]),
    wood: merge([box(0.03, 0.62, 0.035, 0.2, 0.7, -0.02)]),
    steel: merge([box(0.012, 0.18, 0.012, 0.2, 1.1, -0.02)]),
  };
}

function riderParts() {
  return {
    base: merge([box(0.34, 0.05, 0.8, 0, 0.025, 0)]),
    horse: merge([
      box(0.26, 0.28, 0.62, 0, 0.62, 0), box(0.16, 0.3, 0.16, 0, 0.86, -0.32, -0.6), box(0.13, 0.13, 0.28, 0, 1.0, -0.46),
      box(0.07, 0.45, 0.07, -0.08, 0.27, -0.22), box(0.07, 0.45, 0.07, 0.08, 0.27, -0.22),
      box(0.07, 0.45, 0.07, -0.08, 0.27, 0.22), box(0.07, 0.45, 0.07, 0.08, 0.27, 0.22),
      box(0.05, 0.3, 0.05, 0, 0.58, 0.34, 0.5),
    ]),
    saddle: merge([box(0.3, 0.06, 0.3, 0, 0.78, 0.04)]),
    trousers: merge([box(0.07, 0.3, 0.09, -0.12, 0.8, -0.02), box(0.07, 0.3, 0.09, 0.12, 0.8, -0.02)]),
    coat: merge([box(0.22, 0.3, 0.15, 0, 1.0, 0.02), box(0.06, 0.26, 0.07, -0.14, 1.0, 0.02), box(0.06, 0.26, 0.07, 0.14, 1.0, 0.02)]),
    skin: merge([sph(0.085, 0, 1.25, 0.02, 12)]),
    hat: merge([cyl(0.09, 0.1, 0.17, 0, 1.38, 0.02, 12), box(0.03, 0.06, 0.24, 0, 1.47, 0.02)]),
    plume: merge([cyl(0.02, 0.025, 0.14, 0, 1.53, 0.07, 6)]),
    steel: merge([box(0.02, 0.48, 0.02, 0.17, 1.2, -0.1, 0.5)]),
  };
}

function gunParts() {
  return {
    base: merge([box(0.6, 0.04, 0.9, 0, 0.02, 0)]),
    carriage: merge([box(0.18, 0.12, 0.7, 0, 0.26, 0.15, -0.18)]),
    wheels: merge([cyl(0.23, 0.23, 0.05, -0.17, 0.25, 0, 14, 0, Math.PI / 2), cyl(0.23, 0.23, 0.05, 0.17, 0.25, 0, 14, 0, Math.PI / 2)]),
    barrel: merge([cyl(0.06, 0.085, 0.75, 0, 0.42, -0.15, 12, Math.PI / 2 - 0.06), sph(0.07, 0, 0.42, 0.22, 8)]),
  };
}

function treeParts() {
  return {
    trunk: merge([cyl(0.05, 0.07, 0.45, 0, 0.22, 0, 6)]),
    ball: merge([sph(0.34, 0, 0.75, 0, 9), sph(0.2, 0.12, 0.98, 0.05, 7)]),
    fir: merge([new THREE.ConeGeometry(0.33, 0.5, 9).translate(0, 0.55, 0), new THREE.ConeGeometry(0.26, 0.42, 9).translate(0, 0.8, 0), new THREE.ConeGeometry(0.17, 0.32, 9).translate(0, 1.03, 0)]),
    base: merge([cyl(0.14, 0.16, 0.04, 0, 0.02, 0, 10)]),
  };
}

/* ------------------------------------------------------------------ */
/* Textures peintes                                                    */
/* ------------------------------------------------------------------ */
function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return '#' + c.getHexString();
}

function paintBoard(scn, H) {
  const W = 2048;
  const Hh = Math.round((W * FULL_H) / FULL_W);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d');
  const k = W / FULL_W;
  const P = (x, z) => [(x + M) * k, (z + M) * k];
  const col = scn.ground;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  if (scn.naval) {
    g.fillStyle = '#1f4258'; g.fillRect(0, 0, W, Hh);
  } else {
    g.fillStyle = col.grass; g.fillRect(0, 0, W, Hh);
  }
  // marbrures
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * W, y = rnd() * Hh, r = 6 + rnd() * 40;
    g.fillStyle = rnd() < 0.5 ? 'rgba(40,50,20,0.06)' : 'rgba(240,230,170,0.05)';
    g.beginPath(); g.ellipse(x, y, r * 1.6, r, rnd() * 3, 0, 7); g.fill();
  }
  if (!scn.naval) {
    // parcelles cultivées
    for (let i = 0; i < 520; i++) {
      const x = rnd() * FULL_W - M, z = rnd() * FULL_H - M;
      if (inWoods(scn, x, z)) continue;
      let nearRiver = false;
      for (const r of scn.rivers) if (distToPolyline(x, z, r.pts) < 120) nearRiver = true;
      if (nearRiver) continue;
      const [px, py] = P(x, z);
      const w = (120 + rnd() * 260) * k, h = (90 + rnd() * 200) * k;
      g.save(); g.translate(px, py); g.rotate((rnd() - 0.5) * 0.7);
      const c = rnd() < 0.45 ? col.field : rnd() < 0.5 ? col.field2 : shade(col.grass, 0.85 + rnd() * 0.3);
      g.globalAlpha = 0.55 + rnd() * 0.35;
      g.fillStyle = c; g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = 'rgba(60,50,25,0.18)'; g.lineWidth = 1;
      if (rnd() < 0.7) for (let s = -w / 2; s < w / 2; s += 3) { g.beginPath(); g.moveTo(s, -h / 2); g.lineTo(s, h / 2); g.stroke(); }
      g.globalAlpha = 0.5; g.strokeStyle = shade(col.dark, 0.9); g.lineWidth = 1.6; g.strokeRect(-w / 2, -h / 2, w, h);
      g.restore();
    }
    g.globalAlpha = 1;
  } else {
    // terre ferme
    g.fillStyle = col.field;
    g.beginPath();
    scn.land.pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    const [ex] = P(MAP_W + M, 0);
    g.lineTo(ex, P(0, MAP_H + M)[1]); g.lineTo(ex, 0);
    g.closePath(); g.fill();
    for (let i = 0; i < 400; i++) {
      const x = 4200 + rnd() * 2200, z = rnd() * FULL_H - M;
      if (!isLand(scn, x, z)) continue;
      const [px, py] = P(x, z);
      g.fillStyle = rnd() < 0.5 ? 'rgba(110,120,60,0.35)' : 'rgba(200,180,120,0.3)';
      g.beginPath(); g.ellipse(px, py, 8 + rnd() * 20, 5 + rnd() * 12, rnd() * 3, 0, 7); g.fill();
    }
  }

  // relief : ombrage d'après la pente
  const sw = 512, sh = Math.round((sw * FULL_H) / FULL_W);
  const sc = document.createElement('canvas'); sc.width = sw; sc.height = sh;
  const sg = sc.getContext('2d');
  const img = sg.createImageData(sw, sh);
  const cell = FULL_W / sw;
  for (let j = 0; j < sh; j++) {
    for (let i = 0; i < sw; i++) {
      const x = i * cell - M, z = j * cell - M;
      const dx = H(x + cell, z) - H(x - cell, z), dz = H(x, z + cell) - H(x, z - cell);
      let l = 0.5 + (-dx * 0.7 - dz * 0.7) / (cell * 2) * 3.2;
      l = Math.max(0, Math.min(1, l));
      const o = (j * sw + i) * 4;
      const v = Math.round(l * 255);
      img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v; img.data[o + 3] = 255;
    }
  }
  sg.putImageData(img, 0, 0);
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = scn.naval ? 0.25 : 0.75;
  g.drawImage(sc, 0, 0, W, Hh);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;

  // bois
  for (const w of scn.woods) {
    for (let i = 0; i < 40; i++) {
      const a = rnd() * 6.28, r = rnd() * w.r;
      const [px, py] = P(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r);
      g.fillStyle = 'rgba(38,52,25,0.35)';
      g.beginPath(); g.arc(px, py, (30 + rnd() * 60) * k, 0, 7); g.fill();
    }
  }
  // étangs
  for (const p of scn.ponds) {
    const [px, py] = P(p.x, p.z);
    g.fillStyle = p.frozen ? '#c9dde3' : '#3f6b84';
    g.beginPath(); g.ellipse(px, py, p.r * k * 1.05, p.r * k * 0.8, 0.3, 0, 7); g.fill();
    g.strokeStyle = 'rgba(80,70,40,0.5)'; g.lineWidth = 2; g.stroke();
  }
  // rivières
  for (const r of scn.rivers) {
    for (const [wd, c] of [[r.width * 3.2, 'rgba(70,80,40,0.45)'], [r.width * 1.3, '#4b7590']]) {
      g.strokeStyle = c; g.lineWidth = wd * k; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); r.pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    }
  }
  // routes
  for (const pass of [[30, '#7c6a45'], [20, '#cbb487']]) {
    g.strokeStyle = pass[1]; g.lineWidth = pass[0] * k; g.lineCap = 'round';
    for (const r of roadList(scn)) {
      const [ax, ay] = P(r.ax, r.az), [bx, by] = P(r.bx, r.bz);
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
    }
  }
  // sols des villages
  for (const l of scn.landmarks) {
    if (!['village', 'farm', 'chateau', 'inn', 'chapel', 'mill'].includes(l.type)) continue;
    const [px, py] = P(l.x, l.z);
    g.fillStyle = 'rgba(120,95,60,0.35)';
    g.beginPath(); g.arc(px, py, (l.type === 'village' ? 170 : 90) * k, 0, 7); g.fill();
  }
  // givre
  if (col.frost) {
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(235,240,245,${0.08 + rnd() * 0.12 * col.frost * 2})`;
      g.fillRect(rnd() * W, rnd() * Hh, 1 + rnd() * 2, 1 + rnd() * 2);
    }
  }
  // hors du champ de bataille : teinte passée
  g.fillStyle = 'rgba(60,45,25,0.22)';
  const [x0, y0] = P(0, 0), [x1, y1] = P(MAP_W, MAP_H);
  g.fillRect(0, 0, W, y0); g.fillRect(0, y1, W, Hh - y1); g.fillRect(0, y0, x0, y1 - y0); g.fillRect(x1, y0, W - x1, y1 - y0);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function paintSky(kind, light) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d');
  const pal = {
    clear: ['#5e86b3', '#a9c3d6', '#efe1bf'],
    fog: ['#9aa2a4', '#c4c6c0', '#d9d6cc'],
    rain: ['#56606a', '#7f8a8f', '#a6aaa4'],
    overcast: ['#7b8791', '#a4adb0', '#cfcbbd'],
  }[kind] || ['#5e86b3', '#a9c3d6', '#efe1bf'];
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, pal[0]); gr.addColorStop(0.75, pal[1]); gr.addColorStop(1, pal[2]);
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = pal[2]; g.fillRect(0, 256, 1024, 256);
  let s = 3;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const n = kind === 'clear' ? 26 : 70;
  for (let i = 0; i < n; i++) {
    const x = r() * 1024, y = 60 + r() * 170, w = 40 + r() * 120;
    for (let j = 0; j < 7; j++) {
      g.fillStyle = kind === 'clear' ? 'rgba(255,250,240,0.18)' : kind === 'rain' ? 'rgba(70,75,80,0.2)' : 'rgba(225,225,220,0.16)';
      g.beginPath(); g.ellipse(x + (r() - 0.5) * w, y + (r() - 0.5) * 18, w * (0.3 + r() * 0.4), 9 + r() * 12, 0, 0, 7); g.fill();
    }
  }
  if (light < 1) { g.fillStyle = `rgba(15,20,40,${(1 - light) * 0.85})`; g.fillRect(0, 0, 1024, 512); }
  const t = new THREE.CanvasTexture(cv);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function flagCanvas(nation) {
  const cv = document.createElement('canvas');
  cv.width = 96; cv.height = 64;
  const g = cv.getContext('2d');
  const f = (NATIONS[nation] || NATIONS.fr).flag;
  const vstripes = (c) => c.forEach((cc, i) => { g.fillStyle = cc; g.fillRect((i * 96) / c.length, 0, 96 / c.length + 1, 64); });
  const hstripes = (c) => c.forEach((cc, i) => { g.fillStyle = cc; g.fillRect(0, (i * 64) / c.length, 96, 64 / c.length + 1); });
  switch (f) {
    case 'fr': vstripes(['#1d3f8f', '#f4f0e6', '#c6262e']); g.fillStyle = '#d6a72c'; g.beginPath(); g.arc(48, 30, 9, 0, 7); g.fill(); break;
    case 'gb':
      g.fillStyle = '#1e2c6b'; g.fillRect(0, 0, 96, 64);
      g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 0); g.lineTo(96, 64); g.moveTo(96, 0); g.lineTo(0, 64); g.stroke();
      g.strokeStyle = '#c4202a'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#fff'; g.fillRect(38, 0, 20, 64); g.fillRect(0, 22, 96, 20);
      g.fillStyle = '#c4202a'; g.fillRect(42, 0, 12, 64); g.fillRect(0, 26, 96, 12); break;
    case 'ru': g.fillStyle = '#f2efe4'; g.fillRect(0, 0, 96, 64); g.strokeStyle = '#2d6a3e'; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 0); g.lineTo(96, 64); g.moveTo(96, 0); g.lineTo(0, 64); g.stroke(); g.fillStyle = '#e0a52a'; g.beginPath(); g.arc(48, 32, 9, 0, 7); g.fill(); break;
    case 'at': g.fillStyle = '#e8c23a'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#1a1a1a'; g.beginPath(); g.ellipse(48, 32, 16, 20, 0, 0, 7); g.fill(); break;
    case 'pr': g.fillStyle = '#f2efe4'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#1a1a1a'; g.beginPath(); g.ellipse(48, 32, 14, 18, 0, 0, 7); g.fill(); g.fillRect(0, 0, 96, 6); g.fillRect(0, 58, 96, 6); break;
    case 'sx': hstripes(['#f2efe4', '#2d6a3e']); break;
    case 'nl': hstripes(['#b3262d', '#f2efe4', '#1e3b7a']); break;
    case 'es': hstripes(['#b3262d', '#e8c23a', '#e8c23a', '#b3262d']); break;
    default: vstripes(['#888', '#ccc']);
  }
  g.strokeStyle = '#c9a443'; g.lineWidth = 4; g.strokeRect(2, 2, 92, 60);
  return cv;
}

/* ------------------------------------------------------------------ */
/* Formations                                                          */
/* ------------------------------------------------------------------ */
function layout(type, formation, n, i) {
  const sp = FIG * 0.5;
  if (formation === 'rout') {
    const a = hashf(i * 3.7) * 6.28, r = hashf(i * 9.1) * FIG * 5;
    return [Math.cos(a) * r, Math.sin(a) * r, hashf(i) * 6.28];
  }
  if (type === 'art') {
    // canons en ligne ; servants derrière
    return [(i - (n - 1) / 2) * FIG * 1.8, 0, 0];
  }
  if (type === 'cav') {
    const cols = formation === 'column' ? 3 : Math.ceil(n / 2);
    const r = Math.floor(i / cols), c = i % cols;
    return [(c - (cols - 1) / 2) * FIG * 0.48, r * FIG * 0.95, 0];
  }
  if (formation === 'square') {
    const side = Math.max(2, Math.ceil(n / 4));
    const s = Math.floor(i / side), k = i % side;
    const L = side * sp;
    const t = -L / 2 + k * sp;
    const p = [[t, -L / 2, 0], [L / 2, t, Math.PI / 2], [-t, L / 2, Math.PI], [-L / 2, -t, -Math.PI / 2]][s % 4];
    return p;
  }
  const cols = formation === 'column' ? 4 : Math.ceil(n / 3);
  const r = Math.floor(i / cols), c = i % cols;
  return [(c - (cols - 1) / 2) * sp, r * sp * 1.15, 0];
}

/* ------------------------------------------------------------------ */
/* Le renderer                                                         */
/* ------------------------------------------------------------------ */
export class Diorama {
  constructor(canvas) {
    this.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.r = r;
    this.camera = new THREE.PerspectiveCamera(50, 1, 4, 40000);
    this.yaw = 0; this.pitch = -0.08; this.fov = 50; this.fovTarget = 50;
    this.time = 0;
    this.fxItems = [];
    this.selected = null;
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.r.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  load(scn, st) {
    this.scn = scn;
    this.scene = new THREE.Scene();
    const H = (this.H = makeHeightGrid(scn));
    const S = this.scene;

    // lumières
    this.hemi = new THREE.HemisphereLight(0xfff4dc, 0x4a4430, 0.9);
    S.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xfff1d6, 2.2));
    sun.castShadow = true;
    const mobile = Math.min(window.innerWidth, window.innerHeight) < 700;
    sun.shadow.mapSize.set(mobile ? 2048 : 4096, mobile ? 2048 : 4096);
    const sc = sun.shadow.camera;
    sc.left = -3300; sc.right = 3300; sc.top = 3300; sc.bottom = -3300; sc.near = 100; sc.far = 12000;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 2;
    sun.target.position.set(MAP_W / 2, 0, MAP_H / 2);
    S.add(sun); S.add(sun.target);

    // terrain
    const tex = paintBoard(scn, H);
    const geo = new THREE.PlaneGeometry(FULL_W, FULL_H, 280, Math.round((280 * FULL_H) / FULL_W));
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + MAP_W / 2, z = pos.getZ(i) + MAP_H / 2;
      pos.setXYZ(i, x, H(x, z), z);
      uv.setXY(i, (x + M) / FULL_W, 1 - (z + M) / FULL_H);
    }
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0 }));
    ground.receiveShadow = true;
    S.add(ground);

    this.mats = {
      gold: new THREE.MeshStandardMaterial({ color: 0xc9a043, metalness: 0.85, roughness: 0.3 }),
      wall: new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.6 }),
      roof: new THREE.MeshStandardMaterial({ color: 0xa2442d, roughness: 0.5 }),
      slate: new THREE.MeshStandardMaterial({ color: 0x4d5868, roughness: 0.45 }),
      stone: new THREE.MeshStandardMaterial({ color: 0xb7ae9c, roughness: 0.8 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.55 }),
      water: new THREE.MeshStandardMaterial({ color: 0x3f6d8a, roughness: 0.12, metalness: 0.2 }),
      ice: new THREE.MeshStandardMaterial({ color: 0xd4e6ec, roughness: 0.25, metalness: 0.1 }),
      lacquer: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.02 }),
      canvas: new THREE.MeshStandardMaterial({ color: 0xf0e6cf, roughness: 0.8 }),
      red: new THREE.MeshStandardMaterial({ color: 0xa8302c, roughness: 0.5 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.5 }),
    };

    this.buildWater(scn, H);
    this.buildFrame();
    this.buildTrees(scn, H);
    this.buildLandmarks(scn, H, st);
    this.buildUnits(st);
    this.buildSmoke();

    this.weatherKey = '';
    const hq = hqPos(st, st.viewSide || 'A');
    this.lookAtPoint(st, hqPos(st, st.viewSide === 'B' ? 'A' : 'B'));
  }

  buildWater(scn, H) {
    const S = this.scene;
    if (scn.naval) {
      const g = new THREE.PlaneGeometry(FULL_W + 20000, FULL_H + 20000, 160, 140);
      g.rotateX(-Math.PI / 2);
      g.translate(MAP_W / 2, 0, MAP_H / 2);
      this.sea = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x2c5a74, roughness: 0.25, metalness: 0.15, flatShading: true }));
      this.sea.receiveShadow = true;
      this.seaBase = Float32Array.from(g.attributes.position.array);
      S.add(this.sea);
      return;
    }
    for (const r of scn.rivers) {
      const pts = [];
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 30);
        for (let k = 0; k < n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      }
      pts.push(r.pts[r.pts.length - 1]);
      const verts = [], idx = [];
      const w = r.width * 1.0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
        let dx = q[0] - o[0], dz = q[1] - o[1];
        const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
        const y = H(p[0], p[1]) + 1.6;
        verts.push(p[0] - dz * w, y, p[1] + dx * w, p[0] + dz * w, y, p[1] - dx * w);
        if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, this.mats.water);
      m.material.side = THREE.DoubleSide;
      m.receiveShadow = true;
      S.add(m);
    }
    for (const p of scn.ponds) {
      const g = new THREE.CircleGeometry(p.r, 40);
      g.rotateX(-Math.PI / 2);
      g.scale(1.05, 1, 0.8);
      const y = H(p.x + p.r * 1.1, p.z) - 1.5;
      g.translate(p.x, Math.max(y, H(p.x, p.z) + 1), p.z);
      const m = new THREE.Mesh(g, p.frozen ? this.mats.ice : this.mats.water);
      m.receiveShadow = true;
      S.add(m);
    }
  }

  buildFrame() {
    // cadre doré baroque autour du diorama
    const S = this.scene, gm = this.mats.gold;
    const x0 = -M + 40, x1 = MAP_W + M - 40, z0 = -M + 40, z1 = MAP_H + M - 40;
    const y = this.scn.naval ? -112 : -40;
    const parts = [];
    const bar = (len, x, z, rot) => { const g = new THREE.BoxGeometry(len, 90, 120); g.rotateY(rot); g.translate(x, y + 45, z); parts.push(g); const g2 = new THREE.CylinderGeometry(38, 38, len, 10); g2.rotateZ(Math.PI / 2); g2.rotateY(rot); g2.translate(x, y + 100, z); parts.push(g2); };
    bar(x1 - x0, (x0 + x1) / 2, z0, 0); bar(x1 - x0, (x0 + x1) / 2, z1, 0);
    bar(z1 - z0, x0, (z0 + z1) / 2, Math.PI / 2); bar(z1 - z0, x1, (z0 + z1) / 2, Math.PI / 2);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
      parts.push(new THREE.SphereGeometry(60, 14, 10).translate(x, y + 120, z));
      parts.push(new THREE.TorusGeometry(80, 22, 10, 24).rotateX(Math.PI / 2).translate(x, y + 92, z));
    }
    // rinceaux le long du cadre
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      for (const [x, z] of [[x0 + (x1 - x0) * t, z0], [x0 + (x1 - x0) * t, z1], [x0, z0 + (z1 - z0) * t], [x1, z0 + (z1 - z0) * t]]) {
        parts.push(new THREE.SphereGeometry(16, 8, 6).translate(x, y + 146, z));
      }
    }
    const m = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), gm);
    S.add(m);
  }

  buildTrees(scn, H) {
    const list = [];
    let s = 11;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (const w of scn.woods) {
      const n = Math.round((w.r * w.r) / 2300);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.28, d = Math.sqrt(r()) * w.r;
        list.push([w.x + Math.cos(a) * d, w.z + Math.sin(a) * d, 1.4 + r() * 0.8, r() < 0.4]);
      }
    }
    if (!scn.naval) {
      for (const rd of roadList(scn)) {
        const L = Math.hypot(rd.bx - rd.ax, rd.bz - rd.az);
        const nx = -(rd.bz - rd.az) / L, nz = (rd.bx - rd.ax) / L;
        for (let d = 150; d < L - 150; d += 70) {
          if (r() < 0.4) continue;
          const side = r() < 0.5 ? -1 : 1;
          const x = rd.ax + ((rd.bx - rd.ax) * d) / L + nx * 26 * side, z = rd.az + ((rd.bz - rd.az) * d) / L + nz * 26 * side;
          list.push([x, z, 1.2 + r() * 0.5, false]);
        }
      }
      for (let i = 0; i < 260; i++) {
        const x = r() * FULL_W - M, z = r() * FULL_H - M;
        let wet = false;
        for (const rv of scn.rivers) if (distToPolyline(x, z, rv.pts) < 60) wet = true;
        if (!wet) list.push([x, z, 1.2 + r() * 0.8, r() < 0.3]);
      }
    } else {
      for (let i = 0; i < 300; i++) {
        const x = 4300 + r() * 2000, z = r() * FULL_H - M;
        if (isLand(scn, x - 60, z)) list.push([x, z, 1.1 + r() * 0.6, r() < 0.5]);
      }
    }
    // dégager la vue depuis les tentes
    const hqs = Object.values(scn.sides).map((sd) => landmarksById(scn)[sd.hq]);
    for (let i = list.length - 1; i >= 0; i--) {
      if (hqs.some((h) => Math.hypot(h.x - list[i][0], h.z - list[i][1]) < 480)) list.splice(i, 1);
    }
    const P = treeParts();
    const scale = 20;
    const mk = (geo, color, count) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.38 }), Math.max(1, count));
      m.castShadow = true; m.receiveShadow = true; m.count = 0;
      this.scene.add(m);
      return m;
    };
    const trunk = mk(P.trunk, 0x6b4a2b, list.length), base = mk(P.base, 0x3f5a2a, list.length);
    const balls = list.filter((t) => !t[3]).length;
    const ball = mk(P.ball, 0x4f7a34, balls), fir = mk(P.fir, 0x2f5a35, list.length - balls);
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const col = new THREE.Color();
    let ib = 0, iff = 0;
    list.forEach((t, i) => {
      const [x, z, k, isFir] = t;
      v.set(x, H(x, z), z); q.setFromEuler(new THREE.Euler(0, hashf(i) * 6, 0)); sc.setScalar(scale * k);
      mat.compose(v, q, sc);
      trunk.setMatrixAt(i, mat); base.setMatrixAt(i, mat);
      if (isFir) { fir.setMatrixAt(iff, mat); iff++; }
      else { ball.setMatrixAt(ib, mat); col.setHSL(0.24 + hashf(i * 3) * 0.06, 0.45, 0.32 + hashf(i * 7) * 0.1); ball.setColorAt(ib, col); ib++; }
    });
    trunk.count = base.count = list.length; ball.count = ib; fir.count = iff;
  }

  house(parent, x, z, rot, w = 26, d = 16, hgt = 12, roofMat) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, d), this.mats.wall);
    body.position.y = hgt / 2;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.62, d * 0.62, w + 2, 3, 1), roofMat || this.mats.roof);
    roof.rotation.z = Math.PI / 2; roof.rotation.x = Math.PI / 6;
    roof.position.y = hgt + d * 0.28;
    roof.scale.set(1, 1, 0.9);
    const door = new THREE.Mesh(new THREE.BoxGeometry(4, 6, 0.6), this.mats.wood);
    door.position.set(0, 3, d / 2 + 0.2);
    g.add(body, roof, door);
    g.position.set(x, this.H(x, z) - 0.5, z);
    g.rotation.y = rot;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    parent.add(g);
    return g;
  }

  steeple(parent, x, z, rot, big = true) {
    const g = new THREE.Group();
    const nave = new THREE.Mesh(new THREE.BoxGeometry(18, 14, 36), this.mats.stone);
    nave.position.y = 7;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 38, 3), this.mats.slate);
    roof.rotation.x = Math.PI / 2; roof.rotation.z = Math.PI; roof.position.y = 19;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(11, big ? 30 : 20, 11), this.mats.stone);
    tower.position.set(0, big ? 15 : 10, -20);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(8, big ? 22 : 14, 8), this.mats.slate);
    spire.position.set(0, (big ? 30 : 20) + (big ? 11 : 7), -20);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 6), this.mats.gold);
    ball.position.set(0, (big ? 52 : 34) + 1.5, -20);
    g.add(nave, roof, tower, spire, ball);
    g.position.set(x, this.H(x, z) - 0.5, z);
    g.rotation.y = rot;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    parent.add(g);
  }

  buildLandmarks(scn, H, st) {
    const S = this.scene;
    const grp = new THREE.Group();
    S.add(grp);
    this.landmarkAnchors = [];
    this.mills = [];
    const rot = (l) => hashf(l.x + l.z) * 6.28;
    for (const l of scn.landmarks) {
      const a = rot(l);
      let top = 30;
      switch (l.type) {
        case 'village': {
          for (let i = 0; i < 9; i++) {
            const ang = i * 0.7 + a, d = 40 + (i % 3) * 45 + hashf(i + l.x) * 25;
            this.house(grp, l.x + Math.cos(ang) * d, l.z + Math.sin(ang) * d, ang + Math.PI / 2, 22 + hashf(i) * 10, 14 + hashf(i * 2) * 4, 10 + hashf(i * 5) * 4);
          }
          this.steeple(grp, l.x, l.z, a);
          top = 58; break;
        }
        case 'farm': {
          const d = 34;
          this.house(grp, l.x, l.z - d, a, 40, 16, 13);
          this.house(grp, l.x - d, l.z, a + Math.PI / 2, 34, 14, 11);
          this.house(grp, l.x + d, l.z, a + Math.PI / 2, 30, 14, 10);
          const wall = new THREE.Mesh(new THREE.BoxGeometry(80, 5, 2.5), this.mats.wall);
          wall.position.set(l.x, H(l.x, l.z + d) + 2.5, l.z + d); wall.castShadow = true; grp.add(wall);
          top = 30; break;
        }
        case 'inn': {
          this.house(grp, l.x, l.z, a, 34, 18, 14);
          this.house(grp, l.x + 30, l.z + 20, a + 1.2, 20, 12, 9);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 18, 6), this.mats.wood);
          pole.position.set(l.x - 22, H(l.x - 22, l.z) + 9, l.z + 14); grp.add(pole);
          const sign = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 0.6), this.mats.gold);
          sign.position.set(l.x - 22, H(l.x - 22, l.z) + 15, l.z + 18); grp.add(sign);
          top = 30; break;
        }
        case 'chateau': {
          const g = new THREE.Group();
          const body = new THREE.Mesh(new THREE.BoxGeometry(60, 20, 34), this.mats.wall); body.position.y = 10;
          const roof = new THREE.Mesh(new THREE.CylinderGeometry(21, 21, 62, 3), this.mats.slate); roof.rotation.z = Math.PI / 2; roof.rotation.x = Math.PI / 6; roof.position.y = 26;
          g.add(body, roof);
          for (const [tx, tz] of [[-32, -18], [32, -18], [-32, 18], [32, 18]]) {
            const t = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 28, 12), this.mats.wall); t.position.set(tx, 14, tz);
            const c = new THREE.Mesh(new THREE.ConeGeometry(9, 16, 12), this.mats.slate); c.position.set(tx, 36, tz);
            g.add(t, c);
          }
          g.position.set(l.x, H(l.x, l.z) - 0.5, l.z); g.rotation.y = a;
          g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
          grp.add(g);
          this.house(grp, l.x + 70, l.z + 30, a, 30, 14, 10);
          top = 50; break;
        }
        case 'chapel': this.steeple(grp, l.x, l.z, a, false); top = 40; break;
        case 'mill': {
          const g = new THREE.Group();
          const t = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 26, 14), this.mats.wall); t.position.y = 13;
          const c = new THREE.Mesh(new THREE.ConeGeometry(10, 10, 14), this.mats.roof); c.position.y = 31;
          const hub = new THREE.Group(); hub.position.set(0, 24, -11);
          for (let i = 0; i < 4; i++) {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(5, 26, 0.8), this.mats.canvas);
            blade.position.y = 13; const arm = new THREE.Group(); arm.add(blade); arm.rotation.z = (i * Math.PI) / 2; hub.add(arm);
          }
          g.add(t, c, hub);
          g.position.set(l.x, H(l.x, l.z) - 0.5, l.z); g.rotation.y = a;
          g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
          grp.add(g);
          this.mills.push(hub);
          top = 45; break;
        }
        case 'bridge': {
          // orientation : perpendiculaire à la rivière
          let best = null, bd = Infinity;
          for (const r of scn.rivers) for (let i = 0; i < r.pts.length - 1; i++) {
            const mx = (r.pts[i][0] + r.pts[i + 1][0]) / 2, mz = (r.pts[i][1] + r.pts[i + 1][1]) / 2;
            const d = Math.hypot(mx - l.x, mz - l.z);
            if (d < bd) { bd = d; best = [r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]]; }
          }
          const ang = best ? Math.atan2(best[0], best[1]) : 0;
          const g = new THREE.Group();
          const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 3, 90), this.mats.stone); deck.position.y = 8;
          const archL = new THREE.Mesh(new THREE.TorusGeometry(14, 3, 8, 16, Math.PI), this.mats.stone); archL.rotation.y = Math.PI / 2; archL.position.set(0, -4, 0);
          const p1 = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 90), this.mats.stone); p1.position.set(7, 11, 0);
          const p2 = p1.clone(); p2.position.x = -7;
          g.add(deck, archL, p1, p2);
          g.position.set(l.x, H(l.x, l.z + 60) * 0.5 + H(l.x, l.z - 60) * 0.5, l.z);
          g.rotation.y = ang + Math.PI / 2;
          g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
          grp.add(g);
          top = 25; break;
        }
        case 'calvary': {
          const g = new THREE.Group();
          const ped = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 8), this.mats.stone); ped.position.y = 3;
          const v = new THREE.Mesh(new THREE.BoxGeometry(2, 26, 2), this.mats.wood); v.position.y = 19;
          const hh = new THREE.Mesh(new THREE.BoxGeometry(12, 2, 2), this.mats.wood); hh.position.y = 26;
          g.add(ped, v, hh);
          g.position.set(l.x, H(l.x, l.z), l.z); g.rotation.y = a;
          g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
          grp.add(g);
          top = 36; break;
        }
        case 'tower': {
          const t = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 34, 14), this.mats.stone);
          t.position.set(l.x, H(l.x, l.z) + 17, l.z); t.castShadow = true; grp.add(t);
          const c = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 4, 14), this.mats.stone);
          c.position.set(l.x, H(l.x, l.z) + 36, l.z); grp.add(c);
          top = 46; break;
        }
        case 'buoy': {
          const g = new THREE.Group();
          const b = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 8), this.mats.red); b.position.y = 1;
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 16, 6), this.mats.wood); p.position.y = 9;
          const f = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4, 7), this.mats.canvas); f.position.set(0, 15, 3.5);
          g.add(b, p, f); g.position.set(l.x, 0, l.z);
          grp.add(g);
          this.buoys = this.buoys || []; this.buoys.push(g);
          top = 18; break;
        }
        case 'hill': case 'wood': case 'pond': default: {
          // poteau indicateur peint
          const g = new THREE.Group();
          const p = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.2, 24, 8), this.mats.wood); p.position.y = 12;
          const sgn = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 1), this.mats.canvas); sgn.position.set(5, 20, 0);
          g.add(p, sgn); g.position.set(l.x, H(l.x, l.z), l.z); g.rotation.y = a;
          g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
          grp.add(g);
          top = 30;
        }
      }
      this.landmarkAnchors.push({ id: l.id, l, pos: new THREE.Vector3(l.x, H(l.x, l.z) + top, l.z) });
    }
    // tentes des quartiers généraux
    for (const side of ['A', 'B']) {
      if (st.sides[side].hqUnit) continue;
      const hq = hqPos(st, side);
      const nat = scn.sides[side].nation;
      const g = new THREE.Group();
      const tent = new THREE.Mesh(new THREE.ConeGeometry(16, 20, 12), new THREE.MeshStandardMaterial({ color: side === 'A' ? 0xeee4cc : 0xe6dcc6, roughness: 0.7 }));
      tent.position.y = 10;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(15.5, 16.5, 3, 12, 1, true), new THREE.MeshStandardMaterial({ color: new THREE.Color(NATIONS[nat].coat), roughness: 0.6 }));
      band.position.y = 1.5;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 34, 6), this.mats.wood); pole.position.y = 17;
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(flagCanvas(nat)), side: THREE.DoubleSide, roughness: 0.7 }));
      flag.material.map.colorSpace = THREE.SRGBColorSpace;
      flag.position.set(7, 29, 0);
      g.add(tent, band, pole, flag);
      g.position.set(hq.x + 30, H(hq.x + 30, hq.z + 40), hq.z + 40);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      grp.add(g);
    }
  }

  /* ---------------------------- troupes ---------------------------- */
  buildUnits(st) {
    const S = this.scene;
    const mkPool = (parts, cap, fixed = {}) => {
      const pool = {};
      for (const [role, geo] of Object.entries(parts)) {
        const mat = this.mats.lacquer.clone();
        if (role === 'steel') { mat.metalness = 0.9; mat.roughness = 0.25; mat.color.set(0xd8d8de); }
        if (role === 'base') { mat.roughness = 0.55; }
        const m = new THREE.InstancedMesh(geo, mat, cap);
        m.castShadow = role !== 'base'; m.receiveShadow = true;
        m.frustumCulled = false;
        m.count = cap;
        if (fixed[role] !== undefined) mat.color.set(fixed[role]);
        else m.setColorAt(0, new THREE.Color(1, 1, 1));
        const zero = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < cap; i++) m.setMatrixAt(i, zero);
        S.add(m);
        pool[role] = m;
      }
      return pool;
    };
    this.unitViews = [];
    let infCap = 0, cavCap = 0, gunCap = 0;
    for (const u of st.units) {
      const T = TYPES[u.type];
      if (u.type === 'inf') infCap += T.figures + 1;
      if (u.type === 'cav') cavCap += T.figures;
      if (u.type === 'art') { gunCap += T.figures; infCap += T.figures * 2; }
    }
    cavCap += 40; // estafettes
    this.pools = {
      inf: mkPool(soldierParts(), infCap + 1, { base: 0x48613a, wood: 0x6b4a2b, belts: 0xf4f1e8, skin: 0xf0c9a5, cheeks: 0xd9534f, boots: 0x161414 }),
      cav: mkPool(riderParts(), cavCap + 1, { base: 0x48613a, skin: 0xf0c9a5 }),
      gun: mkPool(gunParts(), gunCap + 1, { base: 0x48613a, wheels: 0x5b3d22 }),
    };
    let ii = 0, ic = 0, ig = 0;
    const col = new THREE.Color();
    const setC = (pool, role, i, hex) => { col.set(hex); pool[role].setColorAt(i, col); };
    for (const u of st.units) {
      const nat = NATIONS[u.nation] || NATIONS.fr;
      const v = { id: u.id, type: u.type, x: u.x, z: u.z, heading: u.heading, figs: [], flag: null, shown: false, phase: hashf(u.x) * 10 };
      const T = TYPES[u.type];
      if (u.type === 'inf') {
        for (let k = 0; k < T.figures + 1; k++) {
          const i = ii++;
          const P = this.pools.inf;
          setC(P, 'coat', i, nat.coat); setC(P, 'trousers', i, nat.trousers); setC(P, 'facing', i, nat.facing);
          setC(P, 'hat', i, u.quality > 1.2 && u.nation === 'fr' ? '#2a2018' : nat.hat); setC(P, 'plume', i, nat.plume);
          v.figs.push({ pool: 'inf', i, lx: 0, lz: 0, rot: 0, bearer: k === 0 });
        }
      } else if (u.type === 'cav') {
        const heavy = /cuirass|lourde|garde|chevalier/i.test(u.name);
        for (let k = 0; k < T.figures; k++) {
          const i = ic++;
          const P = this.pools.cav;
          setC(P, 'coat', i, heavy && u.nation === 'fr' ? '#2c3e7a' : nat.coat); setC(P, 'trousers', i, nat.trousers);
          setC(P, 'saddle', i, nat.facing); setC(P, 'hat', i, heavy ? '#c9ccd2' : nat.hat); setC(P, 'plume', i, heavy ? '#1a1a1a' : nat.plume);
          setC(P, 'horse', i, ['#5a3a22', '#2b1f17', '#7a5233', '#3d2a1c'][(k + u.id.length) % 4]);
          setC(P, 'steel', i, '#d8d8de');
          v.figs.push({ pool: 'cav', i, lx: 0, lz: 0, rot: 0 });
        }
      } else if (u.type === 'art') {
        for (let k = 0; k < T.figures; k++) {
          const i = ig++;
          const P = this.pools.gun;
          setC(P, 'carriage', i, u.nation === 'fr' ? '#4d5a3a' : u.nation === 'gb' ? '#5e6a78' : '#6d5a3a');
          setC(P, 'barrel', i, u.nation === 'fr' || u.nation === 'gb' ? '#b48a3c' : '#2b2b2b');
          v.figs.push({ pool: 'gun', i, lx: 0, lz: 0, rot: 0 });
          for (let c = 0; c < 2; c++) {
            const j = ii++;
            const Q = this.pools.inf;
            setC(Q, 'coat', j, nat.coat); setC(Q, 'trousers', j, nat.trousers); setC(Q, 'facing', j, nat.facing);
            setC(Q, 'hat', j, nat.hat); setC(Q, 'plume', j, nat.plume);
            v.figs.push({ pool: 'inf', i: j, lx: 0, lz: 0, rot: 0, crew: k, side: c });
          }
        }
      } else {
        v.ships = [];
        for (let k = 0; k < T.figures; k++) v.ships.push(this.makeShip(u, nat, u.type === 'frigate'));
      }
      if (u.type === 'inf' || u.type === 'cav') {
        const tex = new THREE.CanvasTexture(flagCanvas(u.nation));
        tex.colorSpace = THREE.SRGBColorSpace;
        const fg = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, FIG * 1.9, 6), this.mats.wood);
        pole.position.y = FIG * 0.95;
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(FIG * 0.75, FIG * 0.5, 6, 1), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.6 }));
        cloth.position.set(FIG * 0.38, FIG * 1.6, 0);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), this.mats.gold);
        tip.position.y = FIG * 1.92;
        fg.add(pole, cloth, tip);
        fg.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        fg.visible = false;
        S.add(fg);
        v.flag = fg; v.cloth = cloth; v.clothBase = Float32Array.from(cloth.geometry.attributes.position.array);
      }
      this.unitViews.push(v);
    }
    for (const P of Object.values(this.pools)) for (const m of Object.values(P)) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    this.courierStart = ic;
    this.courierCap = cavCap - ic;
    this.mat4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v3 = new THREE.Vector3(); this.s3 = new THREE.Vector3(); this.eul = new THREE.Euler();
  }

  makeShip(u, nat, frigate) {
    const g = new THREE.Group();
    const L = frigate ? 44 : 58, W = frigate ? 11 : 15;
    const hullGeo = new THREE.BoxGeometry(W, 12, L, 1, 1, 4);
    const p = hullGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), y = p.getY(i);
      const t = (z + L / 2) / L; // 0 proue, 1 poupe
      let sx = 1;
      if (t < 0.25) sx = 0.25 + 0.75 * (t / 0.25);
      if (y < 0) sx *= 0.65;
      p.setX(i, p.getX(i) * sx);
      if (t > 0.85 && y > 0) p.setY(i, y + 4);
    }
    hullGeo.computeVertexNormals();
    const hull = new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({ color: 0x1f1a17, roughness: 0.4 }));
    hull.position.y = 3;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 2.2, L * 0.7), new THREE.MeshStandardMaterial({ color: nat.flag === 'gb' ? 0xd6a83a : nat.flag === 'es' ? 0xa8302c : 0xc59a3a, roughness: 0.4 }));
    stripe.position.set(0, 5, L * 0.1);
    g.add(hull, stripe);
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xf2ead6, roughness: 0.75, side: THREE.DoubleSide });
    const masts = frigate ? [-0.15, 0.15] : [-0.25, 0.02, 0.27];
    const sails = [];
    masts.forEach((mz, k) => {
      const hgt = (frigate ? 36 : 48) * (k === 1 || frigate ? 1 : 0.88);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, hgt, 6), this.mats.wood);
      mast.position.set(0, 8 + hgt / 2, mz * L);
      g.add(mast);
      for (let s = 0; s < 3; s++) {
        const sw = W * (1.5 - s * 0.3), sh = hgt * 0.24;
        const sg = new THREE.PlaneGeometry(sw, sh, 4, 2);
        const sp = sg.attributes.position;
        for (let i = 0; i < sp.count; i++) sp.setZ(i, -Math.cos((sp.getX(i) / sw) * Math.PI) * 2.2);
        sg.computeVertexNormals();
        const sail = new THREE.Mesh(sg, sailMat);
        sail.position.set(0, 12 + s * hgt * 0.29 + sh / 2, mz * L - 1);
        g.add(sail); sails.push(sail);
      }
    });
    const tex = new THREE.CanvasTexture(flagCanvas(u.nation));
    tex.colorSpace = THREE.SRGBColorSpace;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide }));
    flag.rotation.y = Math.PI / 2;
    flag.position.set(0, 20, L / 2 + 5);
    g.add(flag);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.visible = false;
    g.userData.sails = sails;
    this.scene.add(g);
    return g;
  }

  buildSmoke() {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 1, transparent: true, opacity: 0.82, flatShading: false, depthWrite: false });
    this.smokeMesh = new THREE.InstancedMesh(g, mat, 900);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.count = 0;
    this.scene.add(this.smokeMesh);
    const fm = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.95 });
    this.flashMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), fm, 200);
    this.flashMesh.frustumCulled = false; this.flashMesh.count = 0;
    this.scene.add(this.flashMesh);
    this.puffs = [];
    this.flashes = [];
  }

  /* --------------------------- caméra --------------------------- */
  placeCamera(st, side) {
    const scn = this.scn;
    const hq = hqPos(st, side);
    const eye = scn.naval ? 38 : EYE_HEIGHT;
    const back = this.H(hq.x, hq.z) + eye;
    this.camPos = new THREE.Vector3(hq.x, Math.max(back, 8), hq.z);
  }

  lookAtPoint(st, p) {
    if (!this.camPos) this.placeCamera(st, st.viewSide || 'A');
    const dx = p.x - this.camPos.x, dz = p.z - this.camPos.z;
    this.yaw = Math.atan2(-dx, -dz);
    const d = Math.hypot(dx, dz);
    this.pitch = Math.atan2(this.H(p.x, p.z) - this.camPos.y, d);
  }

  addLook(dyaw, dpitch) {
    this.yaw += dyaw;
    this.pitch = Math.max(-1.2, Math.min(0.5, this.pitch + dpitch));
  }

  setFov(f) { this.fovTarget = Math.max(4, Math.min(60, f)); }

  spyglassAmount() { return Math.max(0, Math.min(1, (45 - this.fov) / 30)); }

  /* --------------------------- mise à jour --------------------------- */
  sync(st, side, dtReal, fx = []) {
    const scn = this.scn;
    this.time += dtReal;
    this.st = st;
    this.side = side;
    this.placeCamera(st, side);
    this.fov += (this.fovTarget - this.fov) * Math.min(1, dtReal * 7);
    const cam = this.camera;
    cam.fov = this.fov; cam.updateProjectionMatrix();
    cam.position.copy(this.camPos);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    this.updateEnvironment(st);

    const spy = this.fov < 30;
    // visibilité (recalculée quelques fois par seconde)
    this.visT = (this.visT || 0) - dtReal;
    if (this.visT <= 0 || !this.visibleIds || this.visKey !== side + spy) {
      this.visT = 0.2; this.visKey = side + spy;
      this.visibleIds = new Set();
      for (const u of st.units) {
        if (u.status === 'reserve') continue;
        if (visibleFromHQ(st, side, u.x, u.z, spy)) this.visibleIds.add(u.id);
      }
    }
    this.updateUnits(st, dtReal);
    this.updateCouriers(st, side, spy, dtReal);
    this.updateSmoke(st, dtReal, fx);
    for (const m of this.mills) m.rotation.z += dtReal * 0.6;
    if (this.sea) this.updateSea();
    if (this.buoys) for (const b of this.buoys) { b.position.y = Math.sin(this.time + b.position.x) * 1.2; }
  }

  updateEnvironment(st) {
    const scn = this.scn;
    const w = weatherAt(scn, st.time);
    const light = daylight(scn, st.time);
    const key = w.kind + ':' + Math.round(light * 10);
    if (key !== this.weatherKey) {
      this.weatherKey = key;
      if (this.scene.background && this.scene.background.dispose) this.scene.background.dispose();
      this.scene.background = paintSky(w.kind, light);
      const fogCol = { clear: 0xd9cfb4, fog: 0xc9c9c0, rain: 0x8e9696, overcast: 0xb3b5ad }[w.kind] || 0xd9cfb4;
      const c = new THREE.Color(fogCol).multiplyScalar(0.35 + 0.65 * light);
      this.scene.fog = new THREE.FogExp2(c, 1);
    }
    const range = Math.max(250, viewRange(st, true));
    this.scene.fog.density = 1.55 / range;
    // soleil
    const dayT = (st.time - scn.sunrise) / (scn.sunset - scn.sunrise);
    const az = Math.PI * (0.15 + dayT * 0.7);
    const el = Math.max(0.05, Math.sin(Math.max(0, Math.min(1, dayT)) * Math.PI)) * (scn.id === 'waterloo' ? 1.0 : 0.6);
    this.sun.position.set(MAP_W / 2 - Math.cos(az) * 5000, 900 + el * 5000, MAP_H / 2 + 2600 - Math.sin(az) * 1500);
    const clouds = w.kind === 'clear' ? 1 : w.kind === 'fog' ? 0.35 : 0.45;
    this.sun.intensity = 2.4 * light * clouds + 0.05;
    this.sun.color.setHSL(0.1, 0.5, 0.5 + 0.4 * Math.min(1, el * 2));
    this.hemi.intensity = 0.35 + 0.75 * light;
    this.r.toneMappingExposure = 0.75 + 0.35 * light;
  }

  updateUnits(st, dt) {
    const H = this.H;
    const { mat4, q, v3, s3, eul } = this;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const lerp = Math.min(1, dt * 6);
    const t = this.time;
    const dirty = new Set();
    for (const v of this.unitViews) {
      const u = st.units.find((x) => x.id === v.id);
      const vis = this.visibleIds.has(u.id) || ((u.status === 'destroyed' || u.status === 'captured') && v.shown);
      if (!v.init || Math.hypot(v.x - u.x, v.z - u.z) > 400) { v.x = u.x; v.z = u.z; v.heading = u.heading; v.init = true; }
      v.x += (u.x - v.x) * lerp; v.z += (u.z - v.z) * lerp;
      let dh = u.heading - v.heading; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      v.heading += dh * lerp * 0.6;
      v.shown = vis;
      const T = TYPES[u.type];
      const dead = u.status === 'destroyed' || u.status === 'captured';
      if (v.ships) {
        const n = Math.max(1, Math.ceil(v.ships.length * (u.men / u.maxMen) - 0.1));
        v.ships.forEach((g, k) => {
          g.visible = vis && (k < n || dead);
          if (!g.visible) return;
          const aboard = st.sides[this.side].hqUnit === u.id && k === Math.floor((v.ships.length - 1) / 2);
          if (aboard) { g.visible = false; return; }
          const off = (k - (v.ships.length - 1) / 2) * 90;
          const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
          const x = v.x + (u.formation === 'column' ? sh * off : ch * off);
          const z = v.z + (u.formation === 'column' ? -ch * off : sh * off);
          g.position.set(x, Math.sin(t * 0.9 + k + v.phase) * 1.2 - (dead ? 3 : 0), z);
          g.rotation.set(Math.sin(t * 0.7 + k) * 0.03, -v.heading + Math.PI, Math.sin(t * 0.8 + v.phase + k) * 0.05 + (dead ? 0.18 : 0));
          for (const s of g.userData.sails) s.visible = !dead;
        });
        continue;
      }
      // nombre de figurines selon l'effectif
      const nMain = u.type === 'art' ? T.figures : T.figures;
      let alive = Math.max(1, Math.round(nMain * (u.men / u.maxMen)));
      if (dead) alive = Math.max(2, Math.round(nMain * 0.3));
      const moving = u.moving && !dead;
      const form = u.formation;
      let mainIdx = 0;
      for (const f of v.figs) {
        const P = this.pools[f.pool];
        let show = vis;
        let lx, lz, rot = 0, fallen = false;
        if (f.pool === 'gun' || (u.type !== 'art' && !f.bearer)) {
          const k = u.type === 'inf' ? mainIdx + 1 : mainIdx;
          if (mainIdx >= alive) { show = show && dead && mainIdx < alive + 3; fallen = true; }
          const L = layout(u.type, dead ? 'rout' : form, u.type === 'inf' ? alive : alive, mainIdx);
          lx = L[0]; lz = L[1] + (u.type === 'inf' ? FIG * 0.55 : 0); rot = L[2];
          if (dead) fallen = true;
          mainIdx++;
        } else if (f.bearer) {
          lx = 0; lz = form === 'square' ? 0 : -FIG * 0.1; rot = 0;
          if (dead) show = false;
        } else {
          // servants d'artillerie
          const g = v.figs.find((x) => x.pool === 'gun' && x === v.figs[v.figs.indexOf(f) - 1 - f.side]) || null;
          const gi = f.crew;
          if (gi >= alive) show = show && dead;
          const L = layout('art', form, T.figures, gi);
          lx = L[0] + (f.side ? FIG * 0.45 : -FIG * 0.45); lz = FIG * 0.75; rot = 0;
          if (u.status === 'routed' || dead) { const R = layout('inf', 'rout', 8, gi * 2 + f.side); lx = R[0]; lz = R[1]; rot = R[2]; fallen = dead; }
        }
        if (!show) { if (f.vis !== false) { for (const m of Object.values(P)) m.setMatrixAt(f.i, zero); f.vis = false; dirty.add(f.pool); } continue; }
        // interpolation des positions locales
        if (f.lx === undefined || !f.vis) { f.lx = lx; f.lz = lz; f.rot = rot; }
        const kk = Math.min(1, dt * 2.5);
        f.lx += (lx - f.lx) * kk; f.lz += (lz - f.lz) * kk; f.rot += (rot - f.rot) * kk;
        const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
        // local : x à droite, z vers l'arrière ; heading 0 = nord (-z)
        const wx = v.x + f.lx * ch - f.lz * sh;
        const wz = v.z + f.lx * sh + f.lz * ch;
        const bob = moving ? Math.abs(Math.sin(t * 9 + f.i * 0.7)) * FIG * 0.06 : 0;
        const sway = moving ? Math.sin(t * 9 + f.i * 0.7) * 0.08 : 0;
        const y = H(wx, wz) + bob;
        eul.set(fallen ? -Math.PI / 2 : 0, -v.heading - f.rot, sway, 'YXZ');
        if (fallen) eul.set(-Math.PI / 2 + 0.1, -v.heading - f.rot, 0, 'YXZ');
        q.setFromEuler(eul);
        v3.set(wx, y + (fallen ? FIG * 0.12 : 0), wz);
        s3.setScalar(f.pool === 'gun' ? FIG * 1.1 : FIG);
        mat4.compose(v3, q, s3);
        for (const m of Object.values(P)) m.setMatrixAt(f.i, mat4);
        f.vis = true;
        dirty.add(f.pool);
      }
      if (v.flag) {
        const bearer = v.figs.find((f) => f.bearer) || v.figs[0];
        v.flag.visible = vis && !dead && u.status !== 'routed';
        if (v.flag.visible) {
          const ch = Math.cos(v.heading), sh = Math.sin(v.heading);
          const lx = bearer.lx ?? 0, lz = (bearer.lz ?? 0);
          const wx = v.x + lx * ch - lz * sh, wz = v.z + lx * sh + lz * ch;
          v.flag.position.set(wx + 3, H(wx, wz), wz);
          v.flag.rotation.y = -v.heading + Math.sin(t * 0.8 + v.phase) * 0.3 + Math.PI / 2;
          const pa = v.cloth.geometry.attributes.position;
          for (let i = 0; i < pa.count; i++) {
            const x0 = v.clothBase[i * 3];
            pa.setZ(i, Math.sin(t * 4 + x0 * 0.35 + v.phase) * (x0 + FIG * 0.38) * 0.12);
          }
          pa.needsUpdate = true;
        }
      }
    }
    for (const p of dirty) for (const m of Object.values(this.pools[p])) m.instanceMatrix.needsUpdate = true;
  }

  updateCouriers(st, side, spy, dt = 0.016) {
    const P = this.pools.cav;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const { mat4, q, v3, s3, eul } = this;
    if (!this.courierColored) this.courierColored = {};
    if (!this.courierViews) this.courierViews = new Map();
    const seen = new Set();
    let k = 0;
    for (const c of st.couriers) {
      if (k >= this.courierCap) break;
      seen.add(c.id);
      // position lissée (la simulation avance par bonds de 10 secondes)
      let cv = this.courierViews.get(c.id);
      const hq = hqPos(st, c.side);
      let tx = c.x, tz = c.z;
      if (!this.scn.naval) {
        // l'estafette en selle attend devant la tente, sur le chemin qu'elle va prendre
        let nxt = null;
        for (const w of c.path || []) if (Math.hypot(w.x - hq.x, w.z - hq.z) > 60) { nxt = w; break; }
        if (!nxt) nxt = { x: hq.x + 1, z: hq.z + 1 };
        const d = Math.hypot(c.x - hq.x, c.z - hq.z);
        const wait = 130;
        if (d < wait) {
          const ref = c.phase === 'out' || d < 20 ? nxt : { x: c.x + (c.x - hq.x), z: c.z + (c.z - hq.z) };
          const dx = ref.x - hq.x, dz = ref.z - hq.z, L = Math.hypot(dx, dz) || 1;
          tx = hq.x + (dx / L) * wait; tz = hq.z + (dz / L) * wait;
        }
      }
      if (!cv) { cv = { x: tx, z: tz, h: c.heading || 0, dust: 0 }; this.courierViews.set(c.id, cv); }
      const ox = cv.x, oz = cv.z;
      const kk = Math.min(1, dt * 5);
      cv.x += (tx - cv.x) * kk; cv.z += (tz - cv.z) * kk;
      const sp = Math.hypot(cv.x - ox, cv.z - oz) / Math.max(dt, 1e-3);
      const moving = sp > 2;
      if (moving) cv.h = Math.atan2(cv.x - ox, -(cv.z - oz));
      cv.moving = moving;
      cv.side = c.side;
      const own = c.side === side;
      if (!own && !visibleFromHQ(st, side, c.x, c.z, spy)) continue;
      if (own && !visibleFromHQ(st, side, c.x, c.z, true) && !this.showOwnCouriers) continue;
      const nat = NATIONS[this.scn.sides[c.side].nation];
      const visit = c.kind === 'visit' && !this.scn.naval;
      // l'Empereur en redingote grise sur son cheval blanc, suivi de deux cavaliers d'escorte
      const riders = visit
        ? [{ dx: 0, dz: 0, s: 1.35, coat: nat.leaderCoat || (nat === NATIONS.fr ? '#8b8a84' : nat.coat), trousers: '#e9e4d6', saddle: '#7a1d1d', hat: '#111114', plume: '#111114', horse: '#f4f1ea' },
          { dx: -16, dz: 24, s: 1.2, coat: nat === NATIONS.fr ? '#2f5a34' : nat.coat, trousers: nat.trousers, saddle: '#b23a2a', hat: '#1b1b1f', plume: '#c43c2a', horse: '#6b4428' },
          { dx: 16, dz: 26, s: 1.2, coat: nat === NATIONS.fr ? '#2f5a34' : nat.coat, trousers: nat.trousers, saddle: '#b23a2a', hat: '#1b1b1f', plume: '#c43c2a', horse: '#4a2e1c' }]
        : [{ dx: 0, dz: 0, s: 1.2, coat: nat.coat, trousers: nat.trousers, saddle: '#d6a72c', hat: '#1b1b1f', plume: '#f2f2f2', horse: '#f1ece0' }];
      if (k + riders.length > this.courierCap) break;
      const y0 = this.scn.naval ? 0.5 : this.H(cv.x, cv.z);
      cv.y = y0;
      if (this.scn.naval) {
        eul.set(0, -cv.h, 0, 'YXZ');
        q.setFromEuler(eul); v3.set(cv.x, 0.5 + Math.sin(this.time * 3 + k) * 0.8, cv.z); s3.set(FIG * 0.9, FIG * 0.5, FIG * 0.9);
      } else {
        const ph = this.time * 13 + k * 1.7;
        const bob = moving ? Math.abs(Math.sin(ph)) * 3 : 0;
        const rock = moving ? Math.sin(ph) * 0.14 : Math.sin(this.time * 2 + k) * 0.03;
        eul.set(rock, -cv.h, 0, 'YXZ');
        q.setFromEuler(eul); v3.set(cv.x, y0 + bob, cv.z); s3.setScalar(FIG * riders[0].s);
        // poussière soulevée au galop
        cv.dust -= dt;
        if (moving && cv.dust <= 0 && this.puffs.length < 500) {
          cv.dust = 0.12;
          const bx = cv.x - Math.sin(cv.h) * 12, bz = cv.z + Math.cos(cv.h) * 12;
          this.puffs.push({ x: bx + (Math.random() - 0.5) * 6, z: bz + (Math.random() - 0.5) * 6, y: this.H(bx, bz) + 2, r0: 3, life: 0, max: 1.1, vx: 0, vz: 0 });
        }
      }
      const sh = Math.sin(cv.h), ch = Math.cos(cv.h);
      riders.forEach((r, j) => {
        const i = this.courierStart + k;
        const key = c.side + (visit ? 'v' + j : '');
        if (this.courierColored[i] !== key) {
          const col = new THREE.Color();
          P.coat.setColorAt(i, col.set(r.coat)); P.trousers.setColorAt(i, col.set(r.trousers)); P.saddle.setColorAt(i, col.set(r.saddle));
          P.hat.setColorAt(i, col.set(r.hat)); P.plume.setColorAt(i, col.set(r.plume)); P.horse.setColorAt(i, col.set(r.horse)); P.steel.setColorAt(i, col.set('#d8d8de'));
          for (const m of Object.values(P)) if (m.instanceColor) m.instanceColor.needsUpdate = true;
          this.courierColored[i] = key;
        }
        if (j === 0) { mat4.compose(v3, q, s3); }
        else {
          // rang derrière le chef, dans le repère de sa marche
          const ox = r.dx * ch - r.dz * sh, oz = r.dx * sh + r.dz * ch;
          const px = cv.x + ox, pz = cv.z + oz;
          const b2 = cv.moving ? Math.abs(Math.sin(this.time * 13 + j * 2.1)) * 3 : 0;
          mat4.compose(v3.set(px, this.H(px, pz) + b2, pz), q, s3.setScalar(FIG * r.s));
        }
        for (const m of Object.values(P)) m.setMatrixAt(i, mat4);
        k++;
      });
    }
    for (const id of this.courierViews.keys()) if (!seen.has(id)) this.courierViews.delete(id);
    for (let j = k; j < (this.lastCourierCount || this.courierCap); j++) for (const m of Object.values(P)) m.setMatrixAt(this.courierStart + j, zero);
    this.lastCourierCount = k;
    for (const m of Object.values(P)) m.instanceMatrix.needsUpdate = true;
  }

  courierPos(id) {
    const cv = this.courierViews && this.courierViews.get(id);
    return cv ? { x: cv.x, y: cv.y ?? this.H(cv.x, cv.z), z: cv.z } : null;
  }

  // suivre un point à la longue-vue, en douceur
  track(p, dt) {
    const cp = this.camera.position;
    const dx = p.x - cp.x, dz = p.z - cp.z, d = Math.hypot(dx, dz) || 1;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2((p.y ?? this.H(p.x, p.z)) + 8 - cp.y, d);
    let dy = yaw - this.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    const k = Math.min(1, dt * 4);
    this.yaw += dy * k;
    this.pitch += (pitch - this.pitch) * k;
    const fov = Math.max(5, Math.min(45, (2 * Math.atan(90 / d) * 180) / Math.PI));
    this.fovTarget = fov;
  }

  updateSmoke(st, dt, fx) {
    const { mat4, q, v3, s3 } = this;
    q.identity();
    for (const e of fx) {
      if (e.type === 'fire') {
        const dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz) || 1;
        const n = e.kind === 'inf' ? 3 : 2;
        for (let i = 0; i < n; i++) {
          const ox = (Math.random() - 0.5) * (e.kind === 'inf' ? 80 : 60), oz = (Math.random() - 0.5) * 30;
          const x = e.x + (dx / d) * 18 + ox, z = e.z + (dz / d) * 18 + oz;
          this.puffs.push({ x, z, y: this.H(x, z) + (e.kind === 'art' ? 6 : 10), r0: e.kind === 'inf' ? 5 : 9, life: 0, max: 2.5 + Math.random() * 1.5, vx: dx / d * 6, vz: dz / d * 6 });
          if (this.visibleIds.has(e.id) && this.flashes.length < 190) this.flashes.push({ x, z, y: this.H(x, z) + 8, life: 0, max: 0.18 });
        }
      }
      if (e.type === 'melee') {
        for (let i = 0; i < 2; i++) this.puffs.push({ x: e.x + (Math.random() - 0.5) * 60, z: e.z + (Math.random() - 0.5) * 60, y: this.H(e.x, e.z) + 6, r0: 6, life: 0, max: 1.6, vx: 0, vz: 0 });
      }
    }
    let n = 0;
    const cap = this.smokeMesh.instanceMatrix.count;
    // nuages persistants (simulation)
    const cp = this.camera.position;
    for (let s = 0; s < st.smoke.length && n < cap - 300; s++) {
      const sm = st.smoke[s];
      const k = Math.max(0.05, sm.dens);
      if (Math.hypot(sm.x - cp.x, sm.z - cp.z) < sm.r + 160) continue;
      for (let b = 0; b < 5; b++) {
        const h = hashf(s * 13 + b * 7 + Math.floor(sm.x));
        const a = h * 6.28, rr = sm.r * 0.55 * hashf(b * 3.3 + s);
        const x = sm.x + Math.cos(a) * rr, z = sm.z + Math.sin(a) * rr;
        v3.set(x, this.H(x, z) + sm.r * 0.25 + b * 3, z);
        s3.setScalar(sm.r * (0.28 + 0.12 * hashf(b + s * 1.7)) * (0.6 + 0.4 * k));
        mat4.compose(v3, q, s3);
        this.smokeMesh.setMatrixAt(n++, mat4);
      }
    }
    this.puffs = this.puffs.filter((p) => (p.life += dt) < p.max);
    for (const p of this.puffs) {
      if (n >= cap) break;
      if (Math.hypot(p.x - cp.x, p.z - cp.z) < 90) continue;
      const k = p.life / p.max;
      p.x += p.vx * dt; p.z += p.vz * dt; p.y += dt * 4;
      v3.set(p.x, p.y, p.z);
      s3.setScalar(p.r0 * (0.4 + k * 1.6) * (1 - k * 0.5));
      mat4.compose(v3, q, s3);
      this.smokeMesh.setMatrixAt(n++, mat4);
    }
    this.smokeMesh.count = n;
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.flashes = this.flashes.filter((f) => (f.life += dt) < f.max);
    let m = 0;
    for (const f of this.flashes) {
      v3.set(f.x, f.y, f.z); s3.setScalar(4 * (1 - f.life / f.max) + 1);
      mat4.compose(v3, q, s3); this.flashMesh.setMatrixAt(m++, mat4);
    }
    this.flashMesh.count = m;
    this.flashMesh.instanceMatrix.needsUpdate = true;
  }

  updateSea() {
    const p = this.sea.geometry.attributes.position, b = this.seaBase, t = this.time;
    for (let i = 0; i < p.count; i++) {
      const x = b[i * 3], z = b[i * 3 + 2];
      p.setY(i, Math.sin(x * 0.004 + t * 0.9) * 2.2 + Math.sin(z * 0.006 - t * 0.7) * 1.6 + Math.sin((x + z) * 0.011 + t * 1.6) * 0.6);
    }
    p.needsUpdate = true;
    this.sea.geometry.computeVertexNormals();
  }

  render() { this.r.render(this.scene, this.camera); }

  /* --------------------------- projections --------------------------- */
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, behind: v.z > 1 };
  }

  labelPositions() {
    const out = [];
    const cp = this.camera.position;
    const spy = this.spyglassAmount();
    for (const a of this.landmarkAnchors) {
      const d = cp.distanceTo(a.pos);
      const p = this.project(a.pos.x, a.pos.y, a.pos.z);
      if (!p) continue;
      const maxD = 1600 + spy * 4000;
      const range = viewRange(this.st, spy > 0.5) * 1.2 + 400;
      out.push({ id: a.id, name: a.l.name, x: p.x, y: p.y, d, visible: d < Math.min(maxD, range) });
    }
    return out;
  }

  unitScreenPositions() {
    const out = [];
    for (const v of this.unitViews) {
      if (!v.shown) continue;
      const p = this.project(v.x, this.H(v.x, v.z) + FIG * 2.05, v.z);
      if (p) out.push({ id: v.id, x: p.x, y: p.y, d: this.camera.position.distanceTo(new THREE.Vector3(v.x, 0, v.z)) });
    }
    return out;
  }

  pick(sx, sy) {
    let best = null, bd = 40;
    for (const p of this.unitScreenPositions()) {
      const d = Math.hypot(p.x - sx, p.y - (sy - 10));
      if (d < bd) { bd = d; best = p.id; }
    }
    return best;
  }

  dispose() {
    this.scene && this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }
}
