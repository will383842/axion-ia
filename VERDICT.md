2046ba81 (#4129 `claude/console-appels-c2`, delta 095165db..2046ba81, tête relue) : BON AVEC RÉSERVES

Relecture seule, rien poussé sur la PR. La branche contient #4114 (76cbc8f4, relu dans `verdict/4114-delta`).

## Constats du verdict 4129
1. **Limite exacte : corrigé.** `file-appels.ts:182` (`<= maintenant`). Test « heure limite exacte » (`file-appels.spec.ts`) : à la seconde = « pas pris à temps », 1 ms avant = idem, 1 ms après = « Raison non connue ».
2. **Lecture coupée à 1 500 : corrigé par l'honnêteté, pas par la lecture.** Le tri reste `creeAt asc` + `take 1501` ; `MESSAGE_TRONQUEE` dit maintenant « seules les demandes les plus anciennes sont lues, et 500 cartes au plus sont affichées » (`file-appels.ts:41-43`). Test : l'urgente de la queue est écartée, la file se dit tronquée, tri et borne figés. Réserve : une demande récente peut toujours manquer, et la **pastille du menu n'affiche pas ce message** (elle compte la même lecture). À traiter avant un gros volume : filtrer en base les demandes sans suite possible.
3. **Coût de la pastille : corrigé en partie.** Cache de 30 s en mémoire (`demandes-nav-counts.ts:116-132`), une erreur n'est pas mise en cache, test des deux cas. Réserves : la lecture n'est toujours pas conditionnée au rôle (une fois par 30 s et par instance au lieu de chaque affichage) ; le cache est par processus et ne distingue pas les bases (sans effet en production).
4. **Nom et e-mail chiffrés lus : à clore, la prémisse du verdict était fausse.** `estSoumissionDeTest(s)` (`garde-test.ts:22-27`) déchiffre et lit nom et e-mail pour écarter les demandes de test ; les retirer du `select` laisserait passer des demandes de test dans la file. Le delta le dit en commentaire (`file-appels.ts:376`). Rien n'est affiché.
5. **Double appel : corrigé.** `compterDemandesARappeler` sort de tout `try` (`demandes-nav-counts.ts:163`) ; échec de `compterGardesAFaire` → on rend `base` ; échec de lecture des interrupteurs ou de la file → un seul appel de repli. Éteint : mêmes nombres qu'avant.
6. **Accessibilité des titres : corrigé.** Texte en casse normale (« À appeler maintenant », « Chez un apporteur », `FileAppels.tsx:140,150`), capitales par la classe `uppercase`. Tests de composant mis à jour.
7. **Journal sans tri : corrigé.** `orderBy id asc`, plafond nommé `PLAFOND_JOURNAL = 5000`, la file se dit tronquée quand il est atteint ; test dédié.

## Nouveau défaut ?
Aucun bloquant. Le libellé de l'interrupteur est redevenu normal au branchement, comme l'attend le test de #4114 (`interrupteurs.spec.ts` : lecteur présent, libellé sans « pas encore branché », « file des clients à appeler »). Mineur : `compteFileAppelsEnCache` compare `|t - at|` en valeur absolue ; une horloge qui recule de moins de 30 s resservirait un compte, sans conséquence.

## Preuves
- `tsc --noEmit` à la tête : 0 erreur.
- Vitest ciblé (interrupteurs, pastille, file d'appels `.ts` et `.tsx`, composants de collaborateurs) : 15 fichiers, 161 verts.
- Mutations (annulées, toutes tuées) :
  1. `<=` → `<` à la limite (`file-appels.ts:182`) : le test « heure limite exacte » rougit (elle survivait avant le delta).
  2. cache de la pastille désactivé : le test « deux affichages à moins de 30 s » rougit.
