# Images lot 1a : carte par défaut signée, par rôle et par chemin

## Ce que fait la PR

- Embarque le module `src/lib/images` du lot 0 (`origin/feat/images-systeme-lot0-v2`), sans le modifier hormis le chemin de route : `CHEMIN_IMAGES` passe de `/api/images` à `/api/og/carte` (toute route d'image vit sous `/api/og/`) et le test d'URL suit.
- Route `src/app/api/og/carte/[role]/route.tsx` (runtime `nodejs`, aucun import de `@/env` ni `@/lib/brand`) : relit l'URL signée, rend le gabarit du rôle. Signature absente ou fausse, rôle inconnu, données refusées : carte « marque » neutre, jamais d'erreur.
- `src/app/opengraph-image.tsx` : carte « marque » du système d'images (nodejs, polices par `readFile`), 1200x675, alt neutre. L'ancien rendu edge est remplacé.
- `seo.ts` : `ROLE_PAR_CHEMIN` (préfixe de chemin → rôle + rubrique), `urlCarteParDefaut()`, et `urlOgParDefaut({ path })`. `buildProductMetadata` passe son `path` : ~1 500 pages prennent la carte de leur rôle. Titre nettoyé du suffixe de marque, coupé à 8 mots ; données refusées par les règles (mot interdit, prix…) : carte neutre.
- Les deux `jsonld.ts` (accueil, journée IA) passent aussi `path`, pour que `primaryImageOfPage` pointe la même image que l'aperçu.
- Tests : `src/lib/__tests__/seo-carte-par-defaut.spec.ts` ; instantanés `seo-profile` mis à jour (URL d'image).

## À savoir avant de fusionner

- ⚠️ **Variable d'environnement `IMAGES_SIGNATURE_CLE`** (≥ 16 caractères) à poser dans Coolify (RUN **et** build GH Actions, sinon les pages SSG sont rendues avec la carte neutre jusqu'à l'ISR). Sans clé : toutes les cartes sont la carte neutre « marque » (repli voulu, pas une erreur).
- Touches : la charte n'a **ni vert ni pêche** comme touche. Accueil = mandarine (orange), services = safran, villes = brique, hub/rejoindre = framboise (prune), articles = mandarine « ressources », offres = brique. Un vert d'article et un pêche d'offre demandent une décision de Will (charte § 17).
- Rôles `citation` et `evenement` : non servis par défaut (ils exigent auteur, lieu et mois qu'un titre de page ne porte pas) ; disponibles via `urlImage()` pour un appelant qui a ces données.
- `/api/og` (edge, ancienne carte) reste en place pour les URL déjà émises ; `IMAGES_VERSION` inchangé.
- Pas de rendu réel de la route vérifié dans un navigateur ; la limite 300 Ko / PNG est couverte par les tests du lot 0 (`rendu.spec.ts`).
- Sandbox : `pnpm install` non relancé ; `pnpm-lock.yaml` non touché.

## Vérifié

`pnpm typecheck` ✔ · ESLint + Prettier sur les fichiers touchés ✔ · Vitest `src/lib/__tests__`, `src/lib/images`, journée-ia, accueil, `api/og` ✔.
