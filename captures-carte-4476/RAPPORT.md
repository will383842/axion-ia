# Captures de la carte de France, PR #4476

Prises le 22/12/2026 sur le commit `df92d0c6` de la PR, avec Chromium, sur un serveur local de développement.
Aucun code n'a été modifié.

## Verdict

- **Accueil et `/fr/equipe` à 1440 px : bon.** Étiquettes lisibles, rien de coupé, zoom net.
- **`/fr/journee-ia` : à corriger**, sur ordinateur comme sur téléphone.
- **Téléphone, les trois pages : à corriger.** Les points des personnes et du siège disparaissent quand le réglage « petite fiche de la carte » est éteint.

## Défauts constatés

### 1. `/fr/journee-ia` : noms de villes énormes

« Nantes », « Toulouse », « Saint-Étienne » et « Siège » s'affichent en 38 px au lieu de 12 px. À 1440 px, « Toulouse » recouvre le point de Bordeaux et sort du dessin de la France. Faute de place, les autres villes n'ont plus de nom.

Cause : l'ancienne règle `.p27 .carte-j .vl { font: 600 38px … }` de `public/refonte/pages/journee-ia.css` (ligne 64) s'applique à la nouvelle carte. Elle était déjà là avant la PR. Le correctif des raccourcis `font` fait dans la PR ne la touche pas.

Voir `journee-ia-1440-vue-ensemble.png`, `journee-ia-1440-zoom.png`, `journee-ia-390-zoom.png`.

### 2. `/fr/journee-ia` : légende et régions illisibles

Le texte de la légende (« Spécialistes IA », « Siège · Grenoble »…) est crème sur fond crème. Même chose pour les régions sans personne (Normandie, Corse…).

La carte reste aussi petite sur cette page (504 px de large à 1440 px) : ce n'est pas le panneau large de l'accueil. Le bloc fait environ 1 970 px de haut avec 22 personnes.

### 3. Téléphone : points invisibles, ronds noirs vides

À 390 px sur écran tactile, réglage `equipe.mini_fiche_carte` éteint (sa valeur par défaut) : aucun point de personne, pas de point Siège, et les groupes sont des ronds noirs vides (sur `/fr/equipe`, il reste le nombre au centre). Après zoom, le mot « Siège » apparaît seul, sans son point.

Cause : sur écran tactile, `carte-personnes-css.ts` cache les points « souris » et montre les points « tactiles », mais ceux-ci ne sont créés que si le réglage est allumé. Cette règle existait avant la PR. Une fenêtre de 390 px sur ordinateur ne montre pas le défaut.

Avec le réglage allumé, les points sont bien là (`*-390-vue-ensemble-mini-fiches.png`). **À vérifier : l'état du réglage en production**, que je ne peux pas lire d'ici.

Voir `accueil-390-vue-ensemble.png`, `equipe-390-vue-ensemble.png`, `journee-ia-390-vue-ensemble.png`.

### 4. Téléphone, réglage allumé : petite fiche écrasée et coupée

Sur l'accueil et `/fr/equipe`, toucher le point de Grenoble ouvre une fiche écrasée en colonne étroite et coupée au bord droit de l'écran. Sur `/fr/journee-ia`, l'étiquette géante « Marseille » passe derrière la fiche et sort de l'écran.

Voir `accueil-390-fiche-ouverte-mini-fiches.png`, `equipe-390-fiche-ouverte-mini-fiches.png`, `journee-ia-390-fiche-ouverte-mini-fiches.png`.

### 5. Point Siège parfois recouvert

- **Ordinateur, personne à Grenoble** : le point de la personne se pose exactement sur le point Siège. On ne voit plus que son halo.
- **Ordinateur, personne à Grenoble en moins** : le point Siège est bien visible, sur les trois pages.
- **Téléphone, `/fr/journee-ia`** : le groupe de Marseille touche le point Siège, et sa zone à toucher passe devant.
- **Téléphone, accueil** : la zone à toucher du groupe de Marseille mord sur celle du Siège, mais le point se voit.

### 6. Détails

- À 390 px sur `/fr/journee-ia`, « personnes » et « rôles » se touchent.
- À 390 px, les villes n'ont pas de nom à la vue d'ensemble : c'est prévu par la feuille de style sous 480 px.
- À 390 px, le bouton « + » zoome sur le centre de la France : à ×4, on voit surtout une zone vide.

## Contrôles

| Page             | Largeur | Étiquettes                       | Débordement horizontal | Point Siège                                          |
| ---------------- | ------- | -------------------------------- | ---------------------- | ---------------------------------------------------- |
| `/fr`            | 1440    | lisibles, non coupées            | aucun                  | visible, sauf si une personne est à Grenoble         |
| `/fr`            | 390     | pas de noms à ×1                 | aucun                  | absent si réglage éteint                             |
| `/fr/journee-ia` | 1440    | **énormes, recouvrent un point** | aucun                  | visible, sauf si une personne est à Grenoble         |
| `/fr/journee-ia` | 390     | **énormes après zoom**           | aucun                  | absent si réglage éteint, touché par un groupe sinon |
| `/fr/equipe`     | 1440    | lisibles, non coupées            | aucun                  | visible, sauf si une personne est à Grenoble         |
| `/fr/equipe`     | 390     | seul « Siège » à ×1              | aucun                  | absent si réglage éteint                             |

Débordement mesuré à la vue d'ensemble et après l'action (zoom ou fiche ouverte) : 0 px partout. Une fiche peut quand même être coupée au bord, comme au point 4.

## Les captures

- `*-vue-ensemble.png` et `*-zoom.png` : 22 personnes fictives, réglage éteint. Zoom par deux doubles-clics (1440 px) ou deux doubles-touchers (390 px). `journee-ia-390-zoom.png` est à ×8, les autres à ×4.
- `*-mini-fiches.png` (390 px) : les mêmes, réglage allumé. `fiche-ouverte` : un point a été touché.
- `*-sans-personne-a-grenoble.png` : réglage allumé, 21 personnes. Zoom au bouton « + » à 390 px.

## Limites

- Les 22 personnes sont celles de la page de démonstration du dépôt, mises dans une base locale. En production il y en a moins : la carte y sera moins chargée.
- L'en-tête du site est masqué sur les captures, car il restait collé par-dessus la carte.
- Téléphone simulé par Chromium, pas un vrai appareil. Firefox et Safari non testés.
