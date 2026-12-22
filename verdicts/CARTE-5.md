# Verdict CARTE-5

## État : code NON poussé en entier (hook pre-push bloqué par l'environnement)

- Branche `claude/page-generique-gabarit` : sur le distant, seul le 1er commit (7b, `64fcd58d13`). Trois commits locaux n'ont pas pu partir (page générique, lieu sans numéro, tests, `docs/pr/CARTE-5.md`) ; dernier : `45b384c068`, dans le clone du runner seulement.
- Cause : le hook pre-push rejoue 1137 fichiers de test liés. 3 tests échouent, tous dans `src/features/apporteurs-reseau/supports/__tests__/affiche-journee-ia.spec.tsx` : « pdftotext (poppler-utils) absent ». Sans rapport avec ma branche. 14104 verts, 3 rouges, 38 ignorés. Je n'ai pas contourné le hook (`--no-verify` interdit).
- À faire : relancer le push depuis un environnement avec poppler-utils.

## Fait

- Page générique = gabarit membre v2 (`ficheDepuisProvisoire`, `FicheAvecPalette` + `ProfilCollaborateur`), prénom seul, avatar, rien d'inventé.
- 2b « depuis <mois année> » (héros + section d'arrivée), testé.
- SEO : `index, follow`, canonique propre, titre/description par prénom + département, JSON-LD, pas d'image de partage, plan `equipe.xml` (`listFichesProvisoires`).
- `ProfilProvisoire`, `BlocAxionProvisoire`, `provisoire-page.ts` retirés avec leur test.
- CARTE-4 : (a) libellés neutres, (b)(7c) `lieuDuDepartement` (chef-lieu + département), (c) liste « Les collaborateurs », (d) pastille = personnes placées, « lieux ».
- 7b : projection et silhouette partagent déjà le repère (test OK, 8 villes). Cause du décalage : CSS d'accueil qui plafonnait le `<svg>` à 400 px sous une couche de points en %. Corrigé dans `CarteFranceUnique` (même boîte, `aspect-ratio`) ; ce commit est poussé.

## Résultats réels

- `pnpm tsc --noEmit` OK ; ESLint/Prettier OK sur les fichiers touchés (2 avertissements de frontière lib→components dans des tests).
- Vitest ciblé (components/equipe, carte-france, lib/equipe, lib/seo, app equipe, sitemaps) : 222 fichiers, 2398 tests verts.
- Sections de la page générique : héros, mise-en-relation, en bref, services, parcours (arrivée), zone, avis, partout-en-france (réseau/carte), FAQ, appel, devenir-collaborateur, pied. Absentes (personnelles) : secteurs, terrain, pourquoi-axion.

## Incertain

- First Load JS non mesuré (pas de build). « Méthode » n'est pas une section distincte de la page membre.
- Isère : chef-lieu omis volontairement. Pas de point « ici » sur la carte de la page générique.
- `.git/config.lock` est un placeholder du sandbox : `git switch -c` échoue à écrire la config de suivi.
