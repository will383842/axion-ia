# Images — lot 4 : cartes service, offre et événement

Brouillon à ouvrir en **brouillon** (voir AGENTS.md, discipline de PR).

## Ce que fait cette PR

- **Module d'images (lot 0)** repris de `origin/feat/images-systeme-lot0-v2` (`src/lib/images`) : cette PR en dépend, elle doit passer après lui ou l'embarquer.
- **Service** : fond orange (mandarine) ou safran (`ton`).
- **Offre** : panneau pêche, soleil, objet encre incliné (`objet`) et cachet safran (`cachet`, ex. « Guide PDF »). Un cachet « Gratuit » seul est refusé par le schéma.
- **Événement** : touche safran ; `mois` devient facultatif (le Tour n'a pas de mois). L'alt n'emploie plus le mot « Événement » (le Tour est décrit comme une offre).
- **Catalogue `src/lib/images/cartes.ts`** : six cartes à contenu fixe, sans donnée personnelle (même carte pour tous les collaborateurs) : `guide-ia`, `diagnostic-ia`, `tour-france-ia`, `audit-ia`, `formations-ia`, `implementation-ia`. Servies par **`/api/og/images/<slug>`** (runtime nodejs, 404 si slug inconnu, pas de signature : le contenu n'est pas dans l'URL). Helpers `partageCarte`, `altCarte`, `imageObjectCarte`.
- **Pages branchées** : `/guide-ia`, `/appel`, `/tour-france-ia`, `/audit`, `/formations`, `/implementation` (ogImage, dimensions 1200×675, alt de la carte ; `ImageObject` dans le JSON-LD du guide et du Tour).
- **Anciens visuels retirés des usages** : plus aucune citation de `public/og/pages/*` ; le jpg du Tour (`opengraph-image/twitter-image` + `.alt.txt`) est déplacé par `git mv` vers `private/ancien-partage-tour/` (la convention de fichier de Next l'aurait sinon servi). Les PNG de `public/og/pages/` restent en place.
- Tests : `cartes-lot4.spec.ts` (règles, alt, ImageObject, PNG 1200×675 < 300 Ko, 404) ; tests existants du Tour, de la Sélection LinkedIn et `meta-v8-alt-images` mis à jour.

## À savoir

- `CHEMIN_IMAGES` (`/api/images`, URL signées du lot 0) est **inchangé** : les cartes de ce lot sont sous `/api/og/images/`. Le lot qui branchera les URL signées devra les mettre aussi sous `/api/og/`.
- Pas de `package.json`, `scripts/` ni `.github` touchés. `scripts/generer-image-partage-tour.mjs` écrit encore l'ancien jpg (non modifié, consigne).
- `pnpm-lock.yaml` : aucun changement de branche, rien à signaler.
- `pnpm typecheck` complet : mémoire insuffisante sur ce bac à sable (OOM, même à 8 Go) ; ESLint et Prettier passent sur les fichiers touchés. La CI fait foi.
