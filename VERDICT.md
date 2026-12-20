# Relecture 4213 v2 — angle « données »

Tête relue : 55745336f296cd1739aed1493219e0906615cbc1 (branche `claude/appel-avant-allumage`, contre `origin/main`).

## Verdict : BON AVEC RÉSERVES

Aucun bloquant. La décision écrite du 2026-12-18 n'était pas présente sur `consignes/s3` : la relecture s'appuie sur le verdict de correction et sur le code.

## Ce qui est correct (relu)

- `acceptation-appel.ts` : transaction Serializable relancée par `avecRelanceSerialisation`, verrou de la ligne d'avenant en première requête, `maintenantTx` pris dans la fonction relancée, éligibilité (statut, SIREN, retrait, résiliation) et contrat relus avec `tx`. Alerte et mise en file après la transaction.
- Deux acceptations simultanées : la mise à jour est conditionnelle (`statut = propose` et version) et lève « ligne changée » si le compte n'est pas 1 ; le perdant est ramené au résultat « déjà accepté » par `rattraperCourse`. Pas de double écriture.
- `reception-en-service.ts` : interrupteurs relus sans cache dans la transaction de pose d'offre ; erreur de lecture = fermé. `offreDejaPosee` ne retient que la garde posée ou un état né d'une offre.
- Aucun `.delete(`, `.deleteMany(` ni `DELETE FROM` ajouté dans `src/` hors tests ; aucune migration ni dépendance ajoutée.

## Constats

### Important

Aucun.

### Mineur

1. `src/features/apporteurs-reseau/avenant-page/acceptation-appel.ts` (construction de `preuve`, avant la transaction) : `preuve.accepteAt` et le texte rempli portent l'heure `maintenant` prise avant la transaction, alors que la colonne `accepte_at` reçoit `maintenantTx`. Après une relance de sérialisation, les deux peuvent différer de quelques secondes. Scénario : conflit de sérialisation puis relance. Correctif : recalculer `accepteAt` depuis `maintenantTx` dans la transaction, ou documenter que la preuve date du clic.
2. `src/features/apporteurs-reseau/attribution-appel.ts` (`ecrireAppel`, branche `memeApporteur`) : l'attribution écrase `appelEtat` en `attribuee` mais ne touche pas `gardeJusquAt`. Si une garde était posée, `offreDejaPosee` reste vrai (par `gardeJusquAt`) et les e-mails continuent réception éteinte ; sinon ils s'arrêtent. Le comportement dépend donc d'une colonne que l'attribution ne remet pas à zéro. Correctif : confirmer par un test Postgres le cas « garde posée puis attribution, réception éteinte », et trancher dans la description de la PR.
3. `rattrapage-emails-appel.ts` : le calcul `enService` est fait une seule fois en début de passage ; un interrupteur éteint en cours de passage n'est vu qu'au passage suivant. Les envois eux-mêmes sont relus au départ par `relecture-au-depart.ts`, donc sans conséquence sur les données.

## Tests lancés (résultats réels)

- Vitest ciblé : `reception-en-service`, `envois-appel-suivent-la-reception`, `rattrapage-offre-appel`, `relecture-au-depart.appel`, tout `src/features/apporteurs-reseau/avenant-page`, tout `src/lib/equipe` : 99 fichiers, 1 511 tests, tous verts.

## Non joué

- Essais Postgres (`*appel*-postgres.spec.ts`) : base non démarrée dans cette relecture ; je m'appuie sur les 327 tests verts annoncés par la correction.
- Parcours Playwright 29 et 31 : non rejoués (build complet requis).
- `tests/unit/ci` : non rejoué (aucun fichier de CI ni de workflow touché par cette relecture).
