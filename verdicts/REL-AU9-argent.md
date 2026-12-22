BON — relecture argent et données de #4556 (tête 4960bbc5, contre `claude/au6-commission-partners`). Aucun défaut bloquant. À fusionner après #4531.

- (1) Empreinte : elle suit le code depuis `payloadDevisSigne` (moteur, reconnaissance de ligne, blocages) et entre dans `GRILLE_VERSION`. 17 mutations à moi (prorata, plafond, récurrent, Journée IA, arrondi, ligne négative…) : toutes vues.
- (2) Ligne négative : une ligne au total du devis, « à qualifier », sans montant, conforme au contrat v3. Total négatif : aucun événement, signature conservée ; un total faux reste refusé.
- (3) Rejeu : clé `devis.signe:<id>` et `skipDuplicates` inchangés ; un changement de version ne réémet rien.
- (4) Canal éteint ; aucune migration, donnée, CI ni variable touchée. Grille v5 : seule la version d'événement change (v1 à v4 intactes).
- (5) Sans le correctif (`payloads.ts` et `devis.ts` d'AU6) : 9 tests rougissent, dont les 8 cas de devis négatif.
- Joués : partners et partners-sync 430 verts ; apporteurs-reseau en 2 tranches, 7 385 verts (délai de 20 s) ; `tsc`, ESLint, Prettier, grille, cliquet, inertie verts. Fusion avec `origin/main` sans conflit, 435 tests ciblés verts dessus. Non joués : Postgres, E2E.

Non bloquant :
- `partners-sync/producteurs/devis.ts:288` et `:322` : durée et prix public des offres hors empreinte. Une modification peut faire passer une ligne de « calculée » à « à qualifier » (ou l'inverse) à version égale ; `jours` et `prixReferenceHtCents` la montrent dans l'événement.
- `version-des-regles.spec.ts:81` et `:108` : import par défaut ou `* as` ignoré sans alerte ; aucun aujourd'hui dans ces règles.
- `partners-sync/producteurs/devis.ts:159` : un total négatif ne se voit qu'au journal, et `devis.emis` a pu partir avant. Avant l'ouverture : prévoir une alerte, et importer la grille v5 chez Partners.
