// L'état-major adverse : rédige ses ordres comme un joueur, par estafettes.
import { scnOf, issueOrder, couriersFree, unitById, TYPES, other, hqPos } from './sim.js';
import { landmarksById } from './terrain.js';
import { composeOrderText } from './orders.js';

function knownEnemies(st, side) {
  // l'IA connaît ce que ses troupes voient à 900 m et ce que voit son QG
  const out = new Map();
  const K = st.knowledge[side].enemy;
  for (const id in K) if (st.time - K[id].t < 60) out.set(id, K[id]);
  for (const u of st.units) {
    if (u.side !== side || u.status === 'reserve' || u.status === 'destroyed' || u.status === 'captured') continue;
    for (const e of st.units) {
      if (e.side === side || e.status === 'reserve' || e.status === 'destroyed' || e.status === 'captured') continue;
      if (Math.hypot(e.x - u.x, e.z - u.z) < 900) out.set(e.id, { x: e.x, z: e.z, type: e.type, men: e.men, status: e.status });
    }
  }
  return [...out.values()];
}

export function aiOrders(st, side) {
  const scn = scnOf(st);
  const lm = landmarksById(scn);
  const posture = scn.sides[side].posture;
  const enemies = knownEnemies(st, side);
  const objectives = scn.landmarks.filter((l) => l.vp);
  const inFlight = new Set(st.couriers.filter((c) => c.side === side && c.phase === 'out').map((c) => c.unitId));
  for (const o of st.sides[side].queue) inFlight.add(o.unitId);
  const progress = (st.time - scn.start) / (scn.end - scn.start);
  const attacking = posture === 'attack' || (posture === 'defend-then-attack' && st.time > scn.start + 120) || (posture === 'defend' && progress > 0.55 && Math.random() < 0.3);

  const mine = st.units.filter((u) => u.side === side && (u.status === 'ok' || u.status === 'shaken'));
  let budget = couriersFree(st, side) + 1;
  const claims = {};
  for (const u of mine) if (u.task && u.task.lm) claims[u.task.lm] = (claims[u.task.lm] || 0) + 1;

  const enemyNear = (l, r = 550) => enemies.filter((e) => e.status !== 'routed' && Math.hypot(e.x - l.x, e.z - l.z) < r);
  const hq = hqPos(st, side);

  // priorité : unités inactives d'abord
  const ranked = mine
    .filter((u) => !inFlight.has(u.id))
    .map((u) => ({ u, idle: !u.task || u.task.kind === 'hold' || u.task.kind === 'occupy' ? 1 : 0, age: u.order ? st.time - u.order.t : 999 }))
    .sort((a, b) => b.idle - a.idle || b.age - a.age);

  for (const { u, age } of ranked) {
    if (budget <= 0) break;
    if (age < 50 && Math.random() < 0.7) continue;
    let order = null;
    const T = TYPES[u.type];

    if (u.type === 'art') {
      // pilonner l'objectif ennemi le plus proche
      let best = null, bd = Infinity;
      for (const l of scn.landmarks) {
        const en = enemyNear(l, 500);
        if (!en.length) continue;
        const d = Math.hypot(l.x - u.x, l.z - u.z);
        const v = d - en.length * 300 - (l.vp || 0) * 100;
        if (v < bd && d < 2600) { bd = v; best = l; }
      }
      if (best && (!u.task || u.task.lm !== best.id)) order = { action: 'bombard', target: best.id };
    } else if (u.type === 'cav') {
      const prey = enemies
        .filter((e) => (e.type === 'art' || e.status !== 'ok' || e.type === 'inf') && Math.hypot(e.x - u.x, e.z - u.z) < 2200)
        .sort((a, b) => (a.type === 'art' ? -1 : 0) - (b.type === 'art' ? -1 : 0) || a.men - b.men)[0];
      if (prey && u.fatigue < 0.3 && (attacking || Math.hypot(prey.x - hq.x, prey.z - hq.z) < 1500) && Math.random() < 0.6) {
        const l = nearestTo(scn, prey.x, prey.z);
        order = { action: 'attack', target: l.id };
      }
    } else if (u.type === 'inf' || u.type === 'ship' || u.type === 'frigate') {
      // choisir un objectif
      let best = null, bv = -Infinity;
      for (const l of objectives) {
        const own = st.owners[l.id] === side;
        const d = Math.hypot(l.x - u.x, l.z - u.z);
        const en = enemyNear(l);
        const enMen = en.reduce((s, e) => s + e.men, 0);
        let v = l.vp * 900 - d * 0.8 - (claims[l.id] || 0) * 900;
        if (own) v = attacking ? v - 1800 : v + (en.length ? 600 : -900);
        else if (!attacking) v -= 1200;
        if (enMen > u.men * 1.8) v -= 1500;
        if (v > bv) { bv = v; best = l; }
      }
      if (best) {
        const en = enemyNear(best);
        const own = st.owners[best.id] === side;
        const action = en.length ? 'attack' : (u.type === 'inf' ? 'occupy' : 'move');
        if (!own || en.length || !u.task || u.task.lm !== best.id) {
          if (!(u.task && u.task.lm === best.id && (u.task.kind === 'occupy' || u.task.kind === 'march'))) {
            order = { action: own && !en.length ? (u.type === 'inf' ? 'occupy' : 'hold') : action, target: best.id };
            claims[best.id] = (claims[best.id] || 0) + 1;
          }
        }
      }
      if (u.morale < 40) order = { action: 'retreat', target: nearestTo(scn, hq.x, hq.z).id };
    }

    if (order) {
      if (order.action === 'hold') order.target = null;
      order.unitId = u.id;
      order.text = composeOrderText(st, side, order);
      issueOrder(st, side, order);
      budget--;
    }
  }
}

function nearestTo(scn, x, z) {
  let best = null, bd = Infinity;
  for (const l of scn.landmarks) {
    const d = Math.hypot(l.x - x, l.z - z);
    if (d < bd) { bd = d; best = l; }
  }
  return best;
}
