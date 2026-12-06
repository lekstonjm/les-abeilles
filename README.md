# Les Abeilles — Batailles de l'Empire

**Jouer : https://lekstonjm.github.io/les-abeilles/**

Jeu de stratégie napoléonien en **PWA** (installable, jouable hors ligne), hommage aux grands jeux
d'ordres écrits et d'estafettes. Vous êtes l'Empereur (ou son adversaire) : vous ne quittez pas votre
tente, vous observez la bataille **à la longue-vue** et vous commandez **par dépêches**.

![bataille](icons/icon-192.png)

## Batailles

| Bataille | Date | Particularités |
|---|---|---|
| Austerlitz | 2 décembre 1805 | brouillard matinal puis « soleil d'Austerlitz », étangs gelés, renfort de Friant |
| Iéna | 14 octobre 1806 | brouillard épais jusqu'à 10 h, renforts de Ney, Soult, Murat — et de Rüchel |
| Waterloo | 18 juin 1815 | boue (artillerie ralentie, boulets amortis), Prussiens de Bülow puis de Zieten |
| Trafalgar | 21 octobre 1805 | bataille navale : vent, houle, dépêches portées en canot, vaisseaux pris |

## Règles en bref

- **Ordres** : à l'écritoire, choisissez une troupe, une action (se porter sur, occuper, attaquer/charger,
  bombarder, tenir, se replier) et un **point de repère** (ferme, pont, calvaire, village, bois…).
  La dépêche est rédigée dans le style de l'époque et confiée à une **estafette**.
- **Estafettes** : elles suivent les routes, mettent du temps, reviennent avec un **rapport**. Au plus
  **deux estafettes à la fois par tronçon de route** (les autres attendent à l'embranchement) et un
  nombre limité de cavaliers au quartier général. Si l'ennemi tient le chemin, la dépêche est
  **interceptée** — et l'adversaire peut la lire dans son journal.
- **Sans ordre**, chaque général agit selon son **autonomie** et son tempérament.
- **Armes** : l'infanterie est lente, occupe et tient (à couvert dans les fermes, villages, châteaux),
  forme le carré face à la cavalerie ; la cavalerie est rapide, charge, ne peut pas occuper et revient
  se rallier essoufflée ; l'artillerie est très lente et pilonne à distance.
- **Moral** : l'attrition et les saignées brutales font fléchir puis débander les troupes ; la fermeté
  du général joue. Une armée qui a perdu la moitié de sa force se disloque.
- **Visibilité** : à l'œil nu on ne voit que de près ; la longue-vue porte loin, sauf dans le brouillard,
  la pluie, au crépuscule ou derrière la **fumée de la poudre**. Les collines et les bois masquent.
- **Tours** : le temps est figé pendant la rédaction, puis une demi-heure s'écoule. Contre l'ordinateur,
  ou à deux sur le même appareil (on se passe la plume).
- **Victoire** : objectifs ★ tenus à la nuit, pertes infligées, ou dislocation de l'armée adverse.

## Commandes

- Glisser : regarder autour · Molette / pincement : longue-vue · Espace : longue-vue
- O : ordre du jour (mission et objectifs) · C : carte (glisser, pincer, molette) · E : écritoire · J : journal · Entrée : laisser le temps s'écouler
- Un tutoriel guide la première partie ; il se relance depuis le menu ☰ en jeu
- Toucher une troupe amie : lui écrire · toucher un repère : le désigner comme objectif

## Lancer

Aucun outil de construction : servez simplement le dossier en HTTP.

```sh
python3 -m http.server 8000
# puis http://localhost:8000
```

Pour l'installer comme application, ouvrez la page dans un navigateur récent et choisissez
« Installer » / « Ajouter à l'écran d'accueil ». Le service worker met tout en cache.

## Structure

- `js/sim.js` — moteur de simulation (mouvements, feux, mêlées, moral, estafettes, visibilité, victoire), sérialisable
- `js/ai.js` — l'état-major adverse, qui écrit lui aussi des ordres portés par estafettes
- `js/scenarios.js` — cartes, repères, routes, météo, ordres de bataille
- `js/render.js` — diorama Three.js : terrain peint, figurines de bois laqué, fumée en ouate
- `js/mapview.js` — carte d'état-major dessinée
- `js/main.js` — interface, tours, sauvegarde

## Crédits

- [three.js](https://threejs.org) (MIT) — `vendor/`
- Polices IM Fell English et Pinyon Script (SIL Open Font License) — `fonts/`
