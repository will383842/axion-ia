# Logo 4247 (suite B) : adresse neuve de la photo

Tête de la PR : `fa6535a462f5ba36b54d74773c77c852f90d6884` (branche `claude/page-apporteur-claire`, remise à niveau sur main avant).

## Fait
- `adressePhoto` produit `<slug>-<collaboratrice|collaborateur>-axion-ia-<version>-l2-<largeur>.<format>` ; `analyserNomPhoto` lit le marqueur (champ `logo`). Tout ce qui cite la photo passe par cette fonction : `<img>` du héros, ImageObject du JSON-LD, `<image:loc>` du sitemap des images, aperçus de « Ma page ».
- Ancienne adresse (sans `l2`) : 301 vers la nouvelle (mêmes largeur et format) si la fiche est publiée, sinon 404 comme avant. La cible porte `l2` : aucune boucle.
- Purge des caches au retrait et au remplacement : les six adresses actuelles puis les six anciennes.
- Nom de fichier et alt : prénom, métier, ville et Axion-IA.com déjà présents ; gardés par deux tests (nom produit, alt du héros).

## Tests (résultats réels)
- Neufs/adaptés : route (200 nouvelle adresse, 301 ancienne, pas de boucle, 404 fiche non publiée/version fausse), JSON-LD, sitemap, retrait, purge, proxy.
- tsc propre ; prettier propre ; eslint : 0 erreur.
- Vitest sur les dossiers équipe/apporteur/seo/contenu : 1101 fichiers verts, 1 rouge (`photo-variantes.spec.ts`, 2 tests de pixels et de purge). Ces 2 tests rougissent AUSSI sans mes changements (vérifié avec stash) : problème d'environnement, non causé par cette PR.
- `tests/unit/ci` en entier + structure-document + rate-limit + limites-connexion-admin + delai-interne + `tests/unit/seo` : 342 fichiers verts, 1 sauté.

## E2E
Aucune spec e2e ne cite la forme de l'adresse ; `equipe-publication.spec.ts` sème des fichiers disque (déjà avec `-l2`), non concerné. Non jouées (pas de base ni Playwright dans cette routine).
