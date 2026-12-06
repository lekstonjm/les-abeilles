// Données des batailles. Coordonnées en mètres : x vers l'est, z vers le sud.
// Toutes les cartes font W x H mètres. Les heures sont en minutes depuis minuit.

export const MAP_W = 5000;
export const MAP_H = 3600;

const h = (hh, mm = 0) => hh * 60 + mm;

// Généraux : moral = résistance au moral (0.6 … 1.4), autonomie = qualité d'initiative (0 … 1),
// aggr = tempérament offensif (0 … 1).
const G = (name, moral, autonomy, aggr) => ({ name, moral, autonomy, aggr });

/* ------------------------------------------------------------------ */
/*  AUSTERLITZ                                                         */
/* ------------------------------------------------------------------ */
const austerlitz = {
  id: 'austerlitz',
  brief: {
    A: { title: "Le piège d'Austerlitz", text: "Laissez les coalisés s'engager contre votre droite : Legrand et les tirailleurs doivent tenir Telnitz et Sokolnitz. Quand le brouillard se lèvera, vers 9 h, lancez Saint-Hilaire et Vandamme à l'assaut du plateau de Pratzen, le cœur de la position ennemie, qu'ils auront dégarni.", goals: ['plateau', 'pratzen', 'sokolnitz', 'telnitz', 'santon'], tip: "Envoyez d'abord Saint-Hilaire « occuper » Pratzen, puis le plateau, et ordonnez à Legrand de « tenir » à Sokolnitz." },
    B: { title: 'Tourner la droite française', text: "Les colonnes de Doktorov, Langeron et Przybyszewski descendent sur Telnitz et Sokolnitz pour couper Bonaparte de la route de Vienne. Mais ne dégarnissez pas le plateau de Pratzen : c'est là que l'Empereur frappera.", goals: ['plateau', 'telnitz', 'sokolnitz', 'pratzen', 'blasowitz'], tip: "Gardez Kollowrat et la Garde russe sur le plateau : ordonnez-leur de le « tenir »." },
  },
  name: 'Austerlitz',
  date: '2 décembre 1805',
  subtitle: 'La bataille des Trois Empereurs',
  blurb: "Au petit matin, le brouillard couvre les bas-fonds du Goldbach. Les colonnes austro-russes descendent du plateau de Pratzen pour tourner votre droite. Laissez-les s'engager… puis frappez le centre dégarni lorsque le soleil percera.",
  start: h(7, 30), end: h(15, 30), turnMinutes: 30,
  sunrise: h(7, 35), sunset: h(16, 5),
  naval: false,
  ground: { grass: '#7d8a5a', field: '#a59a62', field2: '#8f8a55', dark: '#56603d', frost: 0.35 },
  weather: [
    { t: h(0), kind: 'fog', label: 'Brouillard épais dans les vallons', vis: 0.35, mud: 0.95, moraleRegen: 1 },
    { t: h(9, 0), kind: 'clear', label: "Le soleil d'Austerlitz perce", vis: 1.0, mud: 1.0, moraleRegen: 1.1 },
    { t: h(14, 30), kind: 'overcast', label: 'Ciel de neige, froid vif', vis: 0.75, mud: 1.0, moraleRegen: 0.9 },
  ],
  wind: { dir: 270, speed: 0.4 },
  hills: [
    { x: 3050, z: 2050, r: 900, h: 70 }, // plateau de Pratzen
    { x: 3600, z: 1600, r: 600, h: 55 },
    { x: 900, z: 900, r: 420, h: 55 },   // Zuran
    { x: 450, z: 600, r: 300, h: 60 },   // Santon
    { x: 4400, z: 1900, r: 700, h: 35 },
    { x: 2400, z: 600, r: 700, h: 20 },
  ],
  rivers: [
    { width: 26, pts: [[1450, 0], [1600, 700], [1780, 1500], [1650, 2250], [1850, 2800], [2150, 3250], [2500, 3600]] },
  ],
  ponds: [
    { x: 2750, z: 3420, r: 300, frozen: true },
    { x: 3300, z: 3500, r: 220, frozen: true },
    { x: 1300, z: 2450, r: 160, frozen: true },
  ],
  woods: [
    { x: 1650, z: 3050, r: 220 },
    { x: 3900, z: 900, r: 260 },
    { x: 600, z: 1700, r: 300 },
  ],
  landmarks: [
    { id: 'zuran', name: 'Butte du Zuran', type: 'hill', x: 900, z: 900 },
    { id: 'santon', name: 'Le Santon', type: 'chapel', x: 450, z: 600, vp: 3 },
    { id: 'bosenitz', name: 'Bosenitz', type: 'village', x: 1500, z: 280 },
    { id: 'blasowitz', name: 'Blasowitz', type: 'village', x: 2350, z: 900, vp: 2 },
    { id: 'posoritz', name: 'Auberge de Posoritz', type: 'inn', x: 2200, z: 300 },
    { id: 'puntowitz', name: 'Pont de Puntowitz', type: 'bridge', x: 1760, z: 1500 },
    { id: 'kobelnitz', name: 'Château de Kobelnitz', type: 'chateau', x: 1500, z: 2150, vp: 1 },
    { id: 'sokolnitz', name: 'Sokolnitz', type: 'village', x: 2000, z: 2700, vp: 2 },
    { id: 'faisanderie', name: 'La Faisanderie', type: 'farm', x: 1550, z: 2800 },
    { id: 'telnitz', name: 'Telnitz', type: 'village', x: 2300, z: 3250, vp: 2 },
    { id: 'pratzen', name: 'Pratzen', type: 'village', x: 2750, z: 1750, vp: 2 },
    { id: 'plateau', name: 'Plateau de Pratzen', type: 'hill', x: 3100, z: 2150, vp: 5 },
    { id: 'antoine', name: 'Calvaire Saint-Antoine', type: 'calvary', x: 3350, z: 2600, vp: 1 },
    { id: 'vignobles', name: 'Les Vieux Vignobles', type: 'mill', x: 3600, z: 1550 },
    { id: 'satschan', name: 'Étangs de Satschan', type: 'pond', x: 3000, z: 3150 },
    { id: 'krzenowitz', name: 'Krzenowitz', type: 'village', x: 4450, z: 1900 },
    { id: 'turas', name: 'Bois de Turas', type: 'wood', x: 650, z: 1700 },
  ],
  roads: [
    ['zuran', 'santon'], ['zuran', 'bosenitz'], ['zuran', 'blasowitz'], ['zuran', 'puntowitz'],
    ['bosenitz', 'posoritz'], ['posoritz', 'blasowitz'], ['blasowitz', 'vignobles'],
    ['puntowitz', 'pratzen'], ['puntowitz', 'kobelnitz'], ['kobelnitz', 'faisanderie'],
    ['faisanderie', 'sokolnitz'], ['sokolnitz', 'telnitz'], ['pratzen', 'plateau'], ['plateau', 'vignobles'],
    ['plateau', 'antoine'], ['antoine', 'telnitz'], ['vignobles', 'krzenowitz'], ['plateau', 'krzenowitz'],
    ['telnitz', 'satschan'], ['sokolnitz', 'plateau'], ['turas', 'kobelnitz'], ['turas', 'zuran'],
  ],
  sides: {
    A: {
      nation: 'fr', name: "Grande Armée", leader: 'Napoléon', leaderTitle: "l'Empereur",
      hq: 'zuran', couriers: 6, posture: 'defend-then-attack', entry: { x: 80, z: 1500 },
    },
    B: {
      nation: 'ru', name: 'Armée austro-russe', leader: 'Koutouzov', leaderTitle: 'le Général en chef',
      hq: 'krzenowitz', couriers: 6, posture: 'attack', entry: { x: 4950, z: 2000 },
    },
  },
  units: [
    // Français
    { side: 'A', name: 'Division Saint-Hilaire', type: 'inf', men: 3400, at: 'puntowitz', gen: G('Saint-Hilaire', 1.15, 0.8, 0.7), order: 'hold' },
    { side: 'A', name: 'Division Vandamme', type: 'inf', men: 3200, at: 'zuran', dx: 250, dz: 350, gen: G('Vandamme', 1.1, 0.7, 0.9), order: 'hold' },
    { side: 'A', name: 'Division Legrand', type: 'inf', men: 2600, at: 'sokolnitz', dx: -150, gen: G('Legrand', 1.0, 0.6, 0.4), order: 'hold' },
    { side: 'A', name: 'Tirailleurs du Pô', type: 'inf', men: 1200, at: 'telnitz', gen: G('Merle', 0.9, 0.5, 0.5), order: 'hold' },
    { side: 'A', name: 'Division Suchet', type: 'inf', men: 3000, at: 'santon', dx: 400, dz: 150, gen: G('Suchet', 1.05, 0.7, 0.6), order: 'hold' },
    { side: 'A', name: 'Division Caffarelli', type: 'inf', men: 2800, at: 'bosenitz', gen: G('Caffarelli', 1.0, 0.6, 0.6), order: 'hold' },
    { side: 'A', name: 'Grenadiers de la Garde', type: 'inf', men: 2500, quality: 1.35, at: 'zuran', dx: -200, gen: G('Bessières', 1.4, 0.6, 0.5), order: 'hold' },
    { side: 'A', name: 'Cuirassiers de Nansouty', type: 'cav', men: 1600, quality: 1.15, at: 'zuran', dx: 300, dz: -250, gen: G('Nansouty', 1.1, 0.6, 0.7), order: 'hold' },
    { side: 'A', name: 'Cavalerie légère de Kellermann', type: 'cav', men: 1200, at: 'posoritz', dx: -300, dz: 150, gen: G('Kellermann', 1.0, 0.8, 0.8), order: 'hold' },
    { side: 'A', name: 'Artillerie de la Garde', type: 'art', men: 600, guns: 24, quality: 1.2, at: 'zuran', dx: 150, dz: 150, gen: G('Lariboisière', 1.1, 0.7, 0.5), order: 'hold' },
    { side: 'A', name: 'Division Friant', type: 'inf', men: 3000, arrive: h(8, 30), entryAt: { x: 80, z: 3200 }, gen: G('Friant', 1.25, 0.8, 0.8), order: 'occupy', target: 'faisanderie' },
    // Coalisés
    { side: 'B', name: 'Colonne Doktorov', type: 'inf', men: 4200, nation: 'ru', at: 'antoine', dz: 300, gen: G('Doktorov', 1.05, 0.5, 0.6), order: 'attack', target: 'telnitz' },
    { side: 'B', name: 'Colonne Langeron', type: 'inf', men: 4000, nation: 'ru', at: 'plateau', dz: 350, dx: -200, gen: G('Langeron', 0.95, 0.4, 0.6), order: 'attack', target: 'sokolnitz' },
    { side: 'B', name: 'Colonne Przybyszewski', type: 'inf', men: 3800, nation: 'ru', at: 'plateau', dx: 150, gen: G('Przybyszewski', 0.85, 0.3, 0.5), order: 'attack', target: 'sokolnitz' },
    { side: 'B', name: 'Colonne Kollowrat', type: 'inf', men: 4200, nation: 'at', at: 'vignobles', dz: 300, gen: G('Kollowrat', 0.9, 0.4, 0.4), order: 'hold' },
    { side: 'B', name: 'Avant-garde Miloradovitch', type: 'inf', men: 2800, nation: 'ru', at: 'pratzen', dx: 300, gen: G('Miloradovitch', 1.0, 0.5, 0.6), order: 'hold' },
    { side: 'B', name: 'Avant-garde Bagration', type: 'inf', men: 3500, nation: 'ru', at: 'blasowitz', dx: 450, dz: -250, gen: G('Bagration', 1.25, 0.8, 0.7), order: 'hold' },
    { side: 'B', name: 'Garde impériale russe', type: 'inf', men: 2600, quality: 1.3, nation: 'ru', at: 'krzenowitz', dx: -400, gen: G('Grand-duc Constantin', 1.3, 0.5, 0.8), order: 'hold' },
    { side: 'B', name: 'Cavalerie de Liechtenstein', type: 'cav', men: 2400, nation: 'at', at: 'vignobles', dx: -300, dz: -250, gen: G('Liechtenstein', 1.0, 0.5, 0.6), order: 'hold' },
    { side: 'B', name: 'Chevaliers-gardes', type: 'cav', men: 900, quality: 1.25, nation: 'ru', at: 'krzenowitz', dz: -300, gen: G('Repnine', 1.2, 0.5, 0.9), order: 'hold' },
    { side: 'B', name: 'Artillerie russe', type: 'art', men: 500, guns: 20, nation: 'ru', at: 'plateau', dx: 300, dz: -200, gen: G('Sievers', 0.95, 0.5, 0.5), order: 'hold' },
  ],
};

/* ------------------------------------------------------------------ */
/*  IÉNA                                                               */
/* ------------------------------------------------------------------ */
const iena = {
  id: 'iena',
  brief: {
    A: { title: 'Déboucher du Landgrafenberg', text: "Dans le brouillard, élargissez la tête de pont : Closewitz, Cospeda et Lützeroda. Puis emportez Vierzehnheiligen avant que le corps de Rüchel n'arrive de Weimar, vers 13 h. Ney, Soult et Murat vous rejoignent dans la matinée.", goals: ['vierzehn', 'landgraf', 'closewitz', 'cospeda', 'lutzeroda'], tip: "Envoyez Suchet sur Closewitz et Gazan sur Cospeda ; gardez la Garde au Landgrafenberg." },
    B: { title: 'Rejeter les Français dans la Saale', text: "L'ennemi a hissé des troupes sur le Landgrafenberg pendant la nuit. Contenez-le autour de Closewitz et de Cospeda, et tenez à tout prix Vierzehnheiligen jusqu'à l'arrivée du corps de Rüchel, vers 13 h.", goals: ['vierzehn', 'landgraf', 'lutzeroda', 'closewitz', 'isserstedt'], tip: "Placez Grawert pour « tenir » Vierzehnheiligen et gardez vos cuirassiers pour charger les colonnes qui débouchent." },
  },
  name: 'Iéna',
  date: '14 octobre 1806',
  subtitle: "L'Empereur contre Hohenlohe",
  blurb: "Toute la nuit, la Garde a hissé ses canons sur le Landgrafenberg. Au matin, un brouillard à couper au sabre noie le plateau. Débouchez, élargissez la tête de pont avant que l'armée prussienne ne se reprenne, et tenez Vierzehnheiligen.",
  start: h(7, 0), end: h(15, 0), turnMinutes: 30,
  sunrise: h(6, 45), sunset: h(17, 10),
  naval: false,
  ground: { grass: '#7b8150', field: '#b09a5c', field2: '#9a7d4a', dark: '#5a5a35', frost: 0 },
  weather: [
    { t: h(0), kind: 'fog', label: 'Brouillard à couper au sabre', vis: 0.25, mud: 0.95, moraleRegen: 1 },
    { t: h(10, 0), kind: 'clear', label: "Le brouillard se lève, temps d'automne clair", vis: 1, mud: 1, moraleRegen: 1 },
  ],
  wind: { dir: 90, speed: 0.3 },
  hills: [
    { x: 3400, z: 1950, r: 650, h: 85 },   // Landgrafenberg
    { x: 2200, z: 700, r: 500, h: 45 },     // Dornberg
    { x: 1500, z: 1700, r: 1200, h: 30 },
    { x: 4300, z: 1000, r: 600, h: 70 },
    { x: 4400, z: 3300, r: 600, h: 60 },
  ],
  rivers: [
    { width: 34, pts: [[4700, 0], [4550, 900], [4600, 1800], [4450, 2600], [4600, 3600]] },
  ],
  ponds: [],
  woods: [
    { x: 1500, z: 3000, r: 380 },
    { x: 3000, z: 2900, r: 300 },
    { x: 2800, z: 500, r: 260 },
    { x: 700, z: 2300, r: 260 },
  ],
  landmarks: [
    { id: 'landgraf', name: 'Le Landgrafenberg', type: 'hill', x: 3400, z: 1950, vp: 3 },
    { id: 'iena', name: 'Iéna', type: 'village', x: 4250, z: 2650 },
    { id: 'pontsaale', name: 'Pont sur la Saale', type: 'bridge', x: 4480, z: 2550 },
    { id: 'closewitz', name: 'Closewitz', type: 'village', x: 2750, z: 950, vp: 2 },
    { id: 'cospeda', name: 'Cospeda', type: 'village', x: 2750, z: 2400, vp: 2 },
    { id: 'lutzeroda', name: 'Lützeroda', type: 'village', x: 2250, z: 1500, vp: 2 },
    { id: 'dornberg', name: 'Le Dornberg', type: 'calvary', x: 2200, z: 700, vp: 2 },
    { id: 'vierzehn', name: 'Vierzehnheiligen', type: 'village', x: 1450, z: 1650, vp: 5 },
    { id: 'isserstedt', name: 'Isserstedt', type: 'village', x: 1150, z: 2650, vp: 2 },
    { id: 'krippendorf', name: 'Krippendorf', type: 'farm', x: 1100, z: 850 },
    { id: 'bois', name: "Bois d'Isserstedt", type: 'wood', x: 1500, z: 3000 },
    { id: 'muhltal', name: 'Moulin du Mühltal', type: 'mill', x: 3500, z: 3000 },
    { id: 'kapellendorf', name: 'Kapellendorf', type: 'chateau', x: 300, z: 1800 },
    { id: 'rauhtal', name: 'Ferme du Rauhtal', type: 'farm', x: 3700, z: 900 },
  ],
  roads: [
    ['iena', 'pontsaale'], ['iena', 'landgraf'], ['iena', 'muhltal'], ['muhltal', 'cospeda'], ['muhltal', 'isserstedt'],
    ['landgraf', 'cospeda'], ['landgraf', 'lutzeroda'], ['landgraf', 'closewitz'], ['landgraf', 'rauhtal'], ['rauhtal', 'closewitz'],
    ['closewitz', 'dornberg'], ['dornberg', 'krippendorf'], ['lutzeroda', 'vierzehn'], ['cospeda', 'lutzeroda'],
    ['vierzehn', 'isserstedt'], ['vierzehn', 'krippendorf'], ['vierzehn', 'kapellendorf'], ['isserstedt', 'kapellendorf'],
    ['isserstedt', 'bois'], ['krippendorf', 'kapellendorf'], ['lutzeroda', 'dornberg'],
  ],
  sides: {
    A: { nation: 'fr', name: 'Grande Armée', leader: 'Napoléon', leaderTitle: "l'Empereur", hq: 'landgraf', couriers: 6, posture: 'attack', entry: { x: 4950, z: 2500 } },
    B: { nation: 'pr', name: 'Armée prussienne', leader: 'Hohenlohe', leaderTitle: 'le Prince', hq: 'kapellendorf', couriers: 5, posture: 'defend', entry: { x: 50, z: 1800 } },
  },
  units: [
    { side: 'A', name: 'Division Suchet', type: 'inf', men: 3200, at: 'landgraf', dx: -300, dz: -150, gen: G('Suchet', 1.05, 0.7, 0.7), order: 'hold' },
    { side: 'A', name: 'Division Gazan', type: 'inf', men: 3000, at: 'landgraf', dx: -250, dz: 250, gen: G('Gazan', 1.0, 0.6, 0.6), order: 'hold' },
    { side: 'A', name: 'Garde impériale', type: 'inf', men: 3000, quality: 1.35, at: 'landgraf', dx: 150, gen: G('Lefebvre', 1.4, 0.5, 0.5), order: 'hold' },
    { side: 'A', name: 'Artillerie de la Garde', type: 'art', men: 500, guns: 24, quality: 1.2, at: 'landgraf', dx: -100, dz: 50, gen: G('Couin', 1.1, 0.6, 0.5), order: 'hold' },
    { side: 'A', name: 'Division Desjardin', type: 'inf', men: 3200, at: 'muhltal', gen: G('Desjardin', 1.0, 0.6, 0.6), order: 'hold' },
    { side: 'A', name: 'Division Saint-Hilaire', type: 'inf', men: 3400, arrive: h(9, 0), entryAt: { x: 4400, z: 60 }, gen: G('Saint-Hilaire', 1.15, 0.8, 0.7), order: 'occupy', target: 'rauhtal' },
    { side: 'A', name: "Avant-garde de Ney", type: 'inf', men: 2800, arrive: h(10, 0), entryAt: { x: 4950, z: 2500 }, gen: G('Ney', 1.25, 0.5, 1.0), order: 'move', target: 'landgraf' },
    { side: 'A', name: 'Cavalerie de Murat', type: 'cav', men: 2400, arrive: h(11, 0), entryAt: { x: 4950, z: 2500 }, gen: G('Murat', 1.2, 0.6, 1.0), order: 'move', target: 'cospeda' },
    { side: 'B', name: 'Division Tauentzien', type: 'inf', men: 3500, nation: 'pr', at: 'closewitz', dx: -150, gen: G('Tauentzien', 0.95, 0.5, 0.5), order: 'hold' },
    { side: 'B', name: 'Saxons de Zezschwitz', type: 'inf', men: 3000, nation: 'sx', at: 'cospeda', dx: -250, gen: G('Zezschwitz', 0.85, 0.4, 0.4), order: 'hold' },
    { side: 'B', name: 'Division Grawert', type: 'inf', men: 4000, nation: 'pr', at: 'vierzehn', dx: 250, gen: G('Grawert', 1.0, 0.4, 0.5), order: 'hold' },
    { side: 'B', name: 'Division Holtzendorff', type: 'inf', men: 3000, nation: 'pr', at: 'krippendorf', gen: G('Holtzendorff', 0.95, 0.5, 0.5), order: 'hold' },
    { side: 'B', name: 'Grenadiers de Hohenlohe', type: 'inf', men: 2200, quality: 1.15, nation: 'pr', at: 'isserstedt', gen: G('Prittwitz', 1.05, 0.4, 0.5), order: 'hold' },
    { side: 'B', name: 'Cuirassiers prussiens', type: 'cav', men: 1800, nation: 'pr', at: 'vierzehn', dx: -300, dz: -250, gen: G('Henckel', 1.05, 0.5, 0.8), order: 'hold' },
    { side: 'B', name: 'Hussards saxons', type: 'cav', men: 1000, nation: 'sx', at: 'lutzeroda', dx: -300, gen: G('Kochtitzky', 0.9, 0.6, 0.6), order: 'hold' },
    { side: 'B', name: 'Artillerie prussienne', type: 'art', men: 450, guns: 18, nation: 'pr', at: 'lutzeroda', dx: -150, dz: 200, gen: G('Hahn', 0.95, 0.5, 0.5), order: 'hold' },
    { side: 'B', name: 'Corps de Rüchel', type: 'inf', men: 5000, nation: 'pr', arrive: h(13, 0), entryAt: { x: 50, z: 2200 }, gen: G('Rüchel', 1.1, 0.4, 0.8), order: 'attack', target: 'vierzehn' },
  ],
};

/* ------------------------------------------------------------------ */
/*  WATERLOO                                                           */
/* ------------------------------------------------------------------ */
const waterloo = {
  id: 'waterloo',
  brief: {
    A: { title: 'Percer à Mont-Saint-Jean', text: "Percez le centre anglo-allié : prenez la Haye-Sainte, puis la ferme de Mont-Saint-Jean, qui commande la route de Bruxelles. Hâtez-vous : les Prussiens de Bülow déboucheront du bois de Paris vers 16 h 30, et Plancenoit devra tenir sur votre flanc droit.", goals: ['msj', 'hs', 'belle', 'hougoumont', 'plancenoit'], tip: "La Grande Batterie pilonne déjà la Haye-Sainte : envoyez-y Donzelot, et gardez Lobau en réserve pour Plancenoit." },
    B: { title: 'Tenir la crête', text: "Tenez la crête de Mont-Saint-Jean jusqu'au soir. Hougoumont et la Haye-Sainte sont vos bastions avancés. Blücher a promis de venir : Bülow vers 16 h 30 par le bois de Paris, Zieten vers 19 h par Smohain.", goals: ['msj', 'hs', 'hougoumont', 'papelotte', 'plancenoit'], tip: "Ordonnez à vos divisions de « tenir » ; réservez la cavalerie pour charger les colonnes françaises ébranlées." },
  },
  name: 'Waterloo',
  date: '18 juin 1815',
  subtitle: 'Mont-Saint-Jean',
  blurb: "Il a plu toute la nuit ; les canons s'enfoncent dans la boue. Wellington tient la crête de Mont-Saint-Jean, flanquée par Hougoumont et La Haye-Sainte. Percez avant que les Prussiens de Blücher ne débouchent du bois de Paris.",
  start: h(11, 30), end: h(20, 30), turnMinutes: 30,
  sunrise: h(4, 0), sunset: h(21, 0),
  naval: false,
  ground: { grass: '#6f8a4a', field: '#b3a25a', field2: '#9ba24f', dark: '#4c5e31', frost: 0 },
  weather: [
    { t: h(0), kind: 'rain', label: 'Pluie fine, terres détrempées', vis: 0.7, mud: 0.6, moraleRegen: 0.8 },
    { t: h(13, 0), kind: 'overcast', label: 'Ciel couvert, la boue sèche lentement', vis: 0.85, mud: 0.75, moraleRegen: 0.9 },
    { t: h(16, 0), kind: 'clear', label: 'Éclaircies', vis: 1, mud: 0.9, moraleRegen: 1 },
  ],
  wind: { dir: 225, speed: 0.5 },
  hills: [
    { x: 2500, z: 1000, r: 900, h: 40 },
    { x: 1500, z: 1050, r: 700, h: 35 },
    { x: 3600, z: 1100, r: 700, h: 30 },
    { x: 2600, z: 2500, r: 800, h: 40 },
    { x: 2600, z: 3000, r: 500, h: 35 },
    { x: 4500, z: 2000, r: 600, h: 25 },
  ],
  rivers: [
    { width: 16, pts: [[3900, 3600], [4150, 3100], [4500, 2700], [5000, 2550]] }, // la Lasne
  ],
  ponds: [],
  woods: [
    { x: 1250, z: 1950, r: 230 },
    { x: 4700, z: 2150, r: 380 },
    { x: 400, z: 600, r: 350 },
  ],
  landmarks: [
    { id: 'msj', name: 'Ferme de Mont-Saint-Jean', type: 'farm', x: 2500, z: 500, vp: 5 },
    { id: 'orme', name: "L'Orme de Wellington", type: 'calvary', x: 2350, z: 1100 },
    { id: 'hs', name: 'La Haye-Sainte', type: 'farm', x: 2550, z: 1450, vp: 3 },
    { id: 'sabliere', name: 'La Sablière', type: 'hill', x: 2750, z: 1350 },
    { id: 'hougoumont', name: 'Château de Hougoumont', type: 'chateau', x: 1300, z: 1800, vp: 3 },
    { id: 'merbe', name: 'Merbe-Braine', type: 'village', x: 700, z: 900 },
    { id: 'papelotte', name: 'Papelotte', type: 'farm', x: 3850, z: 1450, vp: 2 },
    { id: 'smohain', name: 'Smohain', type: 'village', x: 4400, z: 1350 },
    { id: 'ohain', name: "Chemin d'Ohain", type: 'calvary', x: 3300, z: 1100 },
    { id: 'belle', name: 'La Belle Alliance', type: 'inn', x: 2650, z: 2300, vp: 3 },
    { id: 'rossomme', name: 'Ferme de Rossomme', type: 'farm', x: 2600, z: 3000 },
    { id: 'plancenoit', name: 'Plancenoit', type: 'village', x: 3950, z: 2800, vp: 2 },
    { id: 'boisparis', name: 'Bois de Paris', type: 'wood', x: 4700, z: 2150 },
    { id: 'lasne', name: 'Pont de la Lasne', type: 'bridge', x: 4350, z: 2900 },
  ],
  roads: [
    ['msj', 'orme'], ['orme', 'hs'], ['hs', 'belle'], ['belle', 'rossomme'], ['orme', 'ohain'], ['ohain', 'papelotte'],
    ['papelotte', 'smohain'], ['orme', 'merbe'], ['merbe', 'hougoumont'], ['hougoumont', 'belle'], ['belle', 'plancenoit'],
    ['plancenoit', 'lasne'], ['lasne', 'boisparis'], ['boisparis', 'smohain'], ['rossomme', 'plancenoit'], ['hs', 'sabliere'],
    ['msj', 'merbe'], ['msj', 'ohain'], ['sabliere', 'ohain'],
  ],
  sides: {
    A: { nation: 'fr', name: 'Armée du Nord', leader: 'Napoléon', leaderTitle: "l'Empereur", hq: 'rossomme', couriers: 6, posture: 'attack', entry: { x: 2600, z: 3550 } },
    B: { nation: 'gb', name: 'Armée anglo-alliée', leader: 'Wellington', leaderTitle: 'le Duc', hq: 'msj', couriers: 6, posture: 'defend', entry: { x: 2500, z: 50 } },
  },
  units: [
    { side: 'A', name: 'Division Jérôme', type: 'inf', men: 6000, at: 'hougoumont', dz: 400, dx: 100, gen: G('Jérôme Bonaparte', 0.9, 0.3, 1.0), order: 'attack', target: 'hougoumont' },
    { side: 'A', name: 'Division Foy', type: 'inf', men: 4500, at: 'belle', dx: -700, dz: -100, gen: G('Foy', 1.1, 0.8, 0.6), order: 'hold' },
    { side: 'A', name: 'Division Quiot', type: 'inf', men: 4000, at: 'belle', dx: -150, dz: -350, gen: G('Quiot', 1.0, 0.6, 0.7), order: 'hold' },
    { side: 'A', name: 'Division Donzelot', type: 'inf', men: 4200, at: 'belle', dx: 300, dz: -350, gen: G('Donzelot', 1.05, 0.6, 0.7), order: 'hold' },
    { side: 'A', name: 'Division Marcognet', type: 'inf', men: 3800, at: 'belle', dx: 700, dz: -300, gen: G('Marcognet', 1.0, 0.5, 0.7), order: 'hold' },
    { side: 'A', name: 'Division Durutte', type: 'inf', men: 3700, at: 'belle', dx: 1100, dz: -350, gen: G('Durutte', 1.05, 0.7, 0.5), order: 'hold' },
    { side: 'A', name: 'Grande Batterie', type: 'art', men: 900, guns: 80, at: 'belle', dx: 200, dz: -600, gen: G('Desales', 1.0, 0.6, 0.6), order: 'bombard', target: 'hs' },
    { side: 'A', name: 'Cuirassiers de Milhaud', type: 'cav', men: 3000, quality: 1.15, at: 'belle', dx: 500, dz: 200, gen: G('Milhaud', 1.1, 0.5, 0.9), order: 'hold' },
    { side: 'A', name: 'Cavalerie de Kellermann', type: 'cav', men: 2800, at: 'belle', dx: -500, dz: 200, gen: G('Kellermann', 1.05, 0.7, 0.7), order: 'hold' },
    { side: 'A', name: 'Corps de Lobau', type: 'inf', men: 6500, at: 'rossomme', dx: 400, dz: -150, gen: G('Lobau', 1.15, 0.8, 0.5), order: 'hold' },
    { side: 'A', name: 'Vieille Garde', type: 'inf', men: 4500, quality: 1.4, at: 'rossomme', dx: -200, dz: -200, gen: G('Drouot', 1.45, 0.6, 0.6), order: 'hold' },
    { side: 'B', name: 'Gardes de Byng', type: 'inf', men: 2000, quality: 1.3, nation: 'gb', at: 'hougoumont', gen: G('Byng', 1.3, 0.7, 0.3), order: 'hold' },
    { side: 'B', name: 'Division Cooke', type: 'inf', men: 3500, quality: 1.15, nation: 'gb', at: 'merbe', dx: 500, dz: 150, gen: G('Cooke', 1.15, 0.6, 0.4), order: 'hold' },
    { side: 'B', name: "Légion allemande du roi", type: 'inf', men: 1200, quality: 1.15, nation: 'hn', at: 'hs', gen: G('Baring', 1.2, 0.7, 0.2), order: 'hold' },
    { side: 'B', name: 'Division Alten', type: 'inf', men: 5000, nation: 'gb', at: 'orme', dx: -250, dz: 50, gen: G('Alten', 1.1, 0.6, 0.4), order: 'hold' },
    { side: 'B', name: 'Division Picton', type: 'inf', men: 4800, nation: 'gb', at: 'ohain', dx: -250, gen: G('Picton', 1.2, 0.6, 0.6), order: 'hold' },
    { side: 'B', name: 'Hollando-Belges de Perponcher', type: 'inf', men: 3800, nation: 'nl', at: 'papelotte', dx: -200, dz: -150, gen: G('Perponcher', 0.9, 0.5, 0.4), order: 'hold' },
    { side: 'B', name: 'Brigade de cavalerie lourde', type: 'cav', men: 1300, quality: 1.15, nation: 'gb', at: 'orme', dz: -350, gen: G('Somerset', 1.1, 0.4, 0.9), order: 'hold' },
    { side: 'B', name: "Brigade de l'Union", type: 'cav', men: 1100, nation: 'gb', at: 'ohain', dx: 100, dz: -350, gen: G('Ponsonby', 1.05, 0.3, 1.0), order: 'hold' },
    { side: 'B', name: 'Artillerie royale', type: 'art', men: 600, guns: 36, nation: 'gb', at: 'orme', dx: 150, dz: 100, gen: G('Frazer', 1.05, 0.6, 0.5), order: 'hold' },
    { side: 'B', name: 'Corps de Bülow', type: 'inf', men: 12000, nation: 'pr', arrive: h(16, 30), entryAt: { x: 4950, z: 2150 }, gen: G('Bülow', 1.15, 0.7, 0.8), order: 'attack', target: 'plancenoit' },
    { side: 'B', name: 'Cavalerie prussienne', type: 'cav', men: 2000, nation: 'pr', arrive: h(17, 0), entryAt: { x: 4950, z: 2150 }, gen: G('Prince Guillaume', 1.0, 0.6, 0.8), order: 'move', target: 'boisparis' },
    { side: 'B', name: 'Corps de Zieten', type: 'inf', men: 8000, nation: 'pr', arrive: h(19, 0), entryAt: { x: 4950, z: 1200 }, gen: G('Zieten', 1.1, 0.7, 0.8), order: 'attack', target: 'papelotte' },
  ],
};

/* ------------------------------------------------------------------ */
/*  TRAFALGAR (bataille navale)                                        */
/* ------------------------------------------------------------------ */
const trafalgar = {
  id: 'trafalgar',
  brief: {
    A: { title: 'Gagner Cadix', text: "La flotte combinée doit rallier Cadix sans se laisser couper. Tenez le centre et la tête de ligne, faites payer cher la percée anglaise, et ne laissez pas vos vaisseaux être pris un à un.", goals: ['cadix', 'centre', 'tete', 'queue'], tip: "Ordonnez à Dumanoir de revenir vers « le centre de la ligne » plutôt que de filer vers Cadix." },
    B: { title: "L'Angleterre compte sur chacun", text: "Coupez la ligne ennemie au centre et à la queue, engagez bord à bord, prenez un maximum de vaisseaux et barrez la route de Cadix.", goals: ['centre', 'queue', 'cadix', 'tete'], tip: "Les deux colonnes sont déjà lancées : gardez les frégates hors du feu, elles portent vos ordres." },
  },
  name: 'Trafalgar',
  date: '21 octobre 1805',
  subtitle: 'Au large du cap',
  blurb: "La flotte combinée fait route vers Cadix, sur une longue ligne irrégulière. Par une brise légère et une forte houle, deux colonnes anglaises arrivent droit sur votre centre. Les ordres partent en canot entre les vaisseaux : gare à ceux qui se perdent sous le feu.",
  start: h(11, 30), end: h(17, 0), turnMinutes: 30,
  sunrise: h(7, 15), sunset: h(18, 30),
  naval: true,
  ground: { grass: '#c9b27a', field: '#bfa36a', field2: '#a88c55', dark: '#7a6a45', frost: 0 },
  weather: [
    { t: h(0), kind: 'clear', label: 'Brise légère de nord-ouest, forte houle', vis: 1, mud: 0.8, moraleRegen: 1 },
    { t: h(15, 30), kind: 'overcast', label: 'La houle grossit, une tempête se prépare', vis: 0.75, mud: 0.8, moraleRegen: 0.9 },
  ],
  wind: { dir: 290, speed: 0.6 },
  land: { // côte espagnole à l'est
    pts: [[5000, 0], [4700, 600], [4550, 1500], [4300, 2100], [4420, 2700], [4650, 3600], [5000, 3600]],
  },
  hills: [], rivers: [], ponds: [], woods: [],
  landmarks: [
    { id: 'cap', name: 'Cap Trafalgar', type: 'tower', x: 4330, z: 2150, vp: 1 },
    { id: 'conil', name: 'Conil', type: 'village', x: 4620, z: 800 },
    { id: 'cadix', name: 'Route de Cadix', type: 'buoy', x: 3900, z: 150, vp: 4 },
    { id: 'centre', name: 'Le centre de la ligne', type: 'buoy', x: 2900, z: 1800, vp: 3 },
    { id: 'tete', name: 'La tête de ligne', type: 'buoy', x: 3500, z: 900, vp: 2 },
    { id: 'queue', name: 'La queue de ligne', type: 'buoy', x: 2400, z: 2800, vp: 2 },
    { id: 'large', name: 'Le large', type: 'buoy', x: 800, z: 1500 },
    { id: 'aceitera', name: 'Hauts-fonds de Trafalgar', type: 'buoy', x: 3800, z: 2700 },
    { id: 'meridien', name: 'Point du rendez-vous', type: 'buoy', x: 1600, z: 2200 },
    { id: 'nord', name: 'Rade du nord', type: 'buoy', x: 1800, z: 400 },
  ],
  roads: [],
  sides: {
    A: { nation: 'fr', name: 'Flotte combinée', leader: 'Villeneuve', leaderTitle: "l'Amiral", hq: 'centre', hqUnit: 'Corps de bataille', couriers: 5, posture: 'defend', entry: { x: 3900, z: 100 } },
    B: { nation: 'gb', name: 'Flotte britannique', leader: 'Nelson', leaderTitle: "l'Amiral", hq: 'large', hqUnit: 'Colonne du vent', couriers: 5, posture: 'attack', entry: { x: 100, z: 1500 } },
  },
  units: [
    { side: 'A', name: 'Escadre de Dumanoir', type: 'ship', men: 4200, guns: 6, at: 'tete', dx: -100, gen: G('Dumanoir', 0.8, 0.3, 0.3), order: 'move', target: 'cadix' },
    { side: 'A', name: 'Corps de bataille', type: 'ship', men: 5000, guns: 7, quality: 1.1, at: 'centre', gen: G('Villeneuve', 1.0, 0.5, 0.4), order: 'hold' },
    { side: 'A', name: 'Vaisseaux de Magon', type: 'ship', men: 3800, guns: 5, at: 'centre', dx: -250, dz: 450, gen: G('Magon', 1.15, 0.7, 0.8), order: 'hold' },
    { side: 'A', name: 'Escadre de Gravina', type: 'ship', men: 4800, guns: 6, nation: 'es', at: 'queue', gen: G('Gravina', 1.05, 0.6, 0.5), order: 'hold' },
    { side: 'A', name: "Escadre d'Alava", type: 'ship', men: 3600, guns: 5, nation: 'es', at: 'queue', dx: 300, dz: -450, gen: G('Alava', 0.95, 0.5, 0.5), order: 'hold' },
    { side: 'A', name: 'Frégates françaises', type: 'frigate', men: 1200, guns: 4, at: 'centre', dx: 500, gen: G('Cosmao', 1.0, 0.8, 0.6), order: 'hold' },
    { side: 'B', name: 'Colonne du vent', type: 'ship', men: 5200, guns: 7, quality: 1.2, nation: 'gb', at: 'large', dx: 500, dz: -500, gen: G('Hardy', 1.2, 0.8, 0.9), order: 'attack', target: 'centre' },
    { side: 'B', name: 'Arrière de la colonne du vent', type: 'ship', men: 4000, guns: 6, quality: 1.15, nation: 'gb', at: 'large', dx: 200, dz: -700, gen: G('Fremantle', 1.1, 0.7, 0.8), order: 'move', target: 'tete' },
    { side: 'B', name: 'Colonne sous le vent', type: 'ship', men: 5500, guns: 7, quality: 1.2, nation: 'gb', at: 'meridien', dx: -400, dz: 300, gen: G('Collingwood', 1.2, 0.8, 0.9), order: 'attack', target: 'queue' },
    { side: 'B', name: 'Arrière de la colonne sous le vent', type: 'ship', men: 4200, guns: 6, quality: 1.15, nation: 'gb', at: 'meridien', dx: -700, dz: 200, gen: G('Tyler', 1.1, 0.6, 0.7), order: 'move', target: 'queue' },
    { side: 'B', name: 'Frégates de Blackwood', type: 'frigate', men: 1000, guns: 4, nation: 'gb', at: 'large', dx: 300, dz: 200, gen: G('Blackwood', 1.0, 0.9, 0.5), order: 'hold' },
  ],
};

export const SCENARIOS = [austerlitz, iena, waterloo, trafalgar];
export const scenarioById = (id) => SCENARIOS.find((s) => s.id === id);

export const NATIONS = {
  fr: { name: 'France', coat: '#25407a', trousers: '#f1ece0', facing: '#b8292f', hat: '#1b1b1f', plume: '#c22a2a', flag: 'fr' },
  ru: { name: 'Russie', coat: '#2f5a3a', trousers: '#ece6d6', facing: '#b8292f', hat: '#1b1b1f', plume: '#e9e3d3', flag: 'ru' },
  at: { name: 'Autriche', coat: '#efe9dc', trousers: '#7fa0c7', facing: '#8e1f2a', hat: '#2a2622', plume: '#d8c04a', flag: 'at' },
  pr: { name: 'Prusse', coat: '#1e2a44', trousers: '#ece6d6', facing: '#c34a1d', hat: '#151515', plume: '#f0f0f0', flag: 'pr' },
  sx: { name: 'Saxe', coat: '#e9e2d0', trousers: '#ece6d6', facing: '#2f6a3a', hat: '#151515', plume: '#d1c04a', flag: 'sx' },
  gb: { name: 'Royaume-Uni', coat: '#b5262b', trousers: '#5d6168', facing: '#1e2a5a', hat: '#1b1b1f', plume: '#f2f2f2', flag: 'gb' },
  hn: { name: 'Hanovre', coat: '#2e4a33', trousers: '#5d6168', facing: '#1b1b1f', hat: '#1b1b1f', plume: '#f2f2f2', flag: 'gb' },
  nl: { name: 'Pays-Bas', coat: '#2c3550', trousers: '#ece6d6', facing: '#e07a1c', hat: '#1b1b1f', plume: '#e07a1c', flag: 'nl' },
  es: { name: 'Espagne', coat: '#efe7d2', trousers: '#2e3a6a', facing: '#a42020', hat: '#1b1b1f', plume: '#d8b13a', flag: 'es' },
};
