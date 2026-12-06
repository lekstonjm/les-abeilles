// Rédaction des dépêches, dans le style des ordres de l'époque.
import { scnOf, unitById, fmtTime } from './sim.js';
import { landmarksById } from './terrain.js';
import { le, de, sur } from './fr.js';

export function composeOrderText(st, side, order) {
  const scn = scnOf(st);
  const u = unitById(st, order.unitId);
  const lm = landmarksById(scn);
  const L = order.target ? lm[order.target] : null;
  const ln = L ? le(L.name) : '';
  const naval = scn.naval;
  const title = naval ? 'Monsieur le Commandant' : u.gen.name.match(/^(Grand|Prince)/) ? 'Monseigneur' : 'Monsieur le Général';
  let body;
  switch (order.action) {
    case 'move':
      body = naval ? `faire route ${sur(L.name)} en conservant vos distances.` : `porter sans délai vos troupes ${sur(L.name)}, en colonne, par le chemin le plus court.`;
      break;
    case 'occupy':
      body = `vous emparer ${de(L.name)} et de l'occuper solidement. Vous y tiendrez jusqu'à nouvel ordre.`;
      break;
    case 'attack':
      body = u.type === 'cav'
        ? `charger l'ennemi qui se trouve vers ${ln} et de le culbuter. Vous rallierez ensuite vos escadrons.`
        : naval ? `couper la ligne ennemie vers ${ln} et d'engager l'ennemi bord à bord.`
        : `attaquer l'ennemi vers ${ln} à la baïonnette et de vous en rendre maître.`;
      break;
    case 'bombard':
      body = `mettre vos pièces en batterie et de canonner vigoureusement ${ln}.`;
      break;
    case 'hold':
      body = naval ? 'garder votre poste dans la ligne et de faire feu sur tout ennemi à portée.' : "tenir votre position coûte que coûte et de n'en bouger sous aucun prétexte.";
      break;
    case 'retreat':
      body = `vous replier en bon ordre ${sur(L.name)} pour y rallier votre monde.`;
      break;
    default:
      body = '';
  }
  const leader = scn.sides[side].leaderTitle;
  const d = /^[aeiouyéèêâîh]/i.test(body) ? "d'" : 'de ';
  return `${title} ${u.gen.name}, ${leader} vous ordonne ${d}${body}`;
}

export function letterHeader(st, side) {
  const scn = scnOf(st);
  const L = landmarksById(scn)[scn.sides[side].hq];
  return scn.naval ? `À bord, ${fmtTime(st.time)}` : `Au quartier général, ${le(L.name)}, ${fmtTime(st.time)}`;
}

export function signature(st, side) {
  const scn = scnOf(st);
  const leader = scn.sides[side].leader;
  return leader === 'Napoléon' ? 'N.' : leader;
}
