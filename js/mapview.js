// Carte d'état-major dessinée à la plume.
import { MAP_W, MAP_H, heightAt, roadList, isLand } from './terrain.js';
import { NATIONS } from './scenarios.js';
import { fmtTime, hqPos, unitById, TYPES } from './sim.js';
import { presumedOwn, LOST } from './inventory.js';

const contourCache = new Map();

function contours(scn) {
  if (contourCache.has(scn.id)) return contourCache.get(scn.id);
  const res = 60;
  const nx = Math.ceil(MAP_W / res) + 1, nz = Math.ceil(MAP_H / res) + 1;
  const h = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = heightAt(scn, i * res, j * res);
  const segs = [];
  for (let lev = -10; lev < 120; lev += 8) {
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = h[j * nx + i], b = h[j * nx + i + 1], c = h[(j + 1) * nx + i + 1], d = h[(j + 1) * nx + i];
      const pts = [];
      const edge = (v1, v2, x1, z1, x2, z2) => {
        if ((v1 < lev) !== (v2 < lev)) { const t = (lev - v1) / (v2 - v1); pts.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]); }
      };
      const x0 = i * res, z0 = j * res, x1 = x0 + res, z1 = z0 + res;
      edge(a, b, x0, z0, x1, z0); edge(b, c, x1, z0, x1, z1); edge(c, d, x1, z1, x0, z1); edge(d, a, x0, z1, x0, z0);
      if (pts.length >= 2) segs.push([pts[0], pts[1], lev]);
      if (pts.length === 4) segs.push([pts[2], pts[3], lev]);
    }
  }
  contourCache.set(scn.id, segs);
  return segs;
}

export function drawMap(cv, scn, st, side, opts = {}) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const pad = 14;
  const k0 = Math.min((W - 2 * pad) / MAP_W, (H - 2 * pad) / MAP_H);
  const zoom = opts.zoom || 1;
  const k = k0 * zoom;
  const cx = opts.cx ?? MAP_W / 2, cz = opts.cz ?? MAP_H / 2;
  const ox = W / 2 - cx * k, oy = H / 2 - cz * k;
  const P = (x, z) => [ox + x * k, oy + z * k];
  const view = { k, k0, ox, oy, W, H, toWorld: (sx, sy) => [(sx - ox) / k, (sy - oy) / k], P };
  // étiquettes sans chevauchement
  const rects = [];
  const label = (text, x, y, force) => {
    const w = g.measureText(text).width, h = 12;
    const r = [x - 1, y - h, x + w + 1, y + 3];
    if (!force && rects.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) return false;
    rects.push(r);
    g.fillText(text, x, y);
    return true;
  };

  // fond
  g.fillStyle = 'rgba(255,250,235,.35)';
  g.fillRect(ox, oy, MAP_W * k, MAP_H * k);
  if (scn.naval) {
    g.fillStyle = 'rgba(90,130,150,.18)'; g.fillRect(ox, oy, MAP_W * k, MAP_H * k);
    g.fillStyle = 'rgba(200,170,110,.55)'; g.beginPath();
    scn.land.pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.closePath(); g.fill(); g.strokeStyle = '#5a4020'; g.lineWidth = 1.2; g.stroke();
    // lignes de houle
    g.strokeStyle = 'rgba(40,70,90,.25)'; g.lineWidth = 0.8;
    for (let z = 150; z < MAP_H; z += 260) for (let x = 100; x < MAP_W; x += 380) {
      if (isLand(scn, x, z)) continue;
      const [a, b] = P(x, z); g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + 8, b - 4, a + 16, b); g.stroke();
    }
  } else {
    g.lineWidth = 0.7;
    for (const [p, q, lev] of contours(scn)) {
      g.strokeStyle = lev % 24 === 0 ? 'rgba(120,80,40,.45)' : 'rgba(120,80,40,.22)';
      const [a, b] = P(p[0], p[1]), [c, d] = P(q[0], q[1]);
      g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke();
    }
  }
  // bois
  for (const w of scn.woods) {
    let s = Math.floor(w.x);
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    g.strokeStyle = 'rgba(40,70,30,.75)'; g.fillStyle = 'rgba(80,110,50,.25)';
    const n = Math.round(w.r / 12);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * w.r * 0.95;
      const [x, y] = P(w.x + Math.cos(a) * d, w.z + Math.sin(a) * d);
      g.beginPath(); g.arc(x, y, 2.8, 0, 7); g.fill(); g.stroke();
    }
  }
  for (const p of scn.ponds) {
    const [x, y] = P(p.x, p.z);
    g.fillStyle = p.frozen ? 'rgba(170,200,215,.7)' : 'rgba(90,130,170,.6)';
    g.beginPath(); g.ellipse(x, y, p.r * k * 1.05, p.r * k * 0.8, 0.3, 0, 7); g.fill();
    g.strokeStyle = '#3f6b84'; g.lineWidth = 1; g.stroke();
  }
  for (const r of scn.rivers) {
    g.strokeStyle = '#3f6b84'; g.lineWidth = Math.max(2, r.width * k * 1.6); g.lineCap = 'round';
    g.beginPath(); r.pts.forEach((p, i) => { const [x, y] = P(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
  }
  // routes
  for (const rd of roadList(scn)) {
    const [a, b] = P(rd.ax, rd.az), [c, d] = P(rd.bx, rd.bz);
    g.strokeStyle = '#6b4a2b'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke();
    g.strokeStyle = '#efe2c2'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke();
  }

  // cône de vision
  if (opts.yaw !== undefined) {
    const hq = hqPos(st, side);
    const [hx, hy] = P(hq.x, hq.z);
    const half = ((opts.fov || 50) * Math.PI) / 180 * 0.5 * (W / H > 1 ? 1.4 : 1);
    const R = 2600 * k;
    const grad = g.createRadialGradient(hx, hy, 0, hx, hy, R);
    grad.addColorStop(0, 'rgba(201,160,67,.42)'); grad.addColorStop(1, 'rgba(201,160,67,.08)');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(hx, hy);
    const N = 16;
    for (let i = 0; i <= N; i++) { const a = opts.yaw - half + (2 * half * i) / N; g.lineTo(hx - Math.sin(a) * R, hy - Math.cos(a) * R); }
    g.closePath(); g.fill();
    g.setLineDash([6, 5]); g.strokeStyle = 'rgba(122,29,29,.55)'; g.lineWidth = 1.3;
    g.beginPath();
    for (const a of [opts.yaw - half, opts.yaw + half]) { g.moveTo(hx, hy); g.lineTo(hx - Math.sin(a) * R, hy - Math.cos(a) * R); }
    g.stroke(); g.setLineDash([]);
    // flèche du regard
    const L = Math.min(90, Math.max(46, 700 * k)), ax = hx - Math.sin(opts.yaw) * L, ay = hy - Math.cos(opts.yaw) * L;
    g.strokeStyle = '#7a1d1d'; g.fillStyle = '#7a1d1d'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(ax, ay); g.stroke();
    const ang = Math.atan2(ay - hy, ax - hx);
    g.beginPath(); g.moveTo(ax + Math.cos(ang) * 9, ay + Math.sin(ang) * 9);
    g.lineTo(ax + Math.cos(ang + 2.5) * 9, ay + Math.sin(ang + 2.5) * 9);
    g.lineTo(ax + Math.cos(ang - 2.5) * 9, ay + Math.sin(ang - 2.5) * 9); g.closePath(); g.fill();
    g.font = 'italic 12px Fell, Georgia, serif'; g.textAlign = Math.cos(ang) < -0.3 ? 'right' : 'left';
    g.fillText(`votre regard · ${bearingWord(opts.yaw)}`, ax + Math.cos(ang) * 14, ay + Math.sin(ang) * 14 + 4);
    g.textAlign = 'left';
  }

  // repères
  view.hits = [];
  view.unitHits = [];
  g.textAlign = 'left';
  for (const l of scn.landmarks) {
    const [x, y] = P(l.x, l.z);
    const own = st.owners[l.id];
    g.fillStyle = '#2a1c10'; g.strokeStyle = '#2a1c10'; g.lineWidth = 1.2;
    switch (l.type) {
      case 'village': for (let i = 0; i < 5; i++) g.fillRect(x - 7 + (i % 3) * 5, y - 5 + Math.floor(i / 3) * 6, 4, 4); g.beginPath(); g.moveTo(x + 9, y - 9); g.lineTo(x + 9, y + 1); g.moveTo(x + 6, y - 6); g.lineTo(x + 12, y - 6); g.stroke(); break;
      case 'farm': g.strokeRect(x - 5, y - 5, 10, 10); g.fillRect(x - 5, y - 5, 10, 3); break;
      case 'chateau': g.strokeRect(x - 7, y - 5, 14, 10); for (const [a, b] of [[-7, -5], [7, -5], [-7, 5], [7, 5]]) { g.beginPath(); g.arc(x + a, y + b, 2.4, 0, 7); g.fill(); } break;
      case 'chapel': case 'calvary': g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x, y + 6); g.moveTo(x - 5, y - 3); g.lineTo(x + 5, y - 3); g.lineWidth = 2; g.stroke(); break;
      case 'bridge': g.beginPath(); g.moveTo(x - 7, y - 3); g.quadraticCurveTo(x, y - 9, x + 7, y - 3); g.moveTo(x - 7, y + 3); g.quadraticCurveTo(x, y - 3, x + 7, y + 3); g.stroke(); break;
      case 'mill': g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke(); break;
      case 'inn': g.strokeRect(x - 6, y - 4, 12, 8); g.beginPath(); g.moveTo(x - 6, y - 4); g.lineTo(x, y - 9); g.lineTo(x + 6, y - 4); g.stroke(); break;
      case 'hill': g.beginPath(); g.moveTo(x - 8, y + 4); g.quadraticCurveTo(x, y - 10, x + 8, y + 4); g.stroke(); break;
      case 'buoy': case 'tower': g.beginPath(); g.arc(x, y, 4, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y - 11); g.stroke(); break;
      default: g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
    }
    if (l.vp) {
      const nat = own ? NATIONS[scn.sides[own].nation] : null;
      g.fillStyle = nat ? nat.coat : '#fff8'; g.strokeStyle = '#7a1d1d'; g.lineWidth = 1.2;
      star(g, x - 12, y - 10, 6); g.fill(); g.stroke();
    }
    g.font = `italic ${Math.round(Math.max(11, Math.min(16, 10 + zoom * 1.5)))}px Fell, Georgia, serif`;
    const sel = opts.target === l.id;
    g.fillStyle = sel ? '#7a1d1d' : '#2a1c10';
    label(l.name, x + 10, y + 4, l.vp || sel);
    if (sel) { g.strokeStyle = '#7a1d1d'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 13, 0, 7); g.stroke(); }
    view.hits.push({ id: l.id, x, y });
  }

  // QG
  for (const s of ['A', 'B']) {
    if (s !== side) continue;
    const hq = hqPos(st, s);
    const [x, y] = P(hq.x, hq.z);
    g.fillStyle = '#f4ead2'; g.strokeStyle = '#1b2440'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x - 9, y + 7); g.lineTo(x, y - 9); g.lineTo(x + 9, y + 7); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x, y - 16); g.stroke();
    g.fillStyle = '#7a1d1d'; g.fillRect(x, y - 16, 7, 4);
  }

  // troupes amies : derniers rapports
  const K = st.knowledge[side];
  const myNat = NATIONS[scn.sides[side].nation];
  for (const u of st.units) {
    if (u.side !== side || u.status === 'reserve') continue;
    const r = K.own[u.id];
    if (!r || r.x === undefined) continue;
    const gone = r.status === 'destroyed' || r.status === 'captured';
    const nat = NATIONS[u.nation] || myNat;
    drawBlock(g, P(r.x, r.z), u.type, nat.coat, false, r.status === 'routed' || gone, opts.selected === u.id);
    const [x, y] = P(r.x, r.z);
    if (!gone) view.unitHits.push({ id: u.id, x, y });
    // position supposée d'après le dernier ordre remis
    const pr = !gone && presumedOwn(st, side, u, r);
    if (pr && pr.started) {
      const [px, py] = P(pr.x, pr.z), [tx, ty] = P(pr.tx, pr.tz);
      g.setLineDash([4, 4]); g.strokeStyle = 'rgba(27,36,64,.55)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      const a = Math.atan2(ty - y, tx - x);
      g.fillStyle = 'rgba(27,36,64,.55)';
      g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx - Math.cos(a - 0.4) * 9, ty - Math.sin(a - 0.4) * 9); g.lineTo(tx - Math.cos(a + 0.4) * 9, ty - Math.sin(a + 0.4) * 9); g.closePath(); g.fill();
      if (Math.hypot(px - x, py - y) > 8) {
        g.globalAlpha = 0.45;
        drawBlock(g, [px, py], u.type, nat.coat, false, false, false);
        g.globalAlpha = 1;
        g.font = 'italic 10.5px Fell, Georgia, serif'; g.fillStyle = 'rgba(27,36,64,.8)';
        label(pr.arrived ? 'supposée arrivée' : `supposée · ${fmtTime(st.time)}`, px + 12, py + 12);
      }
    }
    g.font = 'italic 11px Fell, Georgia, serif'; g.fillStyle = '#1b2440';
    const age = st.time - r.t;
    label(`${shortName(u.name)}${age > 2 ? ' · ' + fmtTime(r.t) : ''}`, x + 12, y - 6, opts.selected === u.id);
    // estafettes en route vers cette troupe
    const out = st.couriers.filter((c) => c.side === side && c.unitId === u.id && c.phase === 'out');
    if (out.length) {
      const hq = hqPos(st, side);
      const [hx, hy] = P(hq.x, hq.z);
      g.setLineDash([3, 4]); g.strokeStyle = 'rgba(27,36,64,.6)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
      g.font = '12px serif'; g.fillText('✉', (hx + x) / 2, (hy + y) / 2);
    }
  }
  // ennemis aperçus
  for (const id in K.enemy) {
    const e = K.enemy[id];
    const u = unitById(st, id);
    if (!u) continue;
    if (e.status === 'destroyed' || e.status === 'captured') continue;
    const age = st.time - e.t;
    if (age > LOST) continue;
    const nat = NATIONS[e.nation || u.nation] || NATIONS.gb;
    g.globalAlpha = Math.max(0.3, 1 - age / LOST);
    drawBlock(g, P(e.x, e.z), e.type, nat.coat, true, e.status === 'routed', false);
    const [x, y] = P(e.x, e.z);
    g.font = 'italic 11px Fell, Georgia, serif'; g.fillStyle = '#7a1d1d';
    const what = e.ident && e.name ? shortName(e.name) : ENEMY_WORD[e.type] || 'Troupe ennemie';
    const shown = label(what, x + 12, y - 3);
    label(`~${e.men.toLocaleString('fr-FR')} h · ${fmtTime(e.t)}`, x + 12, y + (shown ? 13 : 4));
    view.unitHits.push({ id: id, x, y, enemy: true });
    g.globalAlpha = 1;
  }
  // point désigné (inventaire, ou touché sur la carte)
  if (opts.mark) {
    const m = opts.mark;
    const [x, y] = P(m.x, m.z);
    if (m.r) {
      g.setLineDash([5, 4]); g.strokeStyle = 'rgba(122,29,29,.7)'; g.lineWidth = 1.4; g.fillStyle = 'rgba(122,29,29,.07)';
      g.beginPath(); g.arc(x, y, m.r * k, 0, 7); g.fill(); g.stroke(); g.setLineDash([]);
    }
    const hq = hqPos(st, side);
    const [hx, hy] = P(hq.x, hq.z);
    g.setLineDash([2, 5]); g.strokeStyle = 'rgba(122,29,29,.6)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(hx, hy); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#7a1d1d'; g.lineWidth = 2.2;
    g.beginPath(); g.arc(x, y, 11, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x - 17, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + 17, y); g.moveTo(x, y - 17); g.lineTo(x, y - 5); g.moveTo(x, y + 5); g.lineTo(x, y + 17); g.stroke();
    if (m.label) { g.font = 'bold italic 12px Fell, Georgia, serif'; g.fillStyle = '#7a1d1d'; g.fillText(m.label, x + 15, y - 12); }
  }
  // cadre
  g.strokeStyle = '#2a1c10'; g.lineWidth = 2; g.strokeRect(ox, oy, MAP_W * k, MAP_H * k);
  g.lineWidth = 0.8; g.strokeRect(ox - 4, oy - 4, MAP_W * k + 8, MAP_H * k + 8);
  // rose des vents
  const [rx, ry] = [W - 34, 44];
  g.strokeStyle = '#2a1c10'; g.fillStyle = '#2a1c10'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(rx, ry - 26); g.lineTo(rx + 5, ry); g.lineTo(rx, ry + 26); g.lineTo(rx - 5, ry); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(rx, ry - 26); g.lineTo(rx + 5, ry); g.lineTo(rx - 5, ry); g.closePath(); g.fill();
  g.font = '13px FellSC, serif'; g.textAlign = 'center'; g.fillText('N', rx, ry - 30);
  // échelle
  const L = 1000 * k;
  const sx = 16, sy = H - 14;
  g.fillStyle = '#2a1c10'; g.fillRect(sx, sy, L / 2, 4); g.strokeRect(sx, sy, L, 4);
  g.font = 'italic 11px Fell, serif'; g.textAlign = 'left'; g.fillText('1 000 mètres', sx, sy - 5);
  return view;
}

const WINDS = ['nord', 'nord-nord-est', 'nord-est', 'est-nord-est', 'est', 'est-sud-est', 'sud-est', 'sud-sud-est', 'sud', 'sud-sud-ouest', 'sud-ouest', 'ouest-sud-ouest', 'ouest', 'ouest-nord-ouest', 'nord-ouest', 'nord-nord-ouest'];
// cap (en degrés, sens horaire depuis le nord) du regard de la caméra
export const bearingOf = (yaw) => ((((-yaw * 180) / Math.PI) % 360) + 360) % 360;
export const bearingWord = (yaw) => WINDS[Math.round(bearingOf(yaw) / 22.5) % 16];
export const ENEMY_WORD = { inf: 'Infanterie ennemie', cav: 'Cavalerie ennemie', art: 'Artillerie ennemie', ship: 'Vaisseau ennemi', frigate: 'Frégate ennemie' };
function shortName(n) { return n.replace(/^(Division|Colonne|Avant-garde|Brigade de|Corps de|Escadre de|Escadre d')\s*/i, '').slice(0, 26); }

function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

function drawBlock(g, [x, y], type, color, enemy, routed, sel) {
  const w = type === 'art' ? 14 : 20, h = 12;
  g.fillStyle = color; g.strokeStyle = enemy ? '#7a1d1d' : '#1b1b1b'; g.lineWidth = sel ? 3 : 1.4;
  if (enemy) g.setLineDash([3, 2]);
  g.fillRect(x - w / 2, y - h / 2, w, h);
  g.strokeRect(x - w / 2, y - h / 2, w, h);
  g.setLineDash([]);
  g.strokeStyle = '#f4ead2'; g.lineWidth = 1.2;
  g.beginPath();
  if (type === 'inf') { g.moveTo(x - w / 2, y - h / 2); g.lineTo(x + w / 2, y + h / 2); g.moveTo(x + w / 2, y - h / 2); g.lineTo(x - w / 2, y + h / 2); }
  if (type === 'cav') { g.moveTo(x - w / 2, y + h / 2); g.lineTo(x + w / 2, y - h / 2); }
  if (type === 'art') { g.arc(x, y, 2.5, 0, 7); }
  if (type === 'ship' || type === 'frigate') { g.moveTo(x - 6, y + 2); g.quadraticCurveTo(x, y + 7, x + 6, y + 2); g.moveTo(x, y - 5); g.lineTo(x, y + 4); }
  g.stroke();
  if (routed) {
    g.strokeStyle = '#7a1d1d'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x - 13, y - 9); g.lineTo(x + 13, y + 9); g.stroke();
  }
  if (sel) { g.strokeStyle = '#c9a043'; g.lineWidth = 2; g.strokeRect(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8); }
}

export function mapHit(view, sx, sy, units = false) {
  let best = null, bd = units ? 18 : 26;
  for (const h of units ? view.unitHits.filter((q) => !!q.enemy === (units === 'enemy')) : view.hits) {
    const d = Math.hypot(h.x - sx, h.y - sy);
    if (d < bd) { bd = d; best = h.id; }
  }
  return best;
}
