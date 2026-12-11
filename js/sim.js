// Moteur de simulation : pur JavaScript, sans rendu. L'état est sérialisable en JSON.
import { scenarioById } from './scenarios.js';
import { le, de } from './fr.js';
import {
  MAP_W, MAP_H, heightAt, inWoods, nearRoad, riverCrossings, pondHit, landHit, distToPolyline,
  landmarksById, roadList, isLand, clampToMap,
} from './terrain.js';

export const DT = 1 / 6;
const LETHALITY = 0.55; // pas de simulation : 10 secondes de temps de jeu

export const TYPES = {
  inf: { label: 'Infanterie', speed: 62, road: 1.35, woods: 0.6, ford: 0.35, range: 170, melee: 1.0, occupy: true, figures: 24 },
  cav: { label: 'Cavalerie', speed: 165, road: 1.15, woods: 0.4, ford: 0.4, range: 0, melee: 1.6, occupy: false, figures: 12 },
  art: { label: 'Artillerie', speed: 42, road: 1.45, woods: 0.3, ford: 0, range: 1300, melee: 0.25, occupy: false, figures: 4 },
  ship: { label: 'Vaisseaux', speed: 70, road: 1, woods: 1, ford: 0, range: 550, melee: 1.0, occupy: false, figures: 3 },
  frigate: { label: 'Frégates', speed: 115, road: 1, woods: 1, ford: 0, range: 420, melee: 0.6, occupy: false, figures: 2 },
};

export const ACTIONS = {
  move: { label: 'Se porter sur', verb: 'marcher' },
  occupy: { label: 'Occuper', verb: 'occuper' },
  attack: { label: 'Attaquer', verb: 'attaquer' },
  bombard: { label: 'Bombarder', verb: 'bombarder' },
  hold: { label: 'Tenir la position', verb: 'tenir' },
  retreat: { label: 'Se replier sur', verb: 'se replier' },
};

export function actionsFor(type) {
  switch (type) {
    case 'inf': return ['move', 'occupy', 'attack', 'hold', 'retreat'];
    case 'cav': return ['move', 'attack', 'hold', 'retreat'];
    case 'art': return ['move', 'bombard', 'hold', 'retreat'];
    default: return ['move', 'attack', 'hold', 'retreat'];
  }
}
export const actionNeedsTarget = (a) => a !== 'hold';

/* ----------------------------- utilitaires ----------------------------- */
function rand(st) {
  let t = (st.rng = (st.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const other = (s) => (s === 'A' ? 'B' : 'A');
export const scnOf = (st) => scenarioById(st.scnId);

export function fmtTime(m) {
  m = Math.round(m);
  const hh = Math.floor(m / 60), mm = m % 60;
  return `${hh}h${mm.toString().padStart(2, '0')}`;
}

export function weatherAt(scn, t) {
  let w = scn.weather[0];
  for (const e of scn.weather) if (e.t <= t) w = e;
  return w;
}

export function daylight(scn, t) {
  const a = scn.sunrise - 50, b = scn.sunrise + 30, c = scn.sunset - 40, d = scn.sunset + 40;
  if (t <= a || t >= d) return 0.12;
  if (t < b) return 0.12 + 0.88 * ((t - a) / (b - a));
  if (t > c) return 0.12 + 0.88 * ((d - t) / (d - c));
  return 1;
}

export const unitById = (st, id) => st.units.find((u) => u.id === id);
const active = (u) => u.status !== 'destroyed' && u.status !== 'captured' && u.status !== 'reserve';
const fighting = (u) => active(u) && u.status !== 'routed';

export function hqPos(st, side) {
  const s = st.sides[side];
  if (s.hqUnit) {
    const u = unitById(st, s.hqUnit);
    if (u && active(u)) { s.hqX = u.x; s.hqZ = u.z; }
  }
  return { x: s.hqX, z: s.hqZ };
}

function log(st, side, text, kind = 'info') {
  const entry = { t: st.time, text, kind };
  if (side === 'both') { st.journal.A.push(entry); st.journal.B.push({ ...entry }); }
  else st.journal[side].push(entry);
  return entry;
}

/* ----------------------------- création ----------------------------- */
export function createGame(scnId, opts = {}) {
  const scn = scenarioById(scnId);
  const lm = landmarksById(scn);
  const st = {
    v: 1,
    scnId,
    rng: (opts.seed ?? Math.floor(Math.random() * 1e9)) | 0,
    time: scn.start,
    turn: 1,
    turnEnd: scn.start + scn.turnMinutes,
    mode: opts.mode || 'ai',
    humans: opts.humans || ['A'],
    units: [],
    couriers: [],
    smoke: [],
    owners: {},
    sides: {},
    knowledge: { A: { own: {}, enemy: {} }, B: { own: {}, enemy: {} } },
    journal: { A: [], B: [] },
    nextId: 1,
    result: null,
    stats: { A: { lost: 0, couriersLost: 0, captured: 0 }, B: { lost: 0, couriersLost: 0, captured: 0 } },
  };
  for (const side of ['A', 'B']) {
    const sd = scn.sides[side];
    const hq = lm[sd.hq];
    st.sides[side] = {
      hqX: hq.x, hqZ: hq.z, couriers: sd.couriers, queue: [], sent: [], hqUnit: null, visits: scn.naval ? 0 : 3, mail: [],
    };
  }
  let k = 0;
  for (const d of scn.units) {
    k++;
    const base = d.at ? lm[d.at] : null;
    let x = base ? base.x + (d.dx || 0) : d.entryAt.x;
    let z = base ? base.z + (d.dz || 0) : d.entryAt.z;
    [x, z] = clampToMap(x, z);
    const u = {
      id: 'u' + k,
      side: d.side,
      name: d.name,
      type: d.type,
      nation: d.nation || scn.sides[d.side].nation,
      gen: d.gen,
      quality: d.quality || 1,
      men: d.men, maxMen: d.men, startMen: d.men,
      guns: d.guns || 0,
      morale: 85 + (d.quality ? (d.quality - 1) * 40 : 0),
      status: d.arrive ? 'reserve' : 'ok',
      arrive: d.arrive || null,
      x, z, heading: d.side === 'A' ? 0 : Math.PI,
      formation: 'line',
      order: null,
      pendingOrder: null,
      task: { kind: 'hold' },
      lastHitT: -99, shockT: -99, nextThink: 0, fatigue: 0,
      lossLog: [], moving: false, firingAt: null, lastFireFx: -99, lastSmoke: -99,
      anchor: null, chargeStart: null,
    };
    u.morale = Math.min(100, u.morale);
    st.units.push(u);
    if (d.order) {
      u.order = { action: d.order, target: d.target || null, t: st.time, initial: true };
      if (!d.arrive) applyOrder(st, u, u.order);
    }
  }
  for (const side of ['A', 'B']) {
    const sd = scn.sides[side];
    if (sd.hqUnit) {
      const u = st.units.find((x) => x.side === side && x.name === sd.hqUnit);
      if (u) { st.sides[side].hqUnit = u.id; st.sides[side].hqX = u.x; st.sides[side].hqZ = u.z; }
    }
  }
  // propriétaires initiaux des points de repère
  for (const l of scn.landmarks) {
    let best = null, bd = 450;
    for (const u of st.units) {
      if (!active(u)) continue;
      const d = Math.hypot(u.x - l.x, u.z - l.z);
      if (d < bd) { bd = d; best = u.side; }
    }
    st.owners[l.id] = best;
  }
  for (const side of ['A', 'B']) {
    for (const u of st.units) if (u.side === side && active(u)) st.knowledge[side].own[u.id] = snapshot(st, u, 'initial');
    const sd = scn.sides[side];
    log(st, side, `${scn.name}, ${scn.date}. ${sd.leaderTitle[0].toUpperCase() + sd.leaderTitle.slice(1)} établit son quartier général : ${le(lm[sd.hq].name)}.`, 'info');
    log(st, side, `Le temps : ${weatherAt(scn, st.time).label.toLowerCase()}.`, 'info');
  }
  observe(st);
  return st;
}

/* ----------------------------- rapports ----------------------------- */
function snapshot(st, u, how = 'report') {
  return {
    t: st.time, how, x: Math.round(u.x), z: Math.round(u.z), men: Math.round(u.men), morale: Math.round(u.morale),
    status: u.status, task: describeTask(st, u),
  };
}

export function moraleWord(m, status) {
  if (status === 'routed') return 'en déroute';
  if (status === 'destroyed') return 'dispersée';
  if (status === 'captured') return 'amenée (prise)';
  if (m >= 80) return 'troupes fraîches et ardentes';
  if (m >= 62) return 'troupes fermes';
  if (m >= 45) return 'troupes éprouvées';
  return 'troupes ébranlées';
}

export function describeTask(st, u) {
  const lm = landmarksById(scnOf(st));
  const t = u.task || {};
  const name = (id) => (id && lm[id] ? lm[id].name : 'la position');
  switch (t.kind) {
    case 'march': return t.retreat ? `se replie sur ${le(name(t.lm))}` : `marche sur ${le(name(t.lm))}`;
    case 'assault': return u.type === 'cav' ? 'charge l\'ennemi' : 'à l\'assaut';
    case 'bombard': return `bombarde ${le(name(t.lm))}`;
    case 'flee': return 'en déroute';
    case 'occupy': return `occupe ${le(name(t.lm))}`;
    case 'hold': return 'tient sa position';
    default: return 'attend des ordres';
  }
}

/* ----------------------------- chemins ----------------------------- */
function edgeCost(scn, type, ax, az, bx, bz, isRoad) {
  const T = type === 'courier' ? { road: 1.6, woods: 0.6, ford: 0.5 } : TYPES[type];
  const len = Math.hypot(bx - ax, bz - az);
  if (scn.naval) return landHit(scn, ax, az, bx, bz) ? Infinity : len;
  let mult = isRoad ? 1 / T.road : (type === 'courier' ? 1.25 : 1);
  if (!isRoad) {
    let w = 0;
    for (let i = 1; i <= 4; i++) if (inWoods(scn, ax + ((bx - ax) * i) / 5, az + ((bz - az) * i) / 5)) w++;
    if (w) mult *= 1 + (w / 4) * (1 / T.woods - 1);
  }
  let cost = len * mult;
  for (const c of riverCrossings(scn, ax, az, bx, bz)) {
    if (c.bridge) continue;
    if (!T.ford) return Infinity;
    cost += 250 / T.ford;
  }
  const p = pondHit(scn, ax, az, bx, bz);
  if (p) {
    if (!p.frozen || type === 'art') return Infinity;
    cost += 600;
  }
  return cost;
}

const graphCache = new Map();
function landmarkGraph(scn, type) {
  const key = scn.id + ':' + type;
  if (graphCache.has(key)) return graphCache.get(key);
  const L = scn.landmarks;
  const roads = roadList(scn);
  const isRoad = (a, b) => roads.some((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
  const n = L.length;
  const W = Array.from({ length: n }, () => new Array(n).fill(Infinity));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const road = isRoad(L[i].id, L[j].id);
      const len = Math.hypot(L[i].x - L[j].x, L[i].z - L[j].z);
      if (!road && len > 1900) continue;
      if (L[i].type === 'pond' || L[j].type === 'pond') { if (!road) continue; }
      const c = edgeCost(scn, type, L[i].x, L[i].z, L[j].x, L[j].z, road);
      W[i][j] = W[j][i] = c;
    }
  }
  const g = { W, road: (i, j) => isRoad(L[i].id, L[j].id) };
  graphCache.set(key, g);
  return g;
}

// Renvoie une liste de points [{x,z,id?}] du départ (exclu) à l'arrivée (inclus).
export function planPath(scn, type, sx, sz, tx, tz) {
  const L = scn.landmarks;
  const n = L.length;
  const g = landmarkGraph(scn, type);
  const S = n, Tn = n + 1;
  const N = n + 2;
  const startCost = new Array(n), endCost = new Array(n);
  for (let i = 0; i < n; i++) {
    const ds = Math.hypot(L[i].x - sx, L[i].z - sz);
    const dt = Math.hypot(L[i].x - tx, L[i].z - tz);
    startCost[i] = ds < 2300 ? edgeCost(scn, type, sx, sz, L[i].x, L[i].z, ds < 60) : Infinity;
    endCost[i] = dt < 2300 ? edgeCost(scn, type, L[i].x, L[i].z, tx, tz, dt < 60) : Infinity;
  }
  const direct = edgeCost(scn, type, sx, sz, tx, tz, false);
  const D = new Array(N).fill(Infinity), P = new Array(N).fill(-1), done = new Array(N).fill(false);
  D[S] = 0;
  for (let it = 0; it < N; it++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < N; i++) if (!done[i] && D[i] < best) { best = D[i]; u = i; }
    if (u < 0 || u === Tn) break;
    done[u] = true;
    const relax = (v, c) => { if (c < Infinity && D[u] + c < D[v]) { D[v] = D[u] + c; P[v] = u; } };
    if (u === S) {
      for (let i = 0; i < n; i++) relax(i, startCost[i]);
      relax(Tn, direct);
    } else {
      for (let i = 0; i < n; i++) if (i !== u) relax(i, g.W[u][i]);
      relax(Tn, endCost[u]);
    }
  }
  if (D[Tn] === Infinity) return null;
  const nodes = [];
  for (let v = Tn; v !== S && v >= 0; v = P[v]) nodes.push(v);
  nodes.reverse();
  return nodes.map((v) => (v === Tn ? { x: tx, z: tz } : { x: L[v].x, z: L[v].z, id: L[v].id }));
}

/* ----------------------------- ordres ----------------------------- */
function slotNear(st, u, lmId) {
  const lm = landmarksById(scnOf(st))[lmId];
  const friends = st.units.filter((o) => o !== u && o.side === u.side && active(o) &&
    ((o.task && o.task.lm === lmId) || Math.hypot(o.x - lm.x, o.z - lm.z) < 200));
  const k = friends.length;
  if (k === 0) return { x: lm.x, z: lm.z };
  const a = k * 2.39996 + (u.side === 'A' ? 0 : Math.PI);
  const r = 110 + 35 * k;
  let x = lm.x + Math.cos(a) * r, z = lm.z + Math.sin(a) * r;
  const scn = scnOf(st);
  if (scn.naval && isLand(scn, x, z)) { x = lm.x; z = lm.z; }
  [x, z] = clampToMap(x, z);
  return { x, z };
}

function setMarch(st, u, lmId, then, extra = {}) {
  const scn = scnOf(st);
  const dest = lmId ? slotNear(st, u, lmId) : extra.dest;
  let path = planPath(scn, u.type, u.x, u.z, dest.x, dest.z);
  if (!path) path = [dest];
  u.task = { kind: 'march', lm: lmId, path, then, ...extra };
}

export function applyOrder(st, u, order) {
  const T = TYPES[u.type];
  const a = order.action;
  const lm = order.target;
  u.anchor = null;
  if (a === 'hold' || !lm) {
    const near = nearestLandmark(st, u.x, u.z);
    if (T.occupy && near && near.d < 230) u.task = { kind: 'occupy', lm: near.l.id };
    else u.task = { kind: 'hold' };
    return;
  }
  if (a === 'move') return setMarch(st, u, lm, 'hold');
  if (a === 'occupy') return setMarch(st, u, lm, T.occupy ? 'occupy' : 'hold');
  if (a === 'retreat') return setMarch(st, u, lm, T.occupy ? 'occupy' : 'hold', { retreat: true });
  if (a === 'bombard' || (a === 'attack' && u.type === 'art')) {
    u.task = { kind: 'bombard', lm };
    return;
  }
  if (a === 'attack') return setMarch(st, u, lm, T.occupy ? 'occupy' : 'hold', { attack: true });
}

export function nearestLandmark(st, x, z) {
  let best = null, bd = Infinity;
  for (const l of scnOf(st).landmarks) {
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < bd) { bd = d; best = l; }
  }
  return best ? { l: best, d: bd } : null;
}

export function couriersFree(st, side) {
  const busy = st.couriers.filter((c) => c.side === side && c.kind !== 'visit').length;
  return st.sides[side].couriers - busy;
}

// L'Empereur monte à cheval et va lui-même ranimer une troupe.
export const visitsLeft = (st, side) => (st.sides[side].visits || 0);
export const leaderAway = (st, side) => st.couriers.some((c) => c.side === side && c.kind === 'visit');
export function leaderVisit(st, side, unitId) {
  const u = unitById(st, unitId);
  if (!u || !active(u) || visitsLeft(st, side) <= 0 || leaderAway(st, side)) return null;
  st.sides[side].visits--;
  const order = { unitId, action: 'visit', target: null, id: 'o' + st.nextId++, side, written: st.time };
  const c = launchCourier(st, side, order, 'visit');
  return c;
}

// Une lettre intime part par le courrier de France ; la réponse viendra plus tard.
export function sendLetter(st, side, letter) {
  const sd = st.sides[side];
  sd.mail = sd.mail || [];
  const e = log(st, side, `${fmtTime(st.time)} — Un courrier part au grand galop, porteur d'une lettre ${letter.toWhom}.`, 'letter');
  e.letter = letter.text;
  e.out = true;
  sd.mail.push({ sentT: st.time, replyAt: st.time + 75 + Math.floor(rand(st) * 50), reply: letter.reply, from: letter.from, done: false });
}
export const letterPending = (st, side) => (st.sides[side].mail || []).some((m) => !m.done);

// Rédige un ordre : il partira par estafette dès qu'un cavalier est disponible.
export function issueOrder(st, side, order) {
  const o = { ...order, id: 'o' + st.nextId++, side, written: st.time };
  st.sides[side].queue.push(o);
  dispatchQueued(st, side);
  return o;
}

export function cancelQueued(st, side, orderId) {
  const q = st.sides[side].queue;
  const i = q.findIndex((o) => o.id === orderId);
  if (i >= 0) q.splice(i, 1);
}

function dispatchQueued(st, side) {
  const q = st.sides[side].queue;
  while (q.length && couriersFree(st, side) > 0) {
    const o = q.shift();
    launchCourier(st, side, o);
  }
}

function launchCourier(st, side, order, kind = 'courier') {
  const scn = scnOf(st);
  const u = unitById(st, order.unitId);
  const hq = hqPos(st, side);
  const type = scn.naval ? 'frigate' : 'courier';
  const path = planPath(scn, type, hq.x, hq.z, u.x, u.z) || [{ x: u.x, z: u.z }];
  const c = {
    id: 'c' + st.nextId++, side, unitId: u.id, order, x: hq.x, z: hq.z, path, from: null,
    phase: 'out', sentT: st.time, report: null, seg: null, kind,
  };
  st.couriers.push(c);
  const lenEst = path.reduce((acc, p, i) => acc + Math.hypot(p.x - (i ? path[i - 1].x : hq.x), p.z - (i ? path[i - 1].z : hq.z)), 0);
  const spd = scn.naval ? 130 : 300;
  const sd = scn.sides[side];
  if (kind === 'visit') {
    log(st, side, `${fmtTime(st.time)} — ${cap(sd.leaderTitle)} monte à cheval et, suivi de son escorte, part au galop rejoindre « ${u.name} ».`, 'order');
    return c;
  }
  const e = log(st, side, `${fmtTime(st.time)} — Une estafette part au galop pour « ${u.name} » (général ${u.gen.name}).`, 'order');
  e.letter = order.text || describeOrderShort(st, order);
  e.courierId = c.id;
  st.sides[side].sent.push({ courierId: c.id, orderId: order.id, unitId: u.id, action: order.action, target: order.target, sentT: st.time, expect: st.time + (2 * lenEst) / spd * 1.9 + 15, state: 'out', warned: false });
  return c;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* ----------------------------- visibilité ----------------------------- */
export function viewRange(st, spyglass = true) {
  const scn = scnOf(st);
  const w = weatherAt(scn, st.time);
  const base = spyglass ? 4200 : 1300;
  return base * w.vis * daylight(scn, st.time);
}

export function lineOfSight(st, ox, oz, oy, x, z, ty, maxRange) {
  const scn = scnOf(st);
  const d = Math.hypot(x - ox, z - oz);
  let range = maxRange;
  // fumée de la poudre
  for (const s of st.smoke) {
    const dd = distSegPoint(ox, oz, x, z, s.x, s.z);
    if (dd >= s.r) continue;
    // la ligne de visée passe-t-elle au-dessus du nuage ?
    const L2 = (x - ox) ** 2 + (z - oz) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((s.x - ox) * (x - ox) + (s.z - oz) * (z - oz)) / L2));
    const ly = oy + (ty - oy) * t;
    const gy = heightAt(scn, ox + (x - ox) * t, oz + (z - oz) * t);
    if (ly - gy > s.r * 0.6) continue;
    range *= 1 - 0.38 * s.dens;
  }
  if (d > range) return false;
  if (inWoods(scn, x, z) && d > 450) return false;
  if (scn.naval) return true;
  const steps = Math.max(6, Math.floor(d / 120));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const hy = heightAt(scn, ox + (x - ox) * t, oz + (z - oz) * t);
    const ly = oy + (ty - oy) * t;
    if (hy > ly + 2) return false;
  }
  return true;
}

function distSegPoint(ax, az, bx, bz, px, pz) {
  const dx = bx - ax, dz = bz - az;
  const L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(ax + t * dx - px, az + t * dz - pz);
}

export const EYE_HEIGHT = 70;

export function visibleFromHQ(st, side, x, z, spyglass = true) {
  const scn = scnOf(st);
  const hq = hqPos(st, side);
  const oy = heightAt(scn, hq.x, hq.z) + EYE_HEIGHT;
  const ty = heightAt(scn, x, z) + 18;
  return lineOfSight(st, hq.x, hq.z, oy, x, z, ty, viewRange(st, spyglass));
}

function observe(st) {
  for (const side of ['A', 'B']) {
    const K = st.knowledge[side];
    for (const u of st.units) {
      if (u.status === 'reserve') continue;
      if (!visibleFromHQ(st, side, u.x, u.z, true)) continue;
      if (u.side === side) {
        const prev = K.own[u.id];
        if (!active(u)) { if (prev) { prev.status = u.status; } continue; }
        K.own[u.id] = { ...snapshot(st, u, 'seen'), men: prev && prev.how !== 'seen' ? prev.men : Math.round(u.men / 100) * 100, morale: prev ? prev.morale : u.morale, task: prev ? prev.task : '' };
        if (prev && prev.status !== u.status && u.status === 'routed') log(st, side, `On voit à la longue-vue « ${u.name} » refluer en désordre !`, 'alarm');
      } else {
        const prev = K.enemy[u.id];
        const est = Math.round((u.men * (0.85 + 0.3 * rand(st))) / 100) * 100;
        if (!prev) log(st, side, `${fmtTime(st.time)} — On distingue à la longue-vue une troupe ennemie (${TYPES[u.type].label.toLowerCase()}, ~${est} hommes) près ${de(nearestLandmark(st, u.x, u.z).l.name)}.`, 'sight');
        const ident = true; // drapeaux et uniformes reconnus à la longue-vue
        K.enemy[u.id] = { t: st.time, x: Math.round(u.x), z: Math.round(u.z), type: u.type, men: est, status: u.status, name: u.name, nation: u.nation, ident };
      }
    }
  }
}

/* ----------------------------- simulation ----------------------------- */
export function stepTurn(st, onTick) {
  // Joue jusqu'à la fin du tour courant. onTick(st, fx) est appelé à chaque pas.
  while (st.time < st.turnEnd - 1e-6 && !st.result) {
    const fx = step(st);
    if (onTick) onTick(st, fx);
  }
}

export function endTurnIfDone(st) {
  if (st.time >= st.turnEnd - 1e-6 && !st.result) {
    st.turn++;
    st.turnEnd = st.time + scnOf(st).turnMinutes;
    return true;
  }
  return false;
}

export function step(st) {
  const scn = scnOf(st);
  const fx = [];
  const dt = DT;
  const prevMinute = Math.floor(st.time);
  st.time += dt;
  const w = weatherAt(scn, st.time);

  // météo : annonce des changements
  const wPrev = weatherAt(scn, st.time - dt);
  if (wPrev !== w) log(st, 'both', `${fmtTime(st.time)} — ${w.label}.`, 'weather');

  // renforts
  for (const u of st.units) {
    if (u.status === 'reserve' && st.time >= u.arrive) {
      u.status = 'ok';
      log(st, u.side, `${fmtTime(st.time)} — « ${u.name} » arrive sur le champ de bataille.`, 'report');
      st.knowledge[u.side].own[u.id] = snapshot(st, u, 'report');
      if (u.order) applyOrder(st, u, u.order);
    }
  }

  // ordres en cours de compréhension
  for (const u of st.units) {
    if (u.pendingOrder && st.time >= u.pendingOrder.at) {
      const o = u.pendingOrder.order;
      u.pendingOrder = null;
      if (fighting(u)) { u.order = { action: o.action, target: o.target, t: st.time }; applyOrder(st, u, u.order); }
    }
  }

  for (const side of ['A', 'B']) dispatchQueued(st, side);

  // réflexion autonome des généraux
  for (const u of st.units) {
    if (!fighting(u)) continue;
    if (st.time >= u.nextThink) { think(st, u); u.nextThink = st.time + 2 + rand(st); }
  }

  // mouvements
  for (const u of st.units) if (active(u)) moveUnit(st, u, dt, w, fx);

  // combats
  combat(st, dt, w, fx);

  // estafettes
  couriers(st, dt, w, fx);

  // fumée
  for (const s of st.smoke) {
    s.life -= dt;
    s.r += dt * 6;
    s.x += Math.sin((scn.wind.dir * Math.PI) / 180 + Math.PI) * scn.wind.speed * 14 * dt;
    s.z -= Math.cos((scn.wind.dir * Math.PI) / 180 + Math.PI) * scn.wind.speed * 14 * dt;
    s.dens = Math.max(0, Math.min(1, s.life / 4));
  }
  st.smoke = st.smoke.filter((s) => s.life > 0);

  // contrôle des positions
  if (Math.floor(st.time) !== prevMinute) {
    control(st);
    observe(st);
    checkSent(st);
    for (const side of ['A', 'B']) {
      for (const m of st.sides[side].mail || []) {
        if (m.done || st.time < m.replyAt) continue;
        m.done = true;
        const e = log(st, side, m.from === 'de Vienne' ? `${fmtTime(st.time)} — Le courrier de Vienne est de retour.` : `${fmtTime(st.time)} — Un courrier poudreux arrive : une lettre ${m.from} !`, 'letter');
        e.letter = m.reply;
        fx.push({ type: 'mail', side });
      }
    }
    checkEnd(st);
  }
  if (st.time >= scn.end - 1e-6 && !st.result) finish(st, 'time');
  return fx;
}

function enemiesOf(st, u) {
  return st.units.filter((o) => o.side !== u.side && active(o));
}

function nearestEnemy(st, u, maxD, filter) {
  let best = null, bd = maxD;
  for (const o of st.units) {
    if (o.side === u.side || !active(o)) continue;
    if (filter && !filter(o)) continue;
    const d = dist(u, o);
    if (d < bd) { bd = d; best = o; }
  }
  return best ? { u: best, d: bd } : null;
}

function think(st, u) {
  const scn = scnOf(st);
  const w = weatherAt(scn, st.time);
  const g = u.gen;
  const T = TYPES[u.type];
  const aware = (u.type === 'cav' ? 1300 : 950) * Math.sqrt(w.vis * daylight(scn, st.time));
  const order = u.order ? u.order.action : null;
  const steadfast = order === 'hold' || order === 'occupy' || order === 'retreat';
  const t = u.task;

  // cavalerie essoufflée
  u.fatigue = Math.max(0, u.fatigue - 0.12);

  if (t.kind === 'march' && !t.retreat) {
    // ennemi qui barre la route
    const e = nearestEnemy(st, u, 300, (o) => o.status !== 'routed');
    if (e) {
      const ratio = u.men * u.quality * T.melee / Math.max(1, e.u.men * e.u.quality * TYPES[e.u.type].melee);
      const boldness = g.aggr * 0.6 + g.autonomy * 0.3 + rand(st) * 0.4 + (t.attack ? 0.4 : 0);
      if (u.type !== 'art' && (t.attack || ratio > 0.7) && boldness > 0.55) {
        startAssault(st, u, e.u, t.lm);
      } else {
        u.task = { kind: 'hold', blockedFrom: t };
        if (st.humans.includes(u.side) && rand(st) < 0.5) log(st, u.side, `${fmtTime(st.time)} — Rumeur : « ${u.name} » se serait arrêtée devant l'ennemi.`, 'rumor');
      }
    }
    return;
  }

  if (t.kind === 'march' && t.attack) return;

  if (t.kind === 'hold' || t.kind === 'occupy' || t.kind === 'idle') {
    // reprise de marche si l'obstacle a disparu
    if (t.blockedFrom && !nearestEnemy(st, u, 380, (o) => o.status !== 'routed')) {
      u.task = t.blockedFrom; u.task.path = planPath(scn, u.type, u.x, u.z, u.task.path[u.task.path.length - 1].x, u.task.path[u.task.path.length - 1].z) || u.task.path;
      return;
    }
    // ordre d'attaquer une position : chercher l'ennemi
    if (u.order && u.order.action === 'attack' && t.kind !== 'march') {
      const lm = landmarksById(scn)[u.order.target];
      if (lm) {
        const e = nearestEnemy(st, u, 900, (o) => o.status !== 'routed' && Math.hypot(o.x - lm.x, o.z - lm.z) < 500);
        if (e && u.type !== 'art') { startAssault(st, u, e.u, lm.id); return; }
      }
    }
    // initiative du général
    const initiative = g.autonomy * (0.4 + g.aggr) * (rand(st) + 0.3);
    if (u.type === 'cav') {
      const prey = nearestEnemy(st, u, aware, (o) => o.status === 'routed' || o.type === 'art' || (o.morale < 50 && o.type !== 'cav') || (o.task && o.task.kind === 'march' && o.type === 'inf'));
      if (prey && u.fatigue < 0.4 && initiative > (steadfast ? 0.9 : 0.45)) {
        if (st.humans.includes(u.side)) log(st, u.side, `${fmtTime(st.time)} — Le général ${g.name} lance « ${u.name} » à la charge de sa propre initiative.`, 'report');
        startAssault(st, u, prey.u, null);
        return;
      }
    }
    if (u.type === 'inf' && !steadfast) {
      const prey = nearestEnemy(st, u, 450, (o) => o.status !== 'routed' && o.men < u.men * 0.6);
      if (prey && initiative > 0.55) { startAssault(st, u, prey.u, null); return; }
    }
    if (u.type === 'art' && !steadfast) {
      const inRange = nearestEnemy(st, u, T.range);
      const far = nearestEnemy(st, u, 2200);
      if (!inRange && far && initiative > 0.5) {
        const dx = far.u.x - u.x, dz = far.u.z - u.z, d = far.d;
        const go = d - 950;
        setMarch(st, u, null, 'hold', { dest: { x: u.x + (dx / d) * go, z: u.z + (dz / d) * go } });
        return;
      }
    }
    // repli prudent sous le feu de l'artillerie quand le moral flanche
    if (u.morale < 45 && st.time - u.lastHitT < 2 && g.autonomy > 0.6 && order !== 'hold' && u.type !== 'cav') {
      const hq = hqPos(st, u.side);
      const d = Math.hypot(hq.x - u.x, hq.z - u.z) || 1;
      setMarch(st, u, null, 'hold', { dest: { x: u.x + ((hq.x - u.x) / d) * 350, z: u.z + ((hq.z - u.z) / d) * 350 }, retreat: true });
      if (st.humans.includes(u.side)) log(st, u.side, `${fmtTime(st.time)} — Le général ${g.name} fait reculer « ${u.name} » hors de portée.`, 'report');
    }
  }
}

function startAssault(st, u, target, lmId) {
  if (u.type === 'cav' && !u.anchor) u.anchor = { x: u.x, z: u.z };
  u.task = { kind: 'assault', target: target.id, lm: lmId };
  u.chargeStart = st.time;
}

function speedOf(st, u, w) {
  const scn = scnOf(st);
  const T = TYPES[u.type];
  let v = T.speed;
  if (scn.naval) {
    const wd = (scn.wind.dir * Math.PI) / 180;
    const fx = Math.sin(wd), fz = -Math.cos(wd); // direction d'où vient le vent
    const hx = Math.sin(u.heading), hz = -Math.cos(u.heading);
    const ang = Math.acos(Math.max(-1, Math.min(1, hx * fx + hz * fz)));
    const sail = ang < 0.8 ? 0.25 : 0.55 + 0.45 * Math.sin(ang);
    return v * sail * (0.6 + scn.wind.speed * 0.7) * (u.status === 'routed' ? 0.8 : 1);
  }
  const roadF = nearRoad(scn, u.x, u.z, 45) ? T.road : 1;
  const woodsF = inWoods(scn, u.x, u.z) ? T.woods : 1;
  let fordF = 1;
  for (const r of scn.rivers) if (distToPolyline(u.x, u.z, r.pts) < r.width * 1.6 && !scn.landmarks.some((l) => l.type === 'bridge' && Math.hypot(l.x - u.x, l.z - u.z) < 170)) fordF = T.ford || 0.2;
  v *= Math.max(roadF * woodsF, 0.25) * fordF * (u.type === 'art' ? w.mud * w.mud : w.mud);
  if (u.status === 'routed') v *= 1.15;
  if (u.formation === 'square') v *= 0.3;
  if (u.type === 'cav' && u.task.kind === 'assault' && st.time - u.chargeStart < 3) v *= 1.6 * (1 - u.fatigue * 0.5);
  return v * (1 - u.fatigue * 0.3);
}

function moveUnit(st, u, dt, w, fx) {
  const scn = scnOf(st);
  u.moving = false;
  let tx = null, tz = null;
  const t = u.task;
  if (u.status === 'routed') {
    // fuite vers le QG, à l'écart de l'ennemi
    const hq = hqPos(st, u.side);
    const e = nearestEnemy(st, u, 900);
    let dx = hq.x - u.x, dz = hq.z - u.z;
    const dh = Math.hypot(dx, dz) || 1;
    dx /= dh; dz /= dh;
    if (e) { const de = e.d || 1; dx += ((u.x - e.u.x) / de) * 1.2; dz += ((u.z - e.u.z) / de) * 1.2; }
    if (dh < 250 && (!e || e.d > 600)) { dx = 0; dz = 0; }
    const m = Math.hypot(dx, dz);
    if (m > 0.01) { tx = u.x + (dx / m) * 200; tz = u.z + (dz / m) * 200; }
  } else if (t.kind === 'march') {
    while (t.path.length && Math.hypot(t.path[0].x - u.x, t.path[0].z - u.z) < 12) t.path.shift();
    if (!t.path.length) {
      if (t.then === 'occupy' && t.lm) u.task = { kind: 'occupy', lm: t.lm };
      else if (t.attack && t.lm) u.task = { kind: 'hold', lm: t.lm };
      else u.task = { kind: 'hold', lm: t.lm };
      if (t.retreat) u.morale = Math.min(100, u.morale + 5);
      if (t.rally) u.anchor = null;
    } else { tx = t.path[0].x; tz = t.path[0].z; }
  } else if (t.kind === 'assault') {
    const e = unitById(st, t.target);
    if (!e || !active(e) || (e.status === 'routed' && u.type !== 'cav') || (e.status === 'routed' && st.time - u.chargeStart > 6)) {
      endAssault(st, u);
    } else if (dist(u, e) > 45) { tx = e.x; tz = e.z; }
    if (u.type === 'cav' && st.time - u.chargeStart > 9) endAssault(st, u);
  } else if (t.kind === 'bombard') {
    const lm = landmarksById(scn)[t.lm];
    const d = Math.hypot(lm.x - u.x, lm.z - u.z);
    if (d > 1000) {
      // s'approcher à 900 m
      if (!t.path || !t.path.length) {
        const dd = d || 1;
        t.path = planPath(scn, u.type, u.x, u.z, lm.x + ((u.x - lm.x) / dd) * 880, lm.z + ((u.z - lm.z) / dd) * 880) || [];
      }
      while (t.path.length && Math.hypot(t.path[0].x - u.x, t.path[0].z - u.z) < 12) t.path.shift();
      if (t.path.length) { tx = t.path[0].x; tz = t.path[0].z; }
    } else t.path = [];
  }

  if (tx !== null) {
    const dx = tx - u.x, dz = tz - u.z;
    const d = Math.hypot(dx, dz);
    if (d > 1) {
      u.heading = Math.atan2(dx, -dz);
      const v = speedOf(st, u, w) * dt;
      const k = Math.min(1, v / d);
      let nx = u.x + dx * k, nz = u.z + dz * k;
      if (scn.naval && isLand(scn, nx, nz)) { nx = u.x; nz = u.z; }
      [nx, nz] = clampToMap(nx, nz);
      u.moving = Math.hypot(nx - u.x, nz - u.z) > 0.5;
      u.x = nx; u.z = nz;
    }
  }

  // formation
  if (u.type === 'inf' && u.status !== 'routed') {
    const cav = nearestEnemy(st, u, 420, (o) => o.type === 'cav' && o.status !== 'routed');
    const cover = u.task.kind === 'occupy' && inCover(st, u);
    if (cav && !cover) u.formation = 'square';
    else if (u.moving) u.formation = 'column';
    else u.formation = 'line';
  } else u.formation = u.moving ? 'column' : 'line';
  if (u.status === 'routed') u.formation = 'rout';
}

function endAssault(st, u) {
  const lmId = u.task.lm;
  if (u.type === 'cav') {
    const back = u.anchor || { x: u.x, z: u.z };
    u.fatigue = Math.min(1, u.fatigue + 0.7);
    setMarch(st, u, null, 'hold', { dest: back, rally: true });
    return;
  }
  if (lmId && TYPES[u.type].occupy) setMarch(st, u, lmId, 'occupy');
  else u.task = { kind: 'hold' };
}

function inCover(st, u) {
  const lm = landmarksById(scnOf(st));
  const l = u.task.lm && lm[u.task.lm];
  if (!l) return false;
  if (!['farm', 'village', 'chateau', 'inn', 'chapel', 'mill', 'wood'].includes(l.type)) return false;
  return Math.hypot(l.x - u.x, l.z - u.z) < 240;
}

function combat(st, dt, w, fx) {
  const scn = scnOf(st);
  const dmg = new Map();
  const add = (u, n, src) => {
    dmg.set(u, (dmg.get(u) || 0) + n);
    if (src) u.lastAttacker = src.side;
  };
  const units = st.units.filter(fighting);

  for (const u of units) {
    u.firingAt = null;
    const T = TYPES[u.type];
    if (!T.range) continue;
    if (u.type === 'art' && u.moving) continue;
    if (u.task.kind === 'march' && u.task.retreat) continue;
    let tgt = null, bd = T.range;
    // cible préférée : ennemis près du point bombardé
    const pref = u.task.kind === 'bombard' ? landmarksById(scn)[u.task.lm] : null;
    for (const o of st.units) {
      if (o.side === u.side || !active(o)) continue;
      let d = dist(u, o);
      if (d > T.range) continue;
      if (pref && Math.hypot(o.x - pref.x, o.z - pref.z) < 450) d *= 0.4;
      if (d < bd) { bd = d; tgt = o; }
    }
    if (!tgt) continue;
    const d = dist(u, tgt);
    if (!scn.naval && u.type === 'art') {
      const oy = heightAt(scn, u.x, u.z) + 8, ty = heightAt(scn, tgt.x, tgt.z) + 8;
      if (!lineOfSight(st, u.x, u.z, oy, tgt.x, tgt.z, ty, T.range * 1.5)) continue;
    }
    u.firingAt = tgt.id;
    const tc = targetCover(st, tgt);
    const mf = 0.55 + u.morale / 220;
    let n = 0;
    if (u.type === 'inf') {
      const form = u.formation === 'line' ? 1 : u.formation === 'square' ? 0.45 : 0.35;
      const df = d < 80 ? 1.15 : 1 - (d - 80) / 250;
      const wet = w.kind === 'rain' ? 0.7 : 1;
      n = u.men * 0.0042 * df * form * mf * u.quality * tc * wet;
    } else if (u.type === 'art') {
      const guns = Math.max(1, u.guns * (u.men / u.maxMen));
      const per = d < 450 ? 3.2 : d < 900 ? 1.5 : 0.8;
      const dens = tgt.formation === 'square' ? 1.7 : tgt.formation === 'column' ? 1.35 : tgt.type === 'cav' ? 1.2 : 1;
      const mud = d < 450 ? 1 : 0.4 + 0.6 * w.mud; // les boulets s'enfoncent dans la boue
      n = guns * per * dens * tc * mud * mf * u.quality * 0.22;
    } else {
      const guns = u.guns * (u.men / u.maxMen);
      const per = d < 200 ? 16 : d < 380 ? 8 : 4;
      n = guns * per * mf * u.quality * 0.22;
    }
    add(tgt, n * LETHALITY * dt * (0.8 + rand(st) * 0.4), u);
    if (st.time - u.lastFireFx > (u.type === 'inf' ? 0.5 : 0.35)) {
      u.lastFireFx = st.time;
      fx.push({ type: 'fire', id: u.id, kind: u.type, x: u.x, z: u.z, tx: tgt.x, tz: tgt.z });
    }
    if (st.time - u.lastSmoke > (u.type === 'inf' ? 1.5 : 1)) {
      u.lastSmoke = st.time;
      const r = u.type === 'inf' ? 70 : u.type === 'art' ? 120 : 140;
      st.smoke.push({ x: u.x + (rand(st) - 0.5) * 60, z: u.z + (rand(st) - 0.5) * 60, r, life: u.type === 'inf' ? 3.5 : 6, dens: 1 });
    }
  }

  // mêlées
  const pairs = [];
  for (const u of units) {
    if (u.task.kind !== 'assault') continue;
    const e = unitById(st, u.task.target);
    if (!e || !active(e)) continue;
    if (dist(u, e) < 70) pairs.push([u, e]);
  }
  for (const [a, d] of pairs) {
    if (!fighting(a)) continue;
    const pa = meleePower(st, a, d, true);
    const pd = meleePower(st, d, a, false);
    add(d, pa * 0.018 * LETHALITY * dt * (0.8 + rand(st) * 0.4), a);
    add(a, pd * 0.018 * LETHALITY * dt * (0.8 + rand(st) * 0.4), d);
    a.morale -= dt * 3 * Math.min(3, pd / Math.max(1, pa));
    d.morale -= dt * 3 * Math.min(3, pa / Math.max(1, pd));
    if (rand(st) < 0.25) fx.push({ type: 'melee', x: (a.x + d.x) / 2, z: (a.z + d.z) / 2 });
    if (d.type === 'art' && st.time - (d.lastSpiked || -99) > 5) d.lastSpiked = st.time;
  }

  // application des pertes et moral
  for (const [u, n0] of dmg) {
    const n = Math.min(u.men, n0);
    if (n <= 0) continue;
    const before = u.men;
    u.men -= n;
    st.stats[u.side].lost += n;
    u.lastHitT = st.time;
    u.lossLog.push([st.time, n]);
    const res = u.gen.moral * u.quality * (u.inspiredUntil > st.time ? 1.4 : 1);
    u.morale -= ((n / before) * 100 * 1.9) / res;
    // grosse perte d'un coup
    u.lossLog = u.lossLog.filter((e) => st.time - e[0] < 10);
    const recent = u.lossLog.reduce((s, e) => s + e[1], 0);
    if (recent > before * 0.11 && st.time - u.shockT > 12) {
      u.shockT = st.time;
      u.morale -= 16 / res;
      fx.push({ type: 'shock', id: u.id });
    }
  }

  for (const u of st.units) {
    if (!active(u)) continue;
    const T = TYPES[u.type];
    // récupération
    if (st.time - u.lastHitT > 4) {
      const cap = 100 - 55 * (1 - u.men / u.maxMen);
      const rate = (u.status === 'routed' ? 1.8 : 1.1) * u.gen.moral * w.moraleRegen * (u.inspiredUntil > st.time ? 1.8 : 1);
      if (u.morale < cap) u.morale = Math.min(cap, u.morale + rate * dt);
    }
    u.morale = Math.max(0, Math.min(100, u.morale));
    if (u.status === 'routed') {
      const e = nearestEnemy(st, u, 550, (o) => o.status !== 'routed');
      if (u.morale >= 46 && !e) {
        u.status = 'ok';
        u.task = { kind: 'hold' };
        u.order = null;
        log(st, u.side, `${fmtTime(st.time)} — « ${u.name} » s'est ralliée autour de son drapeau.`, 'report');
        st.knowledge[u.side].own[u.id] = snapshot(st, u, 'report');
      }
    } else if (u.morale < 20) {
      u.status = 'routed';
      u.task = { kind: 'flee' };
      u.pendingOrder = null;
      fx.push({ type: 'rout', id: u.id });
      const lmn = nearestLandmark(st, u.x, u.z);
      if (u.lastAttacker) log(st, u.lastAttacker, `${fmtTime(st.time)} — Près ${de(lmn.l.name)}, une troupe ennemie se débande !`, 'report');
    } else {
      u.status = u.morale < 45 ? 'shaken' : 'ok';
    }
    const floor = u.type === 'ship' || u.type === 'frigate' ? 0.38 : 0.2;
    if (u.men < u.maxMen * floor) {
      const naval = u.type === 'ship' || u.type === 'frigate';
      const e = nearestEnemy(st, u, 400);
      u.status = naval && e ? 'captured' : 'destroyed';
      if (naval && e) st.stats[e.u.side].captured++;
      u.task = { kind: 'none' };
      fx.push({ type: 'destroyed', id: u.id });
      log(st, 'both', `${fmtTime(st.time)} — ${u.side === 'A' ? '' : ''}« ${u.name} » ${u.status === 'captured' ? 'a amené son pavillon' : "n'existe plus comme troupe constituée"}.`, 'alarm');
    }
  }
}

function targetCover(st, u) {
  if (u.task.kind === 'occupy' && inCover(st, u)) return 0.5;
  if (inWoods(scnOf(st), u.x, u.z)) return 0.7;
  return 1;
}

function meleePower(st, u, vs, attacking) {
  const T = TYPES[u.type];
  let p = u.men * T.melee * u.quality * (0.45 + u.morale / 100);
  if (u.type === 'cav') {
    if (attacking && st.time - u.chargeStart < 3) p *= 2.1 * (1 - u.fatigue * 0.6);
    if (vs.type === 'inf' && vs.formation === 'square') p *= 0.25;
  }
  if (u.type === 'inf' && u.formation === 'square' && vs.type === 'cav') p *= 1.6;
  if (!attacking && u.task.kind === 'occupy' && inCover(st, u)) p *= 2.0;
  if (!attacking && u.formation === 'column' && vs.type === 'cav') p *= 0.6;
  return p;
}

/* ----------------------------- estafettes ----------------------------- */
function segKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }

function couriers(st, dt, w, fx) {
  const scn = scnOf(st);
  const keep = [];
  for (const c of st.couriers) {
    const side = c.side;
    const hq = hqPos(st, side);
    const u = unitById(st, c.unitId);
    // capture par l'ennemi
    let captured = null;
    if (c.kind !== 'visit') for (const e of st.units) {
      if (e.side === side || !fighting(e)) continue;
      const R = e.type === 'cav' ? 360 : e.type === 'frigate' ? 380 : scn.naval ? 260 : 210;
      if (Math.hypot(e.x - c.x, e.z - c.z) < R && rand(st) < (e.type === 'cav' ? 0.35 : 0.2)) { captured = e; break; }
    }
    if (captured) {
      st.stats[side].couriersLost++;
      const s = st.sides[side].sent.find((x) => x.courierId === c.id);
      if (s) s.state = 'lost';
      if (c.phase === 'out') {
        log(st, captured.side, `${fmtTime(st.time)} — « ${captured.name} » a intercepté une estafette ennemie. Elle portait : « ${c.order.text || describeOrderShort(st, c.order)} »`, 'intel');
      } else {
        log(st, captured.side, `${fmtTime(st.time)} — « ${captured.name} » a capturé un aide de camp ennemi qui rentrait à son quartier général.`, 'intel');
      }
      fx.push({ type: 'courierLost', id: c.id, x: c.x, z: c.z });
      continue;
    }

    let target = null;
    if (c.phase === 'out') {
      if (!u || !active(u)) {
        c.phase = 'back';
        c.report = { unitId: c.unitId, gone: true };
        c.path = planPath(scn, scn.naval ? 'frigate' : 'courier', c.x, c.z, hq.x, hq.z) || [{ x: hq.x, z: hq.z }];
      } else {
        while (c.path.length && Math.hypot(c.path[0].x - c.x, c.path[0].z - c.z) < 10) {
          c.from = c.path[0].id || null;
          c.path.shift();
        }
        if (!c.path.length) {
          if (Math.hypot(u.x - c.x, u.z - c.z) < 35) {
            deliver(st, c, u);
            if (c.fxCheer) { fx.push({ type: 'cheer', x: u.x, z: u.z }); c.fxCheer = false; }
            c.phase = 'back';
            c.path = planPath(scn, scn.naval ? 'frigate' : 'courier', c.x, c.z, hq.x, hq.z) || [{ x: hq.x, z: hq.z }];
          } else target = { x: u.x, z: u.z };
        } else target = c.path[0];
      }
    }
    if (c.phase === 'back') {
      while (c.path.length && Math.hypot(c.path[0].x - c.x, c.path[0].z - c.z) < 10) { c.from = c.path[0].id || null; c.path.shift(); }
      if (!c.path.length) {
        if (Math.hypot(hq.x - c.x, hq.z - c.z) < 35) { homecoming(st, c); continue; }
        target = hq;
      } else target = c.path[0];
    }
    if (target) {
      // deux estafettes au plus sur une même route : on attend son tour à l'embranchement
      const key = c.from && target.id ? segKey(c.from, target.id) : null;
      if (key && c.seg !== key && c.kind !== 'visit') {
        const n = st.couriers.filter((o) => o !== c && o.seg === key).length;
        if (n >= 2) { c.waiting = true; keep.push(c); continue; }
        c.seg = key;
      } else if (!key) c.seg = null;
      c.waiting = false;
      const dx = target.x - c.x, dz = target.z - c.z;
      const d = Math.hypot(dx, dz);
      let v;
      if (scn.naval) v = 135;
      else v = (nearRoad(scn, c.x, c.z, 45) ? 330 : 230) * (inWoods(scn, c.x, c.z) ? 0.6 : 1) * w.mud;
      v *= daylight(scn, st.time) < 0.3 ? 0.6 : 1;
      if (c.kind === 'visit') v *= 0.8;
      const k = Math.min(1, (v * dt) / (d || 1));
      c.x += dx * k; c.z += dz * k;
      c.heading = Math.atan2(dx, -dz);
    }
    keep.push(c);
  }
  st.couriers = keep;
}

export function describeOrderShort(st, o) {
  const lm = landmarksById(scnOf(st));
  const u = unitById(st, o.unitId);
  const tgt = o.target && lm[o.target] ? ' ' + lm[o.target].name : '';
  return `${u ? u.name : '?'} : ${ACTIONS[o.action].label.toLowerCase()}${tgt}`;
}

function harangue(st, c, u) {
  const scn = scnOf(st);
  const sd = scn.sides[c.side];
  const boosted = [];
  for (const v of st.units) {
    if (v.side !== c.side || !active(v)) continue;
    const d = Math.hypot(v.x - u.x, v.z - u.z);
    if (v !== u && d > 650) continue;
    const gain = v === u ? 28 : 14;
    v.morale = Math.min(100, v.morale + gain);
    v.inspiredUntil = st.time + (v === u ? 60 : 40);
    if (v.status === 'routed' && !nearestEnemy(st, v, 350, (o) => o.status !== 'routed')) {
      v.morale = Math.max(v.morale, 52);
      v.status = 'ok'; v.task = { kind: 'hold' }; v.order = null;
    } else if (v.status !== 'routed') v.status = v.morale < 45 ? 'shaken' : 'ok';
    boosted.push(v);
  }
  const cry = sd.nation === 'fr' ? '« Vive l\'Empereur ! »' : sd.nation === 'gb' ? '« Hurrah ! »' : sd.nation === 'ru' ? '« Ourra ! »' : '« Hurra ! »';
  const others = boosted.length - 1;
  log(st, c.side, `${fmtTime(st.time)} — ${cap(sd.leaderTitle)} passe au pas devant le front de « ${u.name} », ${sd.nation === 'fr' ? "dit quelques mots aux grenadiers, pince l'oreille d'un vieux sergent" : 'salue les hommes de son chapeau et leur parle de leur pays'}. ${cry} Les shakos se lèvent au bout des baïonnettes${others > 0 ? ` ; ${others} troupe${others > 1 ? 's' : ''} voisine${others > 1 ? 's' : ''} reprenne${others > 1 ? 'nt' : ''} courage à son passage` : ''}.`, 'report');
  c.report = { unitId: u.id, snap: snapshot(st, u), near: [], visit: true };
  c.fxCheer = true;
}

function deliver(st, c, u) {
  const scn = scnOf(st);
  const o = c.order;
  if (c.kind === 'visit') { harangue(st, c, u); c.deliveredT = st.time; return; }
  if (u.status === 'routed') {
    c.report = { unitId: u.id, snap: snapshot(st, u), note: `L'estafette a trouvé « ${u.name} » en pleine déroute : l'ordre n'a pu être exécuté.` };
  } else {
    const delay = 2 + 4 * (1.2 - u.gen.autonomy) * (rand(st) * 0.5 + 0.75);
    u.pendingOrder = { order: o, at: st.time + delay };
    const near = [];
    for (const e of st.units) {
      if (e.side === u.side || !active(e)) continue;
      if (dist(e, u) < 900 * weatherAt(scn, st.time).vis) near.push({ id: e.id, x: Math.round(e.x), z: Math.round(e.z), type: e.type, men: Math.round(e.men / 100) * 100, status: e.status, name: e.name, nation: e.nation, ident: true });
    }
    c.report = { unitId: u.id, snap: snapshot(st, u), near, ack: true };
  }
  c.deliveredT = st.time;
  const s = st.sides[c.side].sent.find((x) => x.courierId === c.id);
  if (s) { s.state = 'delivered'; s.deliveredT = st.time; }
}

function homecoming(st, c) {
  const side = c.side;
  const K = st.knowledge[side];
  const s = st.sides[side].sent.find((x) => x.courierId === c.id);
  if (s) s.state = 'back';
  const r = c.report;
  const u = unitById(st, c.unitId);
  const T = (x) => fmtTime(x);
  if (!r || r.gone) {
    log(st, side, `${T(st.time)} — L'estafette rentre bredouille : « ${u ? u.name : '?'} » est introuvable, sans doute dispersée.`, 'alarm');
    if (u) K.own[u.id] = { ...(K.own[u.id] || {}), t: st.time, status: u.status, how: 'report' };
    return;
  }
  K.own[r.unitId] = { ...r.snap, how: 'report' };
  const sn = r.snap;
  if (r.visit) {
    const sd = scnOf(st).sides[side];
    log(st, side, `${T(st.time)} — ${cap(sd.leaderTitle)} est de retour sous sa tente. Il a vu « ${u.name} » de ses yeux : ${sn.men.toLocaleString('fr-FR')} hommes, ${moraleWord(sn.morale, sn.status)}. Il lui reste ${visitsLeft(st, side)} visite${visitsLeft(st, side) > 1 ? 's' : ''} à faire aujourd'hui.`, 'report');
    return;
  }
  if (r.note) {
    log(st, side, `${T(st.time)} — ${r.note}`, 'alarm');
  } else {
    const lmn = nearestLandmark(st, sn.x, sn.z).l.name;
    const gen = u.gen.name;
    log(st, side, `${T(st.time)} — Retour de l'estafette (ordre remis à ${T(c.deliveredT)}). Le général ${gen} rend compte : « ${u.name}, près ${de(lmn)}, ${sn.men.toLocaleString('fr-FR')} hommes, ${moraleWord(sn.morale, sn.status)}. ${r.near.length ? `L'ennemi est en vue : ${r.near.length} troupe${r.near.length > 1 ? 's' : ''}.` : "Pas d'ennemi en vue."} »`, 'report');
  }
  for (const e of r.near || []) K.enemy[e.id] = { t: c.deliveredT, ...e };
}

function checkSent(st) {
  for (const side of ['A', 'B']) {
    for (const s of st.sides[side].sent) {
      if ((s.state === 'out' || s.state === 'lost' || s.state === 'delivered') && !s.warned && st.time > s.expect) {
        s.warned = true;
        const u = unitById(st, s.unitId);
        log(st, side, `${fmtTime(st.time)} — L'estafette partie à ${fmtTime(s.sentT)} vers « ${u ? u.name : '?'} » n'est toujours pas revenue…`, 'alarm');
      }
    }
  }
}

/* ----------------------------- positions & fin ----------------------------- */
function control(st) {
  const scn = scnOf(st);
  for (const l of scn.landmarks) {
    const R = scn.naval ? 450 : 260;
    const present = { A: 0, B: 0 };
    for (const u of st.units) {
      if (!fighting(u)) continue;
      const can = scn.naval ? u.type === 'ship' : TYPES[u.type].occupy;
      if (!can) continue;
      if (Math.hypot(u.x - l.x, u.z - l.z) < R) present[u.side] += u.men;
    }
    let owner = st.owners[l.id];
    if (present.A && !present.B) owner = 'A';
    else if (present.B && !present.A) owner = 'B';
    if (owner !== st.owners[l.id]) {
      const was = st.owners[l.id];
      st.owners[l.id] = owner;
      if (l.vp) {
        log(st, owner, `${fmtTime(st.time)} — Nos troupes sont maîtresses ${de(l.name)} !`, 'report');
        if (was) log(st, was, `${fmtTime(st.time)} — On rapporte que l'ennemi s'est emparé ${de(l.name)}.`, 'alarm');
      }
    }
  }
}

export function armyState(st, side) {
  let total = 0, lost = 0, routed = 0;
  for (const u of st.units) {
    if (u.side !== side || u.status === 'reserve') continue;
    total += u.startMen;
    lost += u.startMen - u.men;
    if (u.status === 'routed' || u.status === 'destroyed' || u.status === 'captured') routed += u.men;
  }
  return { total, lost, routed, broken: total > 0 && (lost + routed * 0.5) / total > 0.5 };
}

export function score(st, side) {
  const scn = scnOf(st);
  let vp = 0;
  for (const l of scn.landmarks) if (l.vp && st.owners[l.id] === side) vp += l.vp;
  const enemyLost = st.stats[other(side)].lost;
  return { vp, enemyLost: Math.round(enemyLost), points: vp * 700 + enemyLost + st.stats[side].captured * 800 };
}

function checkEnd(st) {
  for (const side of ['A', 'B']) {
    if (armyState(st, side).broken) return finish(st, 'broken', other(side));
  }
}

function finish(st, why, winner) {
  const sA = score(st, 'A'), sB = score(st, 'B');
  if (!winner) {
    const diff = sA.points - sB.points;
    winner = Math.abs(diff) < 600 ? null : diff > 0 ? 'A' : 'B';
  }
  const margin = Math.abs(sA.points - sB.points);
  st.result = {
    why, winner, scores: { A: sA, B: sB },
    grade: !winner ? 'Bataille indécise' : why === 'broken' ? 'Victoire décisive' : margin > 4000 ? 'Victoire décisive' : margin > 1800 ? 'Victoire' : 'Victoire marginale',
    t: st.time,
  };
}

export function resign(st, side) { finish(st, 'resign', other(side)); }
export { other };
