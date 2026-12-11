// Correspondance intime de l'Empereur, écrite sous la tente entre deux dépêches.
import { scnOf, score, armyState, weatherAt, fmtTime } from './sim.js';
import { de } from './fr.js';

// à qui l'on écrit, selon la bataille (en 1815, Joséphine n'est plus : on écrit à Marie-Louise, à Vienne)
const SPOUSES = {
  austerlitz: { A: { name: 'Joséphine', to: "à l'Impératrice Joséphine", from: "de l'Impératrice Joséphine", sign: 'Joséphine', tu: true } },
  iena: { A: { name: 'Joséphine', to: "à l'Impératrice Joséphine", from: "de l'Impératrice Joséphine", sign: 'Joséphine', tu: true } },
  waterloo: { A: { name: 'Marie-Louise', to: "à l'Impératrice Marie-Louise, à Vienne", from: 'de Vienne', sign: null, tu: true } },
};

export function spouseOf(st, side) {
  const s = SPOUSES[st.scnId];
  return (s && s[side]) || null;
}

export const OPENINGS = ['Mon amie,', 'Ma bonne {n},', 'Ma douce amie,', 'Je t\'écris de mon bivouac, mon amie.'];
export const NEWS = [
  { id: 'vrai', label: 'Dire la vérité' },
  { id: 'rassurer', label: 'La rassurer' },
];
export const FEELINGS = [
  'Je pense à toi à toute heure du jour, même au milieu du canon.',
  'Il me tarde de te revoir et de te serrer dans mes bras.',
  "Ne sois pas jalouse : je n'ai d'autre maîtresse que la gloire.",
  'Écris-moi souvent, et de longues lettres : elles me font du bien.',
];
export const CLOSINGS = ['Mille baisers.', 'Tout à toi.', 'Adieu, mon amie ; je te donne un baiser bien tendre.'];

function newsTrue(st, side) {
  const scn = scnOf(st);
  const other = side === 'A' ? 'B' : 'A';
  const me = score(st, side), them = score(st, other);
  const a = armyState(st, side), b = armyState(st, other);
  const w = weatherAt(scn, st.time).label.toLowerCase();
  let how;
  const frac = (x) => (x.total ? (x.lost + x.routed * 0.5) / x.total : 0);
  const lead = me.vp - them.vp + (frac(b) - frac(a)) * 12;
  if (lead > 2) how = "La journée s'annonce belle : l'ennemi plie devant nos colonnes, et je crois tenir une grande victoire.";
  else if (lead < -2) how = "La journée est rude. L'ennemi nous dispute chaque village, et j'ai perdu de braves gens.";
  else how = 'Les affaires sont chaudes, et rien n\'est encore décidé : tout se jouera dans les heures qui viennent.';
  return `Il est ${fmtTime(st.time)}, nous sommes devant ${scn.name} ; ${w}. ${how}`;
}

export function composeLove(st, side, pick) {
  const sp = spouseOf(st, side);
  const open = OPENINGS[pick.open].replace('{n}', sp.name);
  const news = pick.news === 'rassurer'
    ? `Ne t'inquiète de rien : tout va au mieux, je me porte à merveille et l'armée est superbe.`
    : newsTrue(st, side);
  const body = open.endsWith(',') ? news.charAt(0).toLowerCase() + news.slice(1) : news;
  return `${open} ${body} ${FEELINGS[pick.feel]} ${CLOSINGS[pick.close]}`;
}

export function replyFor(st, side, pick) {
  const sp = spouseOf(st, side);
  const scn = scnOf(st);
  if (!sp.sign) {
    // Waterloo : Vienne ne répond plus
    return { text: "Le courrier rentre de Vienne sans réponse. On dit à l'Empereur que l'Impératrice ne reçoit plus ses lettres, et qu'on garde son fils loin de lui. Il replie la sienne sans un mot.", from: sp.from };
  }
  const worried = pick.news === 'vrai' && /rude/.test(newsTrue(st, side));
  const parts = [];
  parts.push(pick.open === 1 ? 'Mon ami, ta petite lettre m\'a rendue heureuse pour toute la journée.' : 'Mon ami, ta lettre m\'est arrivée toute tachée de poudre, et je l\'ai baisée mille fois.');
  if (worried) parts.push(`Tu me dis que la journée est rude, et je tremble à chaque courrier. Ménage-toi, je t'en supplie : ne va pas au milieu des boulets.`);
  else if (pick.news === 'rassurer') parts.push(`Tu me dis que tout va au mieux ; je veux te croire, mais je te connais : tu me caches tes fatigues.`);
  else parts.push(`Toute la ville ne parle que ${de(scn.name)} ; on dit que tes soldats font des merveilles.`);
  parts.push([
    'Je pense à toi sans cesse, et la nuit je compte les lieues qui nous séparent.',
    'Reviens vite : ta place est vide à table, et je ne sais plus rire sans toi.',
    'Jalouse de la gloire ? Je le suis de tes canons, qui ont ton attention plus que moi.',
    "Je t'écris chaque soir ; ce sont tes réponses qui se font attendre, méchant.",
  ][pick.feel]);
  parts.push('Hortense et Eugène t\'embrassent tendrement.');
  parts.push(`À toi pour la vie. — ${sp.sign}`);
  return { text: parts.join(' '), from: sp.from };
}
