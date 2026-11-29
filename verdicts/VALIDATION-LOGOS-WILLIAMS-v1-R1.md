VERDICT OK sha=c723f4c1 (R1) — 2 fichiers (donnees.ts, donnees.test.ts), tests/logos-marques + tests/briques/logos-outils 8 fichiers/107 tests verts, tsc = 175 erreurs identiques à master (aucune neuve), diff src = 139 statuts seuls ; mutation par comptage : 139 « valide » / 0 « a-valider » dans les données.

Tête vérifiée : c723f4c19d0ebc8dd746b9f2e3b0ceeb59257e5c (conforme, pas de « TÊTE CHANGÉE »).

## Périmètre

- `git diff --stat origin/master...` : `src/briques/motion/logos-marques/donnees.ts` (149+/142-) et `tests/logos-marques/donnees.test.ts` (11 lignes). Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret.
- Cohérent avec le nom de branche (validation des logos par Williams).

## Exactitude du diff src

- Après normalisation de `statut: "…"`, les lignes -/+ s'apparient toutes (aucune ligne orpheline) : `id`, `nom`, `couleur`, `vue` et `d` (tracés) sont inchangés. Seuls le commentaire d'en-tête et le `statut` des 139 entrées passent de `a-valider` à `valide`.
- Comptage dans le fichier final : 139 `statut: "valide"`, 0 entrée `a-valider` (la seule occurrence restante est le type `"a-valider" | "valide"`, conservé à dessein).

## Tests

- `tests/logos-marques/donnees.test.ts` : le test existant est renommé et inversé (« …toutes validées par Williams »), plus un test « les 139 entrées portent le statut « valide » » (longueur 139, filtre valide = 139, filtre non-valide = []). Toute entrée restée `a-valider`, en trop ou en moins ferait échouer ces tests.
- `npx vitest run tests/logos-marques tests/briques/logos-outils` : 8 fichiers, 107 tests, tous verts. Les occurrences de `a-valider` dans `logos-outils` concernent un autre manifeste, non touché.

## tsc

- `npx tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=6144, sinon abandon mémoire) : 175 erreurs sur la tête ET 175 sur origin/master, listes identiques (`diff` vide) ; 0 dans `logos-marques`. Origine : module `remotion` absent de l'environnement du relecteur. Aucune erreur neuve.

REMARQUES NON BLOQUANTES :

- Les deux tests de statut sont redondants ; un seul suffirait.
- Aucun test ne fige qu'un consommateur écarte les logos `a-valider` (filtre `statut === "valide"` côté moteur) : à ajouter en PR de suivi si un tel filtre existe.
- Le commentaire d'en-tête « Ne pas modifier à la main » contredit la modification manuelle du statut ; à régénérer par le script ou reformuler.
- Mutation « une seule entrée repasse à a-valider » vérifiée par comptage, non rejouée mécaniquement.
