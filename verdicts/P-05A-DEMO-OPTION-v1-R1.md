VERDICT OK sha=dff89edd (R1) — 2 fichiers (chaine.ts +36/-1, p05a-demo-prise-retouchee.test.ts +200), 9/9 tests P-05a + 23 fichiers/282 tests voisins verts, tsc 157 erreurs = 157 sur master (aucune neuve), 6 mutations toutes tuées

Tête vérifiée : dff89edd4b9906979720ca53669915e219d7a9ac (pas de « TÊTE CHANGÉE »).

## Diff

- `git diff --stat origin/master...origin/video/P-05A-DEMO-OPTION-v1` : `src/moteurs/montage-demo-facecam/chaine.ts` et `tests/facecam/p05a-demo-prise-retouchee.test.ts` seulement. Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Petit et cohérent avec le nom de la branche.
- Ajouts : `DependancesDemo.ameliorer?`, `EtatDemo.amelioration?`, `ameliorerPriseDemo()` (lit `entrees.demoFacecam.ameliorerPrise === true`), bloc au début de l'étape 5 (retouche une fois, résultat gardé, erreur → `null`), `cleFacecam` passée à `urlLecture`. Même schéma que `chaine-v4.ts:711` (facecam animée).

## Vérifications

- `npx vitest run tests/facecam/p05a-demo-prise-retouchee.test.ts` : 9/9.
- Voisins (`tests/demo-facecam`, `retouche-chat/lancer-demo`, `constats/faits-plan-scenes-v20d`, `dosage-motion/plan-nu`) : 23 fichiers, 282 tests verts.
- `tsc --noEmit` (NODE_OPTIONS 6 Go) : 157 erreurs sur master comme sur la branche ; seul écart : ordre des unions dans 2 messages (`tests/image-video/alerte-guillemets`, `parcours-varies`), non lié. Aucune erreur dans `montage-demo-facecam` ni `p05a`.
- Mutations (chaque fois la suite P-05a rouge, puis restauration) : retrait de `etat.amelioration === undefined` (5 échecs) ; clé toujours brute (2) ; `catch` qui relance (1) ; clé toujours retouchée (1) ; retrait de `ameliorerPrise &&` dans la condition (2) ; `=== true` → `!== undefined` (2).

## Promesses ↔ tests nommés

- Éteint = identique (option absente/fausse, y compris état déjà porteur de `amelioration`) : 3 tests « éteint = identique ».
- Méthode absente, option vraie → clé brute, pas de `amelioration` : « aucune retouche possible ».
- Une seule retouche, `appelId` `demo-ameliorer-<versionId>`, un pas = une étape : « appelle `ameliorer` UNE fois… ».
- `null` / exception → brute, pas d'échec : deux tests dédiés.
- Reprise (clé retouchée et `null` gardés, pas de nouvel appel) : deux tests « reprise ».

## Remarques non bloquantes

1. Aucune fiche fournie : « les tests de master que la fiche dit figer sont-ils élargis » n'est pas vérifiable. Le diff ne modifie AUCUN test existant ; seul un fichier de test neuf est ajouté, et les tests voisins existants passent inchangés.
2. Option inerte en l'état : ni `deps-demo-studio.ts` ni aucun appelant ne fournit `ameliorer` ni ne pose `demoFacecam.ameliorerPrise` (grep). Cohérent avec « option ÉTEINTE par défaut », mais le câblage reste à faire dans un lot suivant.
3. Cas limite sans test : état antérieur déjà entièrement rendu, option vraie, `amelioration` indéfini → une retouche inutile est demandée avant que le pas ne se termine (pas de nouveau rendu, `aSoumettre` faux). Sans conséquence fonctionnelle, coût d'un appel.
4. `amelioration` n'est pas repris dans `RepriseDemo` : une retouche d'une version suivante redemande une retouche (nouveau `versionId`), ce qui est cohérent avec l'`appelId`.
