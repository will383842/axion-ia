# Rapport audit L11 équipe (routine 533)

- PR : n° 4308 (brouillon), `fix(equipe): audit SEO/GEO L11`
- Tête : `40c1e08d` (branche `fix/equipe-audit-seo-l11`)

## Les 11 points

1. Toutes tailles : fait. Le badge « TPE et PME » du fondateur vient de `williams-v10b.ts` (donnée), corrigé ; `FicheWilliams.tsx` non touché.
2. `/contact` : fait (canonical sur elle-même, og:url, og:image de la fiche).
3. Date du hub : fait (`date-maj-hub.ts`, repli fixe).
4. « Siège à Grenoble… » : fait, hub seulement.
5. aria-label accordé : fait (`libelleRoleAccorde`).
6. Alt partagé (`altPortrait`) : fait pour hub et sitemap d'images ; lastmod du fondateur ajouté. Accord neutre : « de l'équipe » (inchangé).
7. Villes sans doublon : fait. « Ans de métier » + domaine : NON fait, aucun domaine dans les données.
8. Méta : fait, 140 à 158 signes (158 = plafond de `buildProductMetadata`, au-delà le texte serait tronqué).
9. Formule du hub et speakable : fait (`["h1", ".speakable"]`).
10. Blocs d'offre : bloc Journée IA raccourci (≈ 74 mots), lien déjà présent, aucune offre retirée.
11. `l2-256` : 301 durable dans la route d'images (même interrupteur éteint), `proxy.ts` non touché.

## Fichiers

- `src/app/[locale]/equipe/[slug]/__tests__/metadata-v2.spec.ts`
- `src/app/[locale]/equipe/[slug]/contact/page.tsx`
- `src/app/[locale]/equipe/[slug]/page.tsx`
- `src/app/[locale]/equipe/_v2027/Corps.tsx`
- `src/app/[locale]/equipe/page.tsx`
- `src/app/equipe/photo/[fichier]/route.test.ts`
- `src/app/equipe/photo/[fichier]/route.ts`
- `src/app/sitemaps/images-equipe.xml/__tests__/route.test.ts`
- `src/app/sitemaps/images-equipe.xml/route.ts`
- `src/components/equipe/ServicesEtDirection.tsx`
- `src/components/equipe/ZoneCollaborateur.tsx`
- `src/components/equipe/hub-maquette/CarteHub.tsx`
- `src/components/equipe/hub-maquette/SectionsHub.tsx`
- `src/components/equipe/hub-maquette/hub-maquette-css.ts`
- `src/components/equipe/libelle-role.ts`
- `src/content/equipe/hub.ts`
- `src/content/equipe/williams-v10b.ts`
- `src/lib/equipe/__tests__/apporteur-vocabulaire-depuis.spec.ts`
- `src/lib/equipe/__tests__/audit-l11-equipe.spec.ts`
- `src/lib/equipe/__tests__/seo-besoin-ville.spec.ts`
- `src/lib/equipe/__tests__/titre-meta-v3.spec.ts`
- `src/lib/equipe/date-maj-hub.ts`
- `src/lib/equipe/image-partage.ts`
- `src/lib/equipe/libelle-role.ts`
- `src/lib/equipe/titre-meta-v3.ts`
- `src/lib/equipe/villes-uniques.ts`
- `src/lib/seo/__tests__/equipe-hub.spec.ts`
- `src/lib/seo/collaborateur-jsonld.ts`
- `src/lib/seo/equipe-hub-jsonld.ts`

## Tests lancés

- `tsc --noEmit` : OK (avec 11 Go de mémoire).
- Vitest sur `src/lib/equipe`, `src/lib/seo`, `src/components/equipe`, pages équipe, sitemaps, route photo : OK, sauf `logo-photo.spec.tsx` (« allumé… l2 »), déjà rouge sur `main` avant ce lot.
- `vitest run tests/unit/ci` : 2306 OK.
- Prettier et ESLint sur les fichiers touchés : OK (1 avertissement ancien).
- Non joués : `pnpm pre-pr`, build du site.
