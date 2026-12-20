# Rapport FIX-4247-C

Tête poussée de la branche de la PR 4247 : `d4206b9a5abcecb4dfe47e7cb4df7e7674c5ca8f` (une seule poussée, `origin/main` fusionné avant, sans conflit).

## Ce qui a changé, point par point

1. **Tests de `photo-variantes.spec.ts`.**
   - La zone contrôlée vient maintenant de la vraie pose : `photo-variantes.ts` exporte `PART_LARGEUR_LOGO`, `PART_MARGE_LOGO`, `PART_CADRE_LOGO` et `poseCartouche()`. `composerLogo` s'en sert aussi. Le test prend la hauteur réelle du logo redimensionné et vérifie que rien ne bouge hors du cartouche.
   - Un dépôt écrit bien 14 fichiers (remis à 14). Les 20 noms restent pour `tousLesNomsDisque`.
2. **Interrupteur `equipe.logo_photo` éteint = comportement d'avant.**
   - `adressePhoto(e, largeur, format, avecLogo = false)` : `l2` seulement si `avecLogo`. L'état est lu une fois côté serveur.
   - Appelants : `ficheDepuisMembre` (option `logoPhoto`, qui alimente le héros et le JSON-LD) ; la page `[slug]` et le sitemap des images lisent l'état une fois et le passent ; les purges (`chemins-publics`, `anciennesAdresses`) listent les deux formes ; la route lit l'état une fois par requête. Les aperçus remplacent déjà l'adresse par celle de l'espace.
   - Route : allumé = l'ancienne adresse renvoie en 301 vers `-l2` ; éteint = l'ancienne adresse est servie (200), une adresse `-l2` renvoie en 302 vers l'ancienne. Le changement de ville suit l'état. Tests de route pour les deux états : 200, 301/302, cible servie sans nouvelle redirection (pas de boucle), 404 si la fiche n'est pas publiée, réglages en panne = éteint.
3. **Purge concurrente** (`photo-logo.ts`) : après l'écriture du `-l2`, on vérifie que la variante source existe encore. Sinon le `-l2` est retiré et la réponse est un 404. Nouveau test `photo-logo-concurrence.spec.ts` (la source disparaît pendant la composition).
4. **Libellé** : « logo Axion-IA.com dans un cartouche blanc, en bas à droite de la photo du haut de la page d'un collaborateur ».
5. Tests de l'adresse, de `ficheDepuisMembre` et du JSON-LD de l'image mis à jour pour les deux états.

## Résultats réels

- `pnpm vitest run src/server/equipe src/lib/equipe src/app/equipe tests/unit/ci tests/unit/seo src/lib/seo` : 593 fichiers passés, 1 rouge (`collaborateur-jsonld-image-v2.spec.ts`, qui attendait `l2` par défaut). Corrigé, relancé seul : 6 tests verts. Les 7005 autres tests passent.
- `tsc --noEmit` : propre, avant le dernier correctif de test (les hooks de commit refont tsc, Prettier et ESLint : verts). ESLint et Prettier : propres sur tous les fichiers touchés.
- Gardes retirées une fois pour voir le test rougir, puis remises : vérification de la source après écriture (le test de concurrence rougit) ; 301/302 selon l'état (les tests de route rougissent).
- Non lancés : le reste de `tests/unit` hors ceux listés dans les consignes (`a11y`, `rate-limit`, `limites-connexion-admin`, `delai-interne`), et `tests/unit/ci` n'a été joué qu'avec l'ensemble ci-dessus.

## Specs e2e concernées

`tests/e2e/equipe-publication.spec.ts` et `equipe-hubs-type.spec.ts` écrivent toutes les variantes sur disque (avec et sans `-l2`) et ne visent aucune adresse de photo précise : leurs attentes tiennent dans les deux états. Elles n'ont PAS été jouées (pas de base ni de navigateur ici).

## Réserve

`src/server/content-gen/pages-collaborateurs/liste-studio.ts` appelle `adressePhoto` sans le nouveau paramètre : il garde l'adresse d'avant (sans `l2`). Ce dossier est interdit à cette routine ; si l'interrupteur est allumé, cette adresse redirige en 301 vers `-l2`, donc rien ne casse. À aligner dans un lot qui peut toucher ce dossier.
