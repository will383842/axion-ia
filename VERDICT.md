# Verdict SEO-3880 : PR #3880 remise à jour avec main

Branche : `seo/equipe-confinement-suite` (fusion de `origin/main`, pas de rebase, pas de push forcé). La PR reste en brouillon.

## Conflits résolus (6) et choix faits

- Le clone de la routine était superficiel (« unrelated histories ») : `git fetch --unshallow` d'abord, puis fusion normale.
- `scripts/seo-equipe/agent-confine.sh` (ajouté des deux côtés) : version de la PR. Elle contient celle de main plus `reinitialiser`, `binaire`, la sonde d'environnement et `tuer` par uid réel.
- `.github/workflows/seo-equipe-api.yml` : version de main (réservation et solde de dépense L7, empreintes, `run_id`, consigne de reprise des branches), puis ré-application des apports de la PR : copie de claude en exécution seule (`binaire`), `reinitialiser` avant chaque compte avec échec fermé, trois étapes de preuve du job « confinement » (réglages, clé, uid réel) et l'entête.
- `docs/equipe-seo-geo/CONSIGNE.md`, `Depenses.tsx`, `plafonds-equipe.spec.ts` : version de main (doublons de la PR).
- `tests/unit/ci/seo-equipe-api.spec.ts` : version de main, plus les tests de la PR réappliqués (réglages, clé, uid réel, `tuer`) ; deux options de banc ajustées à la main (`reinitialiser`).
- Aucun conflit sur `ci.yml`, `Dockerfile`, `deploy-coolify.yml`, `src/proxy.ts` ni le blog.

## Ce qui reste de la PR par rapport à main

3 fichiers seulement : le workflow `seo-equipe-api.yml`, `agent-confine.sh` et `seo-equipe-api.spec.ts`. Le reste de la PR était déjà dans main.

## Tests réellement lancés

- Vitest : `seo-equipe-api.spec.ts` (134), `plafonds-equipe.spec.ts` (6), `seo-equipe-api-depense-l7.spec.ts` (40), `seo-equipe-depense-l6-garde-fous.spec.ts` (5), `seo-equipe-alerte-plafond.spec.ts` (3) : tous verts.
- Prettier 3.9.6 : workflow et spec propres. ESLint sur le spec : propre.
- `tsc --noEmit` (tas de 10 Go) : sans erreur. YAML du workflow valide, `bash -n` du script OK.

## Réserves

- `shellcheck` absent du runner : non joué.
- Les étapes du job « confinement » (réglages, clé, uid réel) ne s'exécutent que sur un runner GitHub (sudo, utilisateur `agent-seo`) : non jouées ici, seulement testées par les bancs Vitest. La CI de la PR fera foi.
- `pnpm pre-pr`, build et bundle non lancés (aucun code du site touché).
