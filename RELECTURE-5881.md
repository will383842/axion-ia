# Relecture de `seo/search-console-lot-31-12`

**Verdict : BONNE.** Aucun défaut réel trouvé (aucune régression, page cassée, mauvaise adresse ni donnée fausse).
Tête relue : `622d9dc2580a1d49c04a50397e3ed907a2cc1f0f`, comparée à `origin/main` `a6aa12cdb`.

## Défauts

Aucun.

## Points vérifiés

- **Liens par ville** (`maillage/villes-par-ville.ts:35`) : 39 villes ; hubs : 39 liens (audit), 38 (les quatre autres), sans doublon.
  Pages ville contrôlées : 9 liens (4 autres offres, 5 voisines), aucun vers soi. `<details>/<summary>` natifs, liens dans le HTML.
  Une seule feuille `maillage.css`. Poids ajouté par hub : environ 3,5 à 4,7 Ko de HTML brut.
- **Redirections** (`en-to-fr-redirect.ts:139-146,209`) : les six accueils répondent 301 vers la page annoncée ; sous-chemins inchangés.
- **Photos** (`seo.ts:2659-2694`, `image-json-ld.ts:53-58`, `seo-content-gen-factories.ts:179-196`) : droits au seul photographe,
  rien si nom inconnu ou image non Unsplash ; `author`/`creator` des articles inchangés. Le nom « X » (`catalog-v2-photos.ts:27`)
  est celui inscrit au catalogue pour `@disruptxn`.
- **Contact d'un membre** (`image-partage.ts:38`, `equipe/[slug]/contact/page.tsx:165`) : membre publié = image dédiée comme avant ;
  page provisoire = images déjà produites, plus d'adresse `/api/og/equipe/` en 404.
- **Essais modifiés** : aucun affaibli de façon notable. `images-licence-unsplash.spec.ts` tolère des champs photographe absents sur
  le manifeste, mais un essai dédié les exige quand le nom est connu.

## Remarques (non bloquantes, aucune correction demandée)

- `villes-par-ville.ts:35` ne lit pas `VILLES_PORTE_QUALITE_ACTIVE`, alors que les robots le lisent
  (`VilleServicePageTemplate.tsx`, `villeIndexableParPorte`). Drapeau éteint, les blocs lieraient des pages en 200 `noindex, follow`.
  Choix écrit en tête du fichier ; rien de cassé.
- Grenoble : volontairement absente de quatre hubs (`VillesOffre2027.tsx:11`) et de toutes les listes de voisines
  (`villes-par-ville.ts:363`). Ses pages formation, implémentation, un-à-un et sites restent liées depuis les pages des autres
  offres à Grenoble, elle-même listée par le hub audit.
- `/en/audit/by-city/` (avec barre finale) fait deux sauts : 308 de Next qui retire la barre, puis 301.

## Réellement lancé

- `pnpm install --frozen-lockfile`, `prisma generate`.
- Vitest, 70 fichiers liés (`timeout -k 10 500`) : 995 réussis, 1 ignoré, 3 échecs, tous dans
  `tests/unit/refonte/cas-usage-sitemap-plan.spec.ts` (dépassement de 5 s). Même échec sur `origin/main` ;
  sur la branche avec `--testTimeout=60000` : 4/4 réussis. Lenteur de la machine, pas la branche.
- `NODE_OPTIONS=--max-old-space-size=13312 pnpm exec tsc --noEmit` : code 0.
- `next dev` avec base et Redis factices, `VILLES_PORTE_QUALITE_ACTIVE=true` : redirections ; 200 et `index, follow` sur les hubs
  formations, audit, implémentation, un-à-un, sites, centre d'aide, sur `diagnostic`, `prix-audit-ia`, `tarifs`,
  et sur `audit/par-ville/lyon`, `audit/par-ville/grenoble`, `formations/par-ville/paris` ; comptage des liens dans ces HTML.

## Non vérifié

- La production (réponses, valeur réelle du drapeau) : non interrogée.
- Toutes les pages ville une à une : seules trois ont été servies ; l'essai `villes-par-ville.spec.tsx` vérifie que chaque ville liée a son contenu.
- `next build`, `bundle:check`, E2E, rendu visuel et navigation au clavier dans un navigateur.
- Validation du JSON-LD par un validateur externe (structure relue et essais seulement).
