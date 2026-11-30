VERDICT OK sha=851d9262 (R1) — 2 fichiers (courbe-accroche.ts +237, son test +362), vitest rythme-video 5 fichiers/206 tests verts, tsc : 180 erreurs identiques à master (0 neuve, 0 dans rythme-video), 5 mutations sur 6 tuées

Tête vérifiée : 851d92622e31820fc330777dee439b873b28a16b (conforme, pas de « TÊTE CHANGÉE »).

Périmètre : le diff ne touche que `src/briques/rythme-video/courbe-accroche.ts` et `tests/briques/rythme-video/courbe-accroche.test.ts`. Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret. Cohérent avec le nom de la branche. Module pur et total (pas d'horloge, de réseau, de hasard), imports limités à `./constantes` et `./correspondances`.

Lecture du code : paliers courte/longue, rampe de 2 s centrée, `Object.hasOwn` contre les clés héritées, garde-fou `TRANCHES_MAX`, `trancheMs` invalide ramené à 30 s, durées ≤ 0/NaN/∞ traitées. Aucun défaut réel trouvé. Chaque comportement annoncé a un test nommé (29 tests : cibles, accroche, lissage, tranches, durées extrêmes, <20 s, cadre, totalité).

Mutations (sur le test du fichier) :

- FACTEUR_FIN_LONGUE 0,8→0,85 : tuée (6 échecs)
- seuil `>=` 20 s → `>` : tuée
- LISSAGE_MS 2000→1000 : tuée
- `Object.hasOwn` → `in` : tuée
- `tMs > dureeMs` → `>=` : tuée
- ACCROCHE_COURTE_MAX_MS 15000→16000 : SURVIT (voir remarque 1)

REMARQUES NON BLOQUANTES :

1. La borne haute de 15 s de l'accroche courte est inatteignable : pour durée ≤ 60 s, 25 % ≤ 15 s. La constante et le test « 3 s au minimum, 15 s au maximum » ne peuvent donc pas distinguer 15 de 16 s. Soit retirer la borne, soit la commenter comme garde-fou inerte.
2. tsc complet : 180 erreurs préexistantes sur master (ex. tests/zernio/stop-01b…), hors périmètre ; tsc sans `--max-old-space-size` fait un OOM sur ce dépôt.
3. `pnpm install --frozen-lockfile` a demandé un `--store-dir` hors dépôt (magasin par défaut en lecture seule) ; aucun lockfile modifié.
