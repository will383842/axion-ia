# feat(images): système d'images publiques, une seule branche (lots 0, 1a, 2, 3, 4, 5, 8 + redirections)

Remplace les PR 3731, 3738, 3739, 3740, 3741, 3745, 3746 (qui se bloquaient deux à deux sur `logo.ts` et
`photos.ts`) par UNE branche issue de `origin/main`. Lot 7 (galerie) : **abandonné**, non repris.
Verdict de revue : `origin/verdict/revue-groupee-6:.pr/revue-groupee-6.md`.

## Bloquants du lot 0, tous corrigés

1. **Poids** : `rendreImage` borne chaque image à 300 Ko (`src/lib/images/borne.ts`, `borner()` du lot 8 : palette
   puis JPEG). Test de poids par fixture et par format (`rendu.spec.ts`). Mesuré avant : 752 Ko, 997 Ko, 553 Ko.
2. **Repli jamais en cache immuable** : `versionnee && !repli`, y compris quand le schéma refuse les données.
   Les routes passent `repli` (signée, kit, chemin).
3. **Durées supprimées** : plus aucune assertion de temps dans `rendu.spec.ts`.
4. **Chemin `/api/og/carte`** + **HMAC sans `node:crypto`** (`hmac.ts`, repris du lot 1a) : `seo.ts` est importé
   par des routes edge.
5. **Champ `photo` retiré** du schéma `collaborateur` (silhouette seule, dépôt public) ; test dédié.

## Écarts à la plaquette, corrigés

Pastille sous le titre, inclinée (−2,5°), 27 px · panneau droit à x = 690 · citation en Manrope 800 avec mot
souligné (jusqu'à 18 mots : l'ancien découpage coupait à 8) · ville : France ivoire sur dégradé brique avec cachet
au nom de la ville · prénom du collaborateur en couleur et souligné · plus d'espace après l'apostrophe (« L'équipe »).

## Delta de chaque lot

- **1a** : la carte par défaut d'une page n'est **plus signée** : `/api/og/carte/page/<chemin>?v=1`, rôle et titre
  résolus côté serveur (`src/lib/seo/carte-par-chemin.ts`). **Aucune clé secrète au build** (les pages pré-rendues
  portent l'URL telle quelle) : `IMAGES_SIGNATURE_CLE` ne sert plus qu'aux appelants signés (kit). Noms de ville :
  `getVilleCore(slug).nameFr`, jamais fabriqués depuis le slug. Chemin inconnu : carte neutre, sans cache immuable.
- **2** : `/api/og/ville/[slug]` (404 si inconnu), noms très longs coupés après les tirets, `generateMetadata` de la
  page ville, ancien `opengraph-image.tsx` edge du segment remplacé.
- **3** : illustrations de rubrique des articles (route statique `/api/og/article/<rubrique>`), cartes du blog et
  image de partage par défaut ; touche verte.
- **4** : `/api/og/images/<slug>` (guide, diagnostic, Tour, audit, formations, implémentation). Mot « Diagnostic »
  qui débordait de l'objet incliné : taille adaptée au mot le plus long (`tailleObjet`, testée). Les anciennes
  images du Tour sont déplacées dans `private/` (pas supprimées).
- **5** : carte fondateur sur la **banque existante** (`src/lib/equipe/photo-fondateur-banque.ts`, extraite sans
  import de `photo-fondateur.ts`, qui la réexporte : une seule source), alt tiré de la même entrée, portraits
  WebP/AVIF légers (plus le JPEG de 459 Ko).
- **8** : kit réseaux sociaux `/api/og/kit/<format>`, `urlKit()` **testée contre la route**, repli sans cache immuable.
- **Redirections** : anciens visuels en 301 vers les cartes du système (blog → illustration de rubrique, pages
  d'offre → cartes fixes), aucun fichier supprimé.

## Règles tenues

Dépôt public (aucune photo de collaborateur, aucun client, prix, clé, chemin personnel) · aucun prix ni mot réseau
dans une image · flex seulement · runtime `nodejs` · aucun import de `@/env` ni `@/lib/brand` dans le module ·
aucune modification de `.github` ni de `legal.ts` · « Axion-IA.com » en entier.

## À savoir

- `IMAGES_VERSION` = `1` : le changer invalide tous les caches d'image (et la valeur recopiée dans
  `src/lib/redirections/anciens-visuels.ts`, gardée par test).
- Le blog affiche désormais l'illustration verte de rubrique à la place des photos (lot 3) : à valider visuellement.
- Formats verticaux du kit (story, épingle) : le texte garde l'échelle de la largeur, à valider par Will.
- Rendus regardés à l'œil : citation, ville (Lyon, Saint-Étienne, nom le plus long), collaborateur, hub équipe,
  service, offre « Diagnostic », événement, fondateur.

## Vérifié

Vitest : `src/lib/images`, `src/app/api/og`, `src/lib/seo`, `src/lib/equipe`, `tests/unit/ci`, redirections, blog,
tour-france-ia · Prettier et ESLint sur les fichiers touchés.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_011KcQpKuHYsa8KR9rPVW3EH
