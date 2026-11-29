VERDICT OK sha=8829a3b0 (R1) — 3 fichiers neufs (+539, rien d'existant modifié, aucun .github/deploiement/gardes/echecs-connus), vitest defile-etiquettes 11/11 et tests/briques/motion 367 passés, eslint propre, regles-de-fer 0 défaut, 7 mutations toutes détectées
TÊTE : 8829a3b0ff9b3d272234cfbc75bed8d5a9673f1e (conforme), 1 commit au-dessus de origin/master.

Périmètre : src/briques/motion/ecrans-couverture/defile-etiquettes.ts (pur, éteint, `DEFILE_ETIQUETTES_ACTIF = false`), studio-rendu/compositions/commune/ecrans-couverture/DefileEtiquettes.tsx (dessin seul, éteint), tests/briques/motion/defile-etiquettes.test.ts. Cohérent avec le nom de la branche. Aucun test existant de master modifié ou à élargir.

Vérifications :

- `pnpm install --frozen-lockfile --store-dir /tmp/...` (le magasin par défaut est en lecture seule).
- `npx tsc --noEmit -p .` : OOM au tas par défaut ; avec 6 Go, des erreurs existent uniquement dans des tests Zernio préexistants, AUCUNE dans les 3 fichiers du diff.
- Géométrie relue : l'entrée d'une carte est le vrai franchissement de la zone (`entree = i*pas/vitesse`, bord d'attaque = bord de zone − vitesse·t), rangée = colonne transposée via `geometrieFil` ; vitesse linéaire en t ; ratio 9:16 exact ; cadre carré → rangée.
- Promesses ↔ tests nommés : deux formats + ratio 9:16 ; zone 6 % et contenance ; vitesse constante (courte et longue) ; angles ±8° d'amplitude pleine et graine ; garde des textes (marque, pseudo, #, adresse, > 3 mots, vide) ; étiquette 4 images après l'entrée réelle ; 2..6 cartes ; valeurs limites (NaN, ±∞, 0, négatif) ; déterminisme ; sans vidéo/son.
- Mutations (chacune fait échouer ≥ 1 test) : facteur 2 de l'angle, 4→3 images, ratio carte, seuil de 3 mots, garde `texteGenerique` neutralisée, `>=`→`>` sur le cadre carré, bord d'attaque.

REMARQUES NON BLOQUANTES :

- Le .tsx n'est testé que par lecture de sa source (regex) : aucun rendu Remotion testé ; à compléter à l'étape de branchement.
- Passé la dernière carte, le défilé se vide (pas de bouclage) : à trancher au branchement selon la durée de la séquence.
- Nommage `DEFILE_ETIQUETTES_ACTIF` (brique) vs `DEFILE_ETIQUETTES_ACTIVE` (composition) : incohérent, sans effet.
- `tsc -p .` demande plus de mémoire que le défaut Node sur ce dépôt.
