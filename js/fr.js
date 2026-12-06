// Petite grammaire : articles devant les noms de lieux.
const ARTS = [
  ['Ferme', 'la'], ['Butte', 'la'], ['Rade', 'la'], ['Route', 'la'], ['Faisanderie', 'la'],
  ['Château', 'le'], ['Pont', 'le'], ['Bois', 'le'], ['Plateau', 'le'], ['Moulin', 'le'], ['Calvaire', 'le'],
  ['Chemin', 'le'], ['Cap', 'le'], ['Point', 'le'], ['Centre', 'le'],
  ['Auberge', "l'"], ['Orme', "l'"],
  ['Étangs', 'les'], ['Hauts-fonds', 'les'],
];

function split(name) {
  const m = name.match(/^(Les|Le|La|L')\s?(.*)$/);
  if (m) return { art: m[1].toLowerCase(), rest: m[2] };
  for (const [w, a] of ARTS) if (name.startsWith(w + ' ') || name === w) return { art: a, rest: name[0].toLowerCase() + name.slice(1) };
  return { art: '', rest: name };
}

const join = (a, r) => (a === "l'" ? "l'" + r : a ? a + ' ' + r : r);

export function le(name) { const { art, rest } = split(name); return join(art, rest); }
export function de(name) {
  const { art, rest } = split(name);
  if (art === 'le') return 'du ' + rest;
  if (art === 'les') return 'des ' + rest;
  if (art) return 'de ' + join(art, rest);
  return (/^[AEIOUYÉÈÊÂÎH]/i.test(rest) ? "d'" : 'de ') + rest;
}
export function a(name) {
  const { art, rest } = split(name);
  if (art === 'le') return 'au ' + rest;
  if (art === 'les') return 'aux ' + rest;
  if (art) return 'à ' + join(art, rest);
  return 'à ' + rest;
}
export function sur(name) { return 'sur ' + le(name); }
