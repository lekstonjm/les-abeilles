// Inventaire des troupes : ce que l'état-major sait (ou croit savoir) de chacune.
// Tout est tiré de la connaissance du camp, jamais de la position réelle.
import { scnOf, unitById, TYPES, nearestLandmark } from './sim.js';
import { landmarksById } from './terrain.js';

export const FRESH = 20;    // minutes : au-delà, une position n'est plus qu'une supposition
export const LOST = 120;    // minutes : au-delà, l'ennemi est perdu de vue
export const SILENT = 150;  // minutes sans nouvelles d'une troupe amie

const MOVING = { move: 'marche sur', occupy: 'marche occuper', attack: 'attaque vers', retreat: 'se replie sur' };

// Où une troupe amie devrait-elle être, d'après le dernier ordre qu'on sait remis ?
export function presumedOwn(st, side, u, r) {
  if (!r || r.x === undefined) return null;
  const scn = scnOf(st);
  const sent = st.sides[side].sent.filter((s) => s.unitId === u.id && s.deliveredT !== undefined && s.action);
  const s = sent[sent.length - 1];
  if (!s || !MOVING[s.action] || s.deliveredT < r.t - 1) return null;
  const L = landmarksById(scn)[s.target];
  if (!L) return null;
  const d = Math.hypot(L.x - r.x, L.z - r.z);
  if (d < 120) return null;
  const T = TYPES[u.type] || TYPES.inf;
  const start = s.deliveredT + 4; // le temps de comprendre l'ordre et de former la colonne
  const eta = start + d / (T.speed * 1.05);
  const f = Math.max(0, Math.min(1, (st.time - start) / (eta - start)));
  // une attaque s'arrête au contact, un peu avant l'objectif
  const stop = s.action === 'attack' ? Math.max(0, 1 - 150 / d) : 1;
  const ff = Math.min(f, stop);
  return {
    x: Math.round(r.x + (L.x - r.x) * ff), z: Math.round(r.z + (L.z - r.z) * ff),
    tx: L.x, tz: L.z, verb: MOVING[s.action], lm: L.name, eta, arrived: f >= 1, started: st.time > start, frac: ff,
  };
}

// Liste complète, triée par catégorie : 'sure' (avérée), 'guess' (supposée), 'lost' (perdue).
export function inventory(st, side) {
  const K = st.knowledge[side];
  const out = [];
  for (const u of st.units) {
    if (u.side !== side || u.status === 'reserve') continue;
    const r = K.own[u.id];
    if (!r || r.x === undefined) continue;
    const age = st.time - r.t;
    const e = { id: u.id, own: true, name: u.name, type: u.type, gen: u.gen && u.gen.name, x: r.x, z: r.z, t: r.t, age, how: r.how, men: r.men, morale: r.morale, status: r.status, task: r.task, near: nearestLandmark(st, r.x, r.z).l.name };
    const p = presumedOwn(st, side, u, r);
    const order = st.sides[side].sent.filter((s) => s.unitId === u.id && s.state === 'out' && s.action).pop();
    if (order) e.pending = order;
    if (r.status === 'destroyed' || r.status === 'captured') { e.cat = 'lost'; e.why = r.status === 'captured' ? 'prise par l\'ennemi' : 'dispersée'; }
    else if (age > SILENT) { e.cat = 'lost'; e.why = 'sans nouvelles'; }
    else if (p && p.started && Math.hypot(p.x - r.x, p.z - r.z) > 150) { e.cat = 'guess'; e.presumed = p; e.gx = p.x; e.gz = p.z; }
    else if (age <= FRESH) e.cat = 'sure';
    else { e.cat = 'guess'; if (p) e.presumed = p; }
    if (e.cat === 'guess' && !e.presumed) e.radius = Math.min(900, age * 4);
    out.push(e);
  }
  for (const id in K.enemy) {
    const k = K.enemy[id];
    const u = unitById(st, id);
    if (!u) continue;
    const age = st.time - k.t;
    const e = { id, own: false, name: k.ident && k.name ? k.name : null, type: k.type, nation: k.nation || u.nation, x: k.x, z: k.z, t: k.t, age, men: k.men, status: k.status, near: nearestLandmark(st, k.x, k.z).l.name };
    if (k.status === 'destroyed' || k.status === 'captured') { e.cat = 'lost'; e.why = k.status === 'captured' ? 'prise par nos troupes' : 'dispersée'; }
    else if (age > LOST) { e.cat = 'lost'; e.why = 'perdue de vue'; }
    else if (age <= FRESH) e.cat = 'sure';
    else { e.cat = 'guess'; e.radius = Math.min(1500, Math.round(age * (TYPES[k.type] || TYPES.inf).speed * 0.35)); }
    out.push(e);
  }
  const order = { sure: 0, guess: 1, lost: 2 };
  out.sort((a, b) => order[a.cat] - order[b.cat] || b.t - a.t);
  return out;
}
