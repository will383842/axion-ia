À CORRIGER

Relecture de `origin/ci/sentry-cle-existante` (comparée à `origin/main`) : sécurité et exactitude.

## Défauts

1. **Essai rouge, oublié dans la PR** : `tests/unit/ci/pose-des-cles-stricte.spec.ts:141-142`. Son analyseur
   découpe la valeur `env` sur le premier point (`v.split(".")`). Avec `secrets.SENTRY_READ_TOKEN || secrets.SENTRY_AUTH_TOKEN`,
   il cherche le secret « `SENTRY_READ_TOKEN || secrets` » et rejoue donc le script avec une valeur vide. 3 essais
   échouent (voir plus bas), et Gate A sera rouge. Corriger : apprendre le `||` à l'analyseur (premier secret non vide),
   puis ajouter un cas « seul `SENTRY_AUTH_TOKEN` posé : la valeur va sur le site et sur le worker ».
2. **Contredit un choix écrit** : `src/server/seo-pilotage/ci-releve/lecture.ts:12` dit « sans repli sur le jeton de build »,
   et `src/server/seo-pilotage/ci-releve/__tests__/lecture.spec.ts:310-313` vérifie qu'avec seulement `SENTRY_AUTH_TOKEN`, le relevé
   rend « indisponible ». Avec ce changement, le jeton de build est posé dans Coolify **sous le nom** `SENTRY_READ_TOKEN`.
   Ce garde-fou est donc contourné sans bruit, et l'essai reste vert parce qu'il ne voit pas Coolify. Il faut trancher
   (décision de Will) et mettre le commentaire à jour, ou garder la règle et retirer le repli.
3. **Moindre privilège, documents contredits** : `.env.production.example:98` (« build-time sourcemap upload, pas runtime »)
   et `docs/ops/runbook-monitoring.md:30` (« build-only »). Le jeton d'envoi des cartes de source se retrouverait dans
   l'environnement d'exécution de deux conteneurs. P-obs-5 (`tests/unit/ci/dockerfile-jeton-sentry-en-secret.spec.ts:1-3`)
   le tient pourtant à l'écart de l'image. Ce jeton peut aussi avoir des droits d'écriture (versions, cartes de source).
   Ou, à l'inverse, ne pas pouvoir lire les erreurs : la console dirait alors « accès refusé » au lieu de « non branché ».
4. Remarque : `.github/workflows/coolify-poser-variable.yml:325-326` dit toujours « secret GitHub portant le MÊME nom »,
   sans l'exception. Elle n'est écrite qu'à la l. 123 et dans R37.

## Points vérifiés sans défaut

- Journal : aucune valeur n'est imprimée (« Valeur trouvée … (rien n'est affiché) »). GitHub masque les deux secrets cités.
- Valeur vide : si les deux secrets manquent, l'expression rend `""`, et l'écriture est refusée (« vide ou absent »).
  Côté site, l. 348-351 ; côté worker, l. 543. Aucune valeur vide n'est posée.
- Portée : le repli ne figure que dans les étapes « Poser la variable » (l. 307) et « Poser sur le worker » (l. 477).
  Il est absent de l'étape « Contrôler le secret », qui n'a pas accès à Coolify, et d'aucun autre workflow, hormis
  `sentry-query.yml`, déjà en place.
- Consommateurs : seulement des `GET` (`alerts/page.tsx:139-146`, `sentry.ts:79`, `lecture.ts:344-345`), tous côté
  serveur (composant serveur, pas de `"use client"`, modules `src/server`). Le jeton ne sert que dans l'en-tête
  `Authorization`. Les erreurs rendues sont des codes HTTP ou des motifs fixes. Le jeton n'atteint pas le navigateur.

## Essais (branche relue, extraite par `git archive` : `.github/` est en lecture seule dans le bac à sable)

`pnpm vitest run` sur les 4 fichiers demandés : **Test Files 1 failed | 3 passed (4) ; Tests 3 failed | 623 passed (626)**.
Échecs, tous dans `pose-des-cles-stricte.spec.ts` (défaut 1) : « « OUI » écrit, aux bons endroits seulement » ;
« 🔴 le journal est le même quelle que soit la valeur, pour toutes les clés » ;
« 🔴 SENTRY_READ_TOKEN : créée sur le worker si elle y manque, mise à jour sinon ».
Témoin : le même fichier sur `origin/main` donne 94/94. `pnpm-lock.yaml` est identique entre les deux branches.
