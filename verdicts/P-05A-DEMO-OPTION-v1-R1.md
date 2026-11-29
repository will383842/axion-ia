VERDICT A CORRIGER sha=85414886 (R1) : tests/facecam/p05a-demo-prise-retouchee.test.ts, ajouter un test « option éteinte/absente MAIS état déjà porteur de `amelioration: { priseCle }` → le rendu reçoit la clé BRUTE » : la mutation M4 (chaine.ts, `cleFacecam = etat.amelioration?.priseCle ?? entrees.facecam.cle`, sans le garde `ameliorerPrise ?`) survit, 8/8 verts.

## Constat

- Tête vérifiée : 85414886dbf291dbc56d87f09839ee1d81d7269d (pas de « TÊTE CHANGÉE »).
- Diff : 2 fichiers, +223/−1 : `src/moteurs/montage-demo-facecam/chaine.ts` (+36/−1) et un nouveau test (188 lignes). Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret. Petit, cohérent avec le nom de la branche.
- Code lu : option `entrees.demoFacecam.ameliorerPrise === true` (strict), `deps.ameliorer` optionnelle, appelée une fois, résultat gardé dans `etat.amelioration` (clé ou `null`), erreur traitée comme `null`, un pas = une étape, la reprise ne redemande pas. Je n'y vois pas de défaut.
- Tests : `tests/facecam/p05a-demo-prise-retouchee.test.ts` 8/8 verts. Suites voisines (tests/demo-facecam, retouche-chat/lancer-demo, constats/faits-plan-scenes-v20d, dosage-motion/plan-nu) : 23 fichiers, 282 tests verts.
- `tsc --noEmit` (NODE_OPTIONS=--max-old-space-size=6000) : 137 lignes d'erreur sur la branche, liste IDENTIQUE à celle de origin/master (aucune erreur neuve, aucune dans chaine.ts ni le nouveau test).
- Les tests existants de master ne sont pas modifiés par ce diff (aucune fiche fournie : je ne peux pas juger si la fiche annonçait un élargissement).

## Promesse → test nommé

- option absente → clé brute, `ameliorer` non appelée : « option absente : … » OK
- option fausse identique à absente : « option fausse : entrées et propriétés … » OK
- méthode absente, option vraie → brut : « aucune retouche possible … » OK
- une seule demande, clé gardée, rendu avec la retouchée, appelId `demo-ameliorer-<versionId>` : « appelle `ameliorer` UNE fois … » OK
- null → brut sans échec : OK ; exception → brut sans échec : OK
- reprise : retouche gardée / `null` gardé non redemandés : les deux tests « reprise » OK
- **NON couvert** : option éteinte avec un état portant déjà `amelioration` (reprise après bascule de l'option) → brut.

## Mutations (sur chaine.ts, test relancé, fichier restauré après chacune)

- M1 rendu ignore la clé retouchée : tué (2 échecs)
- M2 retrait du try/catch : tué (1)
- M3 retrait du garde `amelioration === undefined` : tué (5)
- **M4 retrait du garde `ameliorerPrise ?` dans le choix de clé : SURVIT (8/8 verts)**
- M5 `null`/erreur → échec : tué (1) (NB : l'écriture de ma commande sed pour M5 a pu être mal appliquée par le shell ; le résultat affiché pour M5 n'est pas fiable, à rejouer)
- M6 `=== true` → `!== undefined` : tué (1)

## À faire

Un test : `{ ...etatPret(), amelioration: { priseCle: RETOUCHEE } }` avec `commande(false)` (et `commande()`), `ameliorer` fournie → `rendus[0].entrees.facecam === lire(BRUTE)`, `ameliorations` vide. Puis rejouer M4 : il doit être tué.
Le code lui-même est correct ; seule la preuve de « éteint = identique » est incomplète. Non vérifié : que le moteur de rendu accepte une prise retouchée (le test utilise une clé `.png`), hors périmètre du diff.
