# Conflit de fond : PR 3932 (seo/o1-r) contre main

Merge annulé, rien poussé sur la branche. Zone : workflow CI (règle du lot : pas de résolution automatique).

## Fichiers en conflit (3)
- .github/workflows/coolify-drapeau.yml : la regex de la liste des clés « worker seulement ».
- src/server/seo-pilotage/alertes/tache.ts : `collecterAlertes`.
- docs/runbooks/R37-pilotage-seo-interrupteurs.md : tableau des interrupteurs.

## Les deux versions
- Branche : ajoute `SEO_ROBOTS_DIFF_ENABLED` (détecteur robots.txt O1-r), l'étape `etapeRobotsDiff` et `...robotsDiff` dans la liste retournée.
- main : ajoute `SEO_ALERTES_VALEUR_ENABLED` (alertes de valeur), `collecterAlertesValeur` / `enregistrerAlertesValeur` et `...valeurs`.

## Recommandation
Les deux ajouts sont indépendants : garder les deux. Regex du workflow : insérer `SEO_ALERTES_VALEUR_ENABLED` après `SEO_ALERTES_TELEGRAM_ENABLED` et `SEO_ROBOTS_DIFF_ENABLED` après `SEO_INVENTAIRE_ENABLED` (ordre alphabétique) ; tache.ts : les deux blocs, puis `...robotsDiff` et `...valeurs` dans le retour ; runbook : les deux lignes. Le fichier de test `pilotage-seo-drapeaux-et-variables-posables.spec.ts` fusionne seul mais doit être relancé après.
