VERDICT OK sha=72ab0815 (R1) — 3 fichiers (+1058, tout neuf : module pur, composant, test), vitest plein-ecran-icone.test.ts 36/36, tsc 175 erreurs avant = 175 après (aucune dans les fichiers touchés), mutations non lancées

Tête vérifiée : 72ab08153a38dbcbdb5b1ebc5d0897281ae653b8 (conforme à 72ab0815).

Périmètre : seulement `src/briques/motion/ecrans-couverture/plein-ecran-icone.ts`, `studio-rendu/compositions/commune/ecrans-couverture/PleinEcranIcone.tsx`, `tests/briques/motion/plein-ecran-icone.test.ts`. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Aucun test existant modifié (donc rien à « élargir » ; aucune fiche fournie). Les fichiers sont nouveaux et non importés ailleurs ; `PLEIN_ECRAN_ICONE_ACTIF = false`.

Vérifications :

- `pnpm install --frozen-lockfile` (store local, le magasin système est en lecture seule), `vitest run` : 36 tests passent.
- `tsc --noEmit -p .` (avec `--max-old-space-size=6000`, sinon OOM sur master aussi) : 175 erreurs sur master et sur la branche, aucune ne mentionne les fichiers touchés ; `tsc -p studio-rendu` : aucune erreur sur PleinEcranIcone.
- Chaque comportement a un test nommé : interrupteur éteint, fonds noir/terracotta et jamais terracotta sur noir, zone sûre à 6 %, icône ≤ 30 %, colonne 9:16 / ligne 16:9, 1 à 3 mots et refus de 4, entrée en 8 à 10 images, pastille au début de SON mot, sortie en 6 images (opacité, échelle, décalage), appel à trois arguments, fin strictement après le dernier début, flou de mouvement en sortie, déterminisme, composant (textes, ordre, longueurs différentes, échos, couleurs), gardes statiques.

REMARQUES NON BLOQUANTES :

- Mutations non exécutées : à passer dans une PR de suivi (ex. `PART_ICONE_MAX`, `MARGE_PLEIN_ECRAN`, `ENTREE_IMAGES`, comparaison `fin <= dernierDebut`).
- `pleinEcranAuTemps` accepte des débuts égaux (non strictement croissants) et des débuts négatifs : à documenter ou tester explicitement.
- Le chemin « rôle d'icône inconnu → étoile » du composant (`nomIcone`) n'a pas de test nommé qui le prouve.
- `tailleTexte` est une approximation (0,62 × longueur) : pas de test sur un mot très long (la pastille a `overflow: hidden`).
- Pas de fiche fournie : conformité aux promesses de la fiche non vérifiable, jugée sur le diff seul.
