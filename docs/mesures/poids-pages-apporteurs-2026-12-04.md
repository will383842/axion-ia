# Poids JavaScript réellement servi, pages apporteur et pages publiques (2026-12-04)

Date : 2026-12-04 · prod mesurée : https://axion-ia.com (commit servi à l'heure de la mesure, avant les PR de la série « perf/alleger-layout-public »).

## Méthode

Script : `docs/mesures/mesure-first-load-par-route.mjs`, mode `--html` : on récupère le HTML, on relève chaque `<script src=".../_next/static/chunks/...">`, on télécharge le fichier et on additionne la taille gzip (niveau 9, recompressée localement, donc proche mais pas identique à Brotli/gzip du serveur). Cela mesure le JS réellement référencé par la page, sans exécuter le navigateur : il peut inclure des scripts `async` non bloquants ou des polyfills `nomodule`, d'où un léger surcomptage possible.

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

Budget de référence : 75 Ko gz First Load par route (AGENTS.md). Toutes ces pages le dépassent largement avec cette définition (tous scripts référencés) ; la colonne « après » sera ajoutée une fois les changements en ligne.

## Mode manifeste, avant/après (build local)

Voir la PR B (section ajoutée dans ce fichier).
