// Géographie partagée par la simulation et le rendu.
import { MAP_W, MAP_H } from './scenarios.js';

export { MAP_W, MAP_H };

const cache = new WeakMap();

function prep(scn) {
  let c = cache.get(scn);
  if (c) return c;
  const lm = {};
  for (const l of scn.landmarks) lm[l.id] = l;
  const roads = scn.roads.map(([a, b]) => ({ a, b, ax: lm[a].x, az: lm[a].z, bx: lm[b].x, bz: lm[b].z }));
  const bridges = scn.landmarks.filter((l) => l.type === 'bridge');
  c = { lm, roads, bridges };
  cache.set(scn, c);
  return c;
}

export const landmarksById = (scn) => prep(scn).lm;
export const roadList = (scn) => prep(scn).roads;

// petit bruit déterministe
function hash(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / L;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx, qz = az + t * dz;
  return Math.hypot(px - qx, pz - qz);
}

export function distToPolyline(px, pz, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSeg(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

export function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function isLand(scn, x, z) {
  if (!scn.naval) return true;
  return pointInPoly(x, z, scn.land.pts);
}

export function heightAt(scn, x, z) {
  if (scn.naval) {
    if (!isLand(scn, x, z)) return -4;
    // côte : falaise douce
    let d = Infinity;
    const p = scn.land.pts;
    for (let i = 0; i < p.length - 1; i++) d = Math.min(d, distToSeg(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]));
    return Math.min(45, 4 + d * 0.12) + vnoise(x / 300, z / 300) * 10;
  }
  let y = 0;
  for (const hl of scn.hills) {
    const d2 = ((x - hl.x) ** 2 + (z - hl.z) ** 2) / (hl.r * hl.r);
    y += hl.h * Math.exp(-d2 * 1.6);
  }
  y += (vnoise(x / 520, z / 520) - 0.5) * 16 + (vnoise(x / 160, z / 160) - 0.5) * 4;
  for (const r of scn.rivers) {
    const d = distToPolyline(x, z, r.pts);
    const w = r.width * 2.5;
    if (d < w * 3) {
      const k = Math.max(0, 1 - d / (w * 3));
      y -= k * k * (6 + y * 0.35);
    }
  }
  for (const p of scn.ponds) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r * 1.5) {
      const k = Math.max(0, 1 - d / (p.r * 1.5));
      y -= k * 8;
    }
  }
  return y;
}

export function waterLevelAt(scn, x, z) {
  // hauteur de l'eau d'une rivière/étang proche (pour le rendu)
  return heightAt(scn, x, z);
}

export function inWoods(scn, x, z) {
  for (const w of scn.woods) if (Math.hypot(x - w.x, z - w.z) < w.r) return true;
  return false;
}

export function nearRoad(scn, x, z, tol = 40) {
  for (const r of prep(scn).roads) if (distToSeg(x, z, r.ax, r.az, r.bx, r.bz) < tol) return true;
  return false;
}

function segIntersect(ax, az, bx, bz, cx, cz, dx, dz) {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d;
  const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: ax + t * (bx - ax), z: az + t * (bz - az), t };
}

// Renvoie la liste des franchissements de rivière d'un segment : [{x,z,bridge:boolean}]
export function riverCrossings(scn, ax, az, bx, bz) {
  const out = [];
  const { bridges } = prep(scn);
  for (const r of scn.rivers) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const p = segIntersect(ax, az, bx, bz, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]);
      if (p) {
        const bridge = bridges.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 160);
        out.push({ x: p.x, z: p.z, bridge });
      }
    }
  }
  return out;
}

export function pondHit(scn, ax, az, bx, bz) {
  for (const p of scn.ponds) if (distToSeg(p.x, p.z, ax, az, bx, bz) < p.r * 0.85) return p;
  return null;
}

export function landHit(scn, ax, az, bx, bz) {
  if (!scn.naval) return false;
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    if (isLand(scn, ax + (bx - ax) * t, az + (bz - az) * t)) return true;
  }
  return false;
}

export function clampToMap(x, z) {
  return [Math.max(30, Math.min(MAP_W - 30, x)), Math.max(30, Math.min(MAP_H - 30, z))];
}
