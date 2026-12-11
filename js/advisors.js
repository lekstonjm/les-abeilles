// Mode débutant : l'ordonnance et les maréchaux suggèrent des ordres.
// Ils ne savent que ce que sait le quartier général : derniers rapports et observations.
import { scnOf, unitById, couriersFree, actionsFor, fmtTime, TYPES, hqPos, visitsLeft, leaderAway } from './sim.js';
import { landmarksById } from './terrain.js';
import { le, de, a as au, sur } from './fr.js';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// conseillers par bataille et par camp : un prudent, un audacieux
const STAFF = {
  austerlitz: {
    A: [{ name: 'Berthier', title: 'Major général', mood: 'prudent' }, { name: 'Soult', title: 'Maréchal, 4e corps', mood: 'bold' }],
    B: [{ name: 'Toll', title: 'Quartier-maître général', mood: 'prudent' }, { name: 'Weyrother', title: "Chef d'état-major", mood: 'bold' }],
  },
  iena: {
    A: [{ name: 'Berthier', title: 'Major général', mood: 'prudent' }, { name: 'Lannes', title: 'Maréchal, 5e corps', mood: 'bold' }],
    B: [{ name: 'Massenbach', title: "Chef d'état-major", mood: 'prudent' }, { name: 'Le prince de Hohenlohe', title: 'Son conseil de guerre', mood: 'bold' }],
  },
  waterloo: {
    A: [{ name: 'Soult', title: 'Major général', mood: 'prudent' }, { name: 'Ney', title: 'Maréchal, aile gauche', mood: 'bold' }],
    B: [{ name: 'De Lancey', title: 'Quartier-maître général', mood: 'prudent' }, { name: 'Uxbridge', title: 'Commandant la cavalerie', mood: 'bold' }],
  },
  trafalgar: {
    A: [{ name: 'Prigny', title: "Chef d'état-major de l'escadre", mood: 'prudent' }, { name: 'Magon', title: 'Contre-amiral', mood: 'bold' }],
    B: [{ name: 'Hardy', title: 'Capitaine de pavillon', mood: 'prudent' }, { name: 'Collingwood', title: 'Vice-amiral', mood: 'bold' }],
  },
};
const AIDE = { name: "L'ordonnance", title: 'Aide de camp de service', mood: 'aide' };

const alive = (s) => s && s !== 'destroyed' && s !== 'captured' && s !== 'reserve';

export function staffOf(st, side) {
  const s = STAFF[st.scnId] && STAFF[st.scnId][side];
  return [AIDE, ...(s || [{ name: "Le chef d'état-major", title: '', mood: 'prudent' }, { name: 'Le maréchal de service', title: '', mood: 'bold' }])];
}

export function adviceFor(st, side) {
  const scn = scnOf(st);
  const L = landmarksById(scn);
  const K = st.knowledge[side];
  const sd = scn.sides[side];
  const brief = scn.brief[side];
  const staff = staffOf(st, side);
  const [aide, prudent, bold] = staff;
  const out = [];
  const say = (who, text, order) => out.push({ who, text, order });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const hq = hqPos(st, side);
  const sire = sd.leaderTitle === "l'Empereur" ? 'Sire' : sd.leaderTitle === "l'Amiral" ? 'Amiral' : 'Monseigneur';

  // ce que le QG sait de ses troupes
  const busy = new Set(st.couriers.filter((c) => c.side === side && c.phase === 'out').map((c) => c.unitId));
  for (const o of st.sides[side].queue) busy.add(o.unitId);
  const mine = [];
  for (const u of st.units) {
    if (u.side !== side) continue;
    const r = K.own[u.id];
    if (!r || r.x === undefined || !alive(r.status)) continue;
    mine.push({ u, r, free: !busy.has(u.id) });
  }
  const enemies = [];
  for (const id in K.enemy) {
    const e = K.enemy[id];
    if (st.time - e.t > 60 || !alive(e.status)) continue;
    enemies.push(e);
  }
  const enemyNear = (p, r) => enemies.filter((e) => dist(e, p) < r);
  const owner = (id) => st.owners[id];
  const goals = (brief.goals || []).map((id) => L[id]).filter(Boolean);
  const used = new Set();
  const pick = (list) => { const x = list.find((m) => m.free && !used.has(m.u.id)); if (x) used.add(x.u.id); return x; };
  const byDist = (p, types) => mine.filter((m) => types.includes(m.u.type) && m.r.status !== 'routed').sort((a, b) => dist(a.r, p) - dist(b.r, p));
  const km = (d) => (d < 950 ? `${Math.round(d / 100) * 100} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`);
  const naval = !!scn.naval;
  const wNow = scn.weather.filter((x) => x.t <= st.time).pop();
  const foggy = wNow && wNow.vis < 0.6;
  const line = naval ? ['ship', 'frigate'] : ['inf'];
  const take = (u) => (actionsFor(u.type).includes('occupy') ? 'occupy' : 'move');

  /* ---------- l'ordonnance : le service du quartier général ---------- */
  const free = couriersFree(st, side);
  const ordered = st.sides[side].queue.length;
  if (free > 0 && !ordered) say(aide, `${sire}, ${free} estafette${free > 1 ? 's' : ''} attend${free > 1 ? 'ent' : ''} sellée${free > 1 ? 's' : ''} devant la tente. Un ordre bien placé vaut mieux qu'une estafette au repos.`);
  else if (free <= 0) say(aide, `${sire}, tous nos cavaliers sont en course. Les dépêches que vous scellerez attendront le premier retour.`);
  for (const s of st.sides[side].sent) {
    if (s.warned && s.state !== 'back') {
      const u = unitById(st, s.unitId);
      say(aide, `Toujours rien de l'estafette partie à ${fmtTime(s.sentT)} pour « ${u.name} ». Elle a pu être prise en chemin : il serait prudent de renvoyer l'ordre, par une autre route s'il se peut.`, null);
      break;
    }
  }
  const routed = mine.filter((m) => m.r.status === 'routed');
  if (routed.length) say(aide, `${routed.map((m) => `« ${m.u.name} »`).join(', ')} ${routed.length > 1 ? 'refluent' : 'reflue'} en désordre. Ses officiers tentent de la rallier : aucun ordre n'y fera rien tant qu'elle n'aura pas repris ses esprits.`);
  if (!naval && visitsLeft(st, side) > 0 && !leaderAway(st, side)) {
    const weak = mine.filter((m) => m.r.status !== 'routed' && m.r.morale < 55 && st.time - m.r.t < 60).sort((x, y) => x.r.morale - y.r.morale)[0];
    if (weak) say(aide, `${sire}, « ${weak.u.name} » chancelle. Votre présence au milieu des hommes ferait plus que dix ordres : il vous reste ${visitsLeft(st, side)} visite${visitsLeft(st, side) > 1 ? 's' : ''} à faire aujourd'hui.`, { unitId: weak.u.id, action: 'visit', target: null });
  }
  const stale = mine.filter((m) => st.time - m.r.t > 75 && m.free).sort((a, b) => a.r.t - b.r.t)[0];
  if (stale) say(aide, `Nous n'avons plus de nouvelles de « ${stale.u.name} » depuis ${fmtTime(stale.r.t)}. Chaque estafette rapporte un compte rendu : lui écrire nous dira où elle en est.`);
  const soon = st.units.filter((u) => u.side === side && u.status === 'reserve' && u.arrive && u.arrive - st.time <= 60 && u.arrive >= st.time);
  if (soon.length) say(aide, `On annonce ${soon.map((u) => `« ${u.name} »`).join(', ')} vers ${fmtTime(soon[0].arrive)}. Vous pourrez lui écrire dès son arrivée.`);
  const w = scn.weather.find((x) => x.t > st.time && x.t - st.time <= 60);
  if (w) say(aide, `Les anciens du pays annoncent pour ${fmtTime(w.t)} : ${w.label.toLowerCase()}.${w.vis > 0.8 ? ' On y verra enfin clair.' : ''}`);
  if (goals.length) {
    const held = goals.filter((l) => owner(l.id) === side);
    const miss = goals.filter((l) => owner(l.id) !== side);
    if (miss.length) say(aide, `Nous tenons ${held.length} objectif${held.length > 1 ? 's' : ''} sur ${goals.length}. Il nous manque ${miss.slice(0, 3).map((l) => le(l.name)).join(', ')}${miss.length > 3 ? ', entre autres' : ''}.`);
  }

  /* ---------- le prudent : tenir ce qu'on a, ménager les troupes ---------- */
  if (st.turn <= 2 && brief.tip) say(prudent, `Le plan arrêté hier soir tient toujours : ${brief.tip.charAt(0).toLowerCase()}${brief.tip.slice(1)}`);
  // troupes ébranlées
  for (const m of mine) {
    if (!m.free || used.has(m.u.id)) continue;
    if (m.r.status !== 'routed' && m.r.morale < 35) {
      const back = scn.landmarks.filter((l) => owner(l.id) === side || !owner(l.id)).sort((a, b) => dist(a, hq) + dist(a, m.r) * 0.5 - (dist(b, hq) + dist(b, m.r) * 0.5))[0];
      if (back) {
        used.add(m.u.id);
        say(prudent, `Les hommes de « ${m.u.name} » sont au bout de leurs forces. Repliez-les ${sur(back.name)} pour qu'ils s'y reforment avant de céder tout à fait.`, { unitId: m.u.id, action: 'retreat', target: back.id });
        break;
      }
    }
  }
  // objectif tenu mais menacé
  for (const l of goals) {
    if (owner(l.id) !== side) continue;
    const threat = enemyNear(l, 1000);
    if (!threat.length) continue;
    const guard = mine.some((m) => m.u.type !== 'cav' && dist(m.r, l) < 350);
    if (guard) continue;
    const m = pick(byDist(l, line));
    if (!m) continue;
    const men = threat.reduce((s, e) => s + e.men, 0);
    say(prudent, `L'ennemi rôde autour ${de(l.name)} (~${men.toLocaleString('fr-FR')} hommes aperçus) et personne ne l'y attend. « ${m.u.name} » en est à ${km(dist(m.r, l))} : qu'elle aille s'établir ${au(l.name)}.`, { unitId: m.u.id, action: take(m.u), target: l.id });
    break;
  }
  // l'artillerie
  for (const m of mine) {
    if (m.u.type !== 'art' || !m.free || used.has(m.u.id)) continue;
    let best = null, bv = -Infinity;
    for (const l of scn.landmarks) {
      const en = enemyNear(l, 450);
      if (!en.length) continue;
      const d = dist(m.r, l);
      if (d > TYPES.art.range * 1.6) continue;
      const v = en.length * 300 + (l.vp || 0) * 200 - d * 0.3;
      if (v > bv) { bv = v; best = l; }
    }
    if (best) {
      used.add(m.u.id);
      const d = dist(m.r, best);
      say(prudent, `Les pièces de « ${m.u.name} » sont à ${km(d)} ${de(best.name)}, où l'ennemi s'est montré. ${d > TYPES.art.range ? 'Il faudra les avancer un peu, mais un' : 'Un'} bombardement l'ébranlera avant l'assaut.`, { unitId: m.u.id, action: 'bombard', target: best.id });
      break;
    }
  }

  /* ---------- l'audacieux : prendre, frapper, poursuivre ---------- */
  const targets = goals.filter((l) => owner(l.id) !== side).sort((a, b) => (b.vp || 0) - (a.vp || 0));
  let n = 0;
  for (const l of targets) {
    if (n >= 2) break;
    const m = pick(byDist(l, line).filter((x) => x.r.morale >= 45));
    if (!m) continue;
    const en = enemyNear(l, 600);
    const men = en.reduce((s, e) => s + e.men, 0);
    const d = dist(m.r, l);
    if (en.length && men > m.r.men * 1.6) {
      say(bold, `L'ennemi tient solidement ${le(l.name)} (~${men.toLocaleString('fr-FR')} hommes). « ${m.u.name} » seule n'y suffira pas : ${naval ? 'faites-lui faire route à portée, et joignez-lui une autre division de la flotte' : 'faites-la marcher à portée, et joignez-lui une autre troupe ou du canon'}.`, { unitId: m.u.id, action: 'move', target: l.id });
    } else if (en.length) {
      say(bold, `L'ennemi tient ${le(l.name)} avec ~${men.toLocaleString('fr-FR')} hommes seulement. « ${m.u.name} » (${m.r.men.toLocaleString('fr-FR')} h, à ${km(d)}) peut l'en chasser ${naval ? "à l'abordage" : 'à la baïonnette'} !`, { unitId: m.u.id, action: 'attack', target: l.id });
    } else {
      say(bold, owner(l.id)
        ? `L'ennemi tenait ${le(l.name)} au dernier rapport, mais nous n'y voyons personne : ${foggy ? 'le brouillard nous le cache peut-être' : 'la place est peut-être dégarnie'}. Faites avancer « ${m.u.name} » (à ${km(d)}) pour reconnaître la place : vous l'occuperez ensuite si elle est libre.`
        : `${cap(le(l.name))} n'est à personne. « ${m.u.name} », à ${km(d)}, peut s'en saisir avant l'ennemi.`, { unitId: m.u.id, action: owner(l.id) ? 'move' : take(m.u), target: l.id });
    }
    n++;
  }
  // la cavalerie : sabrer ce qui plie, ou les canons
  if (!naval) {
    for (const m of mine) {
      if (m.u.type !== 'cav' || !m.free || used.has(m.u.id) || m.r.morale < 50) continue;
      const prey = enemies.filter((e) => (e.status === 'routed' || e.status === 'shaken' || e.type === 'art') && dist(e, m.r) < 2200)
        .sort((a, b) => dist(a, m.r) - dist(b, m.r))[0];
      if (!prey) continue;
      const l = scn.landmarks.slice().sort((a, b) => dist(a, prey) - dist(b, prey))[0];
      used.add(m.u.id);
      const what = prey.status === 'routed' ? 'reflue en désordre' : prey.status === 'shaken' ? 'chancelle' : 'a mis des canons en batterie';
      say(bold, `L'ennemi ${what} près ${de(l.name)}. C'est l'instant de la cavalerie : lâchez « ${m.u.name} » sur lui !`, { unitId: m.u.id, action: 'attack', target: l.id });
      break;
    }
  }
  if (!out.some((x) => x.who === bold)) say(bold, enemies.length ? `Patience : rien de décisif à frapper pour l'heure. Gardez la cavalerie en main pour le moment où l'ennemi pliera.` : `Nous ne voyons guère l'ennemi. Pointez la longue-vue sur les objectifs, ou poussez une troupe en avant pour le découvrir.`);
  if (!out.some((x) => x.who === prudent)) say(prudent, `Rien ne presse de mon côté : nos positions tiennent. Veillez seulement à ne pas dégarnir les objectifs déjà pris.`);
  return out;
}
