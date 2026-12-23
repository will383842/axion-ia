# Routine 1 : lire l'état effectif, ouvrir, réconcilier (23/12/2026)

Aucune PR, aucune fusion. Aucune horloge : **rien ne s'ouvre encore tout seul**.

## Branches

- `claude/geo-ouverture-auto-1` (depuis `claude/geo-vague-2`, `fc165f4b`) : `b162b7e2` (module pur seul), `d4d7d469` (PR 1).
- `claude/geo-ouverture-auto-2` (depuis la première) : `f457fca6` (PR 2) + ce rapport.

## Fichiers

PR 1 : `src/lib/cas-concrets/{ouverture-etat,etat-effectif}.ts` (neufs), `situations-publication.ts`, `plan.ts`, `donnees.ts`,
les quatre pages de `cas-concrets`, `sitemap-cas-concrets.xml`, `sitemap-index.xml`, `_llms/situations.ts`,
`estCleProtegee` (préfixe `cas_concrets.`) et son message.

PR 2 : `src/server/cas-concrets/{ouverture,reconcilier-au-demarrage}.ts`,
`src/app/api/internal/cas-concrets/vagues/route.ts`, `src/instrumentation.ts`, `memoriser()` dans `etat-effectif.ts`.

## Résultats

- `tsc --noEmit` : code 0 après PR 1 et après PR 2 (il faut `--max-old-space-size=13000`). eslint : 0 erreur. prettier : conforme sur les fichiers touchés.
- Après PR 1 : `vitest run` sur `tests/unit/seo`, `tests/unit/ci`, cas concrets, `src/content`, réglages, avis, llms : 21 917 réussis, **1 échec**
  (`slug-history-couverture`, voir Écarts), corrigé puis rejoué : vert.
- Après PR 2 : `tests/unit/ci` + `tests/unit/seo` + `src/server/cas-concrets` : 355 fichiers, 4 067 réussis, 0 échec.
- `repetition-ouverture.mjs` (routine 3), sur une fusion LOCALE non poussée de `-2` et `-3` : **8 étapes sur 8 réussies**
  (404, ouverture, 200, construction neuve, base coupée sans 404, vague 4 en 404). La purge Cloudflare n'y est pas exercée.

## Écarts au plan et points à traiter par le pilote

1. **La vague 2 est passée sur `main` (#4603) et `main` a modifié `sitemap-cas-concrets.xml/route.ts` (#4599)** :
   un conflit à la fusion. À garder : la version de cette branche (`force-dynamic`, 503, `s-maxage=600`), en y
   remettant `reponseSitemapConditionnelle` (avec la requête, possible puisque la route n'est plus figée). Non fait.
2. Message de refus de l'éditeur de réglages : un message distinct pour `cas_concrets.*`, l'ancien gardé pour les
   autres clés (un test unitaire et un test E2E l'exigent mot pour mot).
3. Tests adaptés : `page-situation` (`dynamicParams` vaut `true`, les 404 restent prouvés), `situations-branchement`,
   `sitemap-index-cas-concrets`, `llms-coherent` (état effectif simulé), et `slug-history-couverture` : la page de cas
   sort de la liste « hors de portée » ; un test dit qu'une adresse hors catalogue reste en 404 sans lire l'historique.
4. `schemaControle` accepte `sha` et `derniereVague` à `null`, comme les rend le module de contrôle. La branche `-3`
   est partie de `b162b7e2` (sans ce changement) ; la fusion avec `-2` se fait sans conflit.
5. `GET` rend `prochaine = {nom, date, decision, siMarche}` (`siMarche` sert au message du mode essai).
6. `ouvrir` répond `{ouverte, reconciliation}` ou `{attendre}` ; `reconciliation: null` = vague écrite, à réconcilier.

## Non vérifié

- Suite de tests complète, couverture, Gate B (Playwright, poids du bundle : aucun composant client modifié).
- En production : passage du démarrage sur `127.0.0.1`, présence de `REVALIDATE_SECRET`, purge Cloudflare réelle.
- Le plan d'images ne liste aucune vague fermée : non contrôlé.

---

# Routine 3 : complément après la reprise du pilote (23/12/2026)

Ajouté sur `claude/geo-ouverture-auto-3`, au-dessus de `0dcdaecc` (avec `-2` fusionnée) :

- `src/server/cas-concrets/veilleur.ts` : le `Set.delete` comptait comme une suppression et rendait rouges 3 tests de
  `tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts`. **Le même défaut est sur
  `claude/geo-ouverture-auto` (PR 4614, `6dc57494`)** : à reporter là-bas.
- `src/server/cas-concrets/__tests__/horloge-route.spec.ts` : l'horloge contre la vraie route du site.
