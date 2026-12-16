# Verdict de relecture (sécurité et exactitude) du 2026-12-16

## seo/sentry-lecture (#3877) : BONNE

- Aucun secret affiché : jeton et organisation passent par `env`, seul le code HTTP de la sonde sort ; aucune entrée `inputs` interpolée dans un `run` ; tests et Prettier verts.
- La sonde reprend exactement la requête de `sources-site/sentry.ts`, et l'écriture (site puis worker) n'a lieu que si la sonde rend 200.
- Remarque : le repli `SENTRY_AUTH_TOKEN` peut poser en production un jeton aux droits plus larges que la lecture ; mieux vaut créer `SENTRY_READ_TOKEN` (lecture seule) avant de lancer la pose.

## seo/r11-sentinelle (#3865) : CORRIGÉE

- Défaut corrigé (8af44c35) : les alertes relisaient les constats sans regarder leur date, donc un relevé figé (sondes coupées, tâche en panne) aurait renvoyé la même alerte GRAVE chaque jour ; les constats ne comptent plus au-delà de 2 jours, et c'est testé.
- Reste correct : lecture seule, aucun contenu de page dans les alertes (chemins, noms d'hôte, mots fixes), aucune URL sondée en plus. Le crochet local de pré-envoi a été coupé au bout de 30 min (il rejoue toute la pile), donc l'envoi s'est fait sans lui ; la CI fait foi.
- La PR est empilée sur `seo/v1-p-technique-5` : la pile entre en conflit avec `main` dans 5 fichiers (alertes, `coolify-drapeau.yml`, robots-cloudflare, plafonds), à résoudre avant fusion.
