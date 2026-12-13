# Poids JavaScript réellement servi, pages apporteur et pages publiques (2026-12-04)

Date : 2026-12-04 · prod mesurée : https://axion-ia.com (commit servi à l'heure de la mesure, avant les PR de la série « perf/alleger-layout-public »).

## Méthode

Script : `docs/mesures/mesure-first-load-par-route.mjs`, mode `--html` : on récupère le HTML, on relève chaque `<script src=".../_next/static/chunks/...">`, on télécharge le fichier et on additionne la taille gzip (niveau 9, recompressée localement, donc proche mais pas identique à Brotli/gzip du serveur). Cela mesure le JS référencé par la page, sans exécuter le navigateur. Les `<script nomodule>` sont exclus du total ; les scripts `async`/`defer` restent comptés mais sont affichés à part (ils ne bloquent pas le rendu). Toute réponse HTTP non 2xx (page ou chunk) interrompt la mesure avec une erreur explicite, et le statut HTTP de la page est affiché.

Correction du mode manifeste (`propres()`) : pour les dossiers parents, seuls `layout|template|error|loading` sont comptés ; `page` seulement au dernier niveau (avant : le `page-*` de chaque niveau était compté).

Commande : `node docs/mesures/mesure-first-load-par-route.mjs --html <url>...`

## Colonne « avant » (prod actuelle)

| URL                                                        | Ko gz (avant) | scripts | HTTP |
| ---------------------------------------------------------- | ------------- | ------- | ---- |
| /fr/apporteur-affaires                                     | 286.7         | 26      | 200  |
| /fr/apporteur-affaires/commissions                         | 289.0         | 27      | 200  |
| /fr/apporteur-affaires/video                               | 291.4         | 26      | 200  |
| /fr/apporteur-affaires-independant-formation-ia-entreprise | 288.8         | 26      | 200  |
| /fr                                                        | 284.5         | 25      | 200  |
| /fr/contact                                                | 323.9         | 30      | 200  |

Budget de référence : 75 Ko gz First Load par route (AGENTS.md). Toutes ces pages le dépassent nettement avec cette définition (tous scripts référencés). Attention : la mesure HTML n'est pas strictement équivalente au First Load JS du manifeste (recompression locale gzip niveau 9, scripts async/defer inclus, chunks hors manifeste éventuels) : le dépassement est indicatif, pas une valeur directement comparable au budget de 75 Ko ; la colonne « après » sera ajoutée une fois les changements en ligne.

## Mode manifeste, avant/après (build local)

Voir la PR B (section ajoutée dans ce fichier).
