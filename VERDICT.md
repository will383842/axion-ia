# Verdict de relecture (une passe)

## seo/h7b-allegement-2 — BONNE
Clones de la bande Réalisations : même srcset via `getImageProps`, alt vide sur le clone. Test (4), Prettier et ESLint verts.

## seo/h7b-allegement-2b — BONNE
Style des liens commune porté par le `<ul>` (variantes empilées valides en Tailwind v4). Test lié, Prettier et ESLint verts.

## seo/v0-drapeaux-lecture — CORRIGEE
Jeton de lecture Cloudflare dédié, sans repli sur le jeton de purge ; tests verts (165 + 369). Défaut corrigé : tableau R37 non conforme à Prettier (commit poussé).

## seo/v0-r1-espaces-prives — BONNE
Sonde des espaces privés : logique, cas limites (cache, 301 /en, console, API) et jeton factice corrects ; 42 tests verts. Le Prettier de docker-compose échoue déjà sur main (hors périmètre).

## seo/p-gsc-14 — CORRIGEE
Historique CrUX hebdomadaire. Défaut corrigé : une panne partielle effaçait les séries déjà relevées (elles sont désormais reprises du dernier bon relevé) ; test ajouté, suites ciblées vertes.
Non joué : le dossier `src/server/seo-pilotage` entier boucle dans cet environnement (un test non touché par la branche) ; les sous-dossiers concernés passent.
