# Rapport LOGO-CADRE-45

- PR : #4301 (brouillon : la règle générale des routines interdit de la passer « prête » ; à faire par Will)
- Tête poussée : 15badf96c40684cd10e6bdb96533499d3447a745 (branche fix/logo-photo-cadre-4-5)

## Fichiers touchés

- src/components/equipe/fiche-v4-ajouts-css.ts (cadre du haut de fiche : 4/5, image ancrée en bas) ; test de fidélité mis à jour
- src/lib/equipe/photo-adresse.ts (`logoPourLargeur` : 256 jamais avec logo)
- src/app/equipe/photo/[fichier]/route.ts (256 : l'adresse `l2` redirige en 301 vers l'adresse sans logo)
- src/lib/equipe/chemins-publics.ts (purge au retrait : l'ancienne adresse l2-256 reste incluse)
- tests : cadre-photo-logo-entier.spec.ts (nouveau), photo-adresse, photo-depuis-membre, route.test

## Choix pour les vignettes 256

Le logo y était incrusté en bas à droite d'un carré affiché à 28, 64 et 200 px, ou recadré en cercle/arche : coupé ou illisible. Elles sont désormais servies SANS logo. Les variantes 1024 et 640 (sitemap, JSON-LD, OG) gardent le logo. Les cartes du hub /fr/equipe utilisaient déjà la vignette carrée ; les cartes à arche 4/5 (hub, villes, types) sont déjà au rapport 4/5.

## Résultats réels

- vitest : src/lib/equipe, src/app/equipe, src/components/equipe/**tests**, src/app/sitemaps, tests/unit/seo, tests/unit/ci, a11y/structure-document, rate-limit, limites-connexion-admin, delai-interne : tout vert (dernier passage ciblé src/app/equipe + src/lib/equipe : 97 fichiers, 1279 tests verts).
- tsc, Prettier, ESLint : sans erreur.
- Garde retirée une fois (cadre remis à 9/10 + ancrage en haut) : le nouveau test rougit ; remise en place.
- Playwright / mesure à 1440 et 390 px : NON JOUÉ ; remplacé par un test sur les styles.
- Specs e2e concernées : equipe-publication, equipe-hubs-type (elles ne gèrent que les noms de fichiers) ; non jouées.
