# LOCAL-8 — correctif PR #4405

FAIT. Commit cc4165ce19 sur claude/local-google, poussé une fois.
Choix : l'interrupteur devient un coupe-circuit « equipe.pages_generiques_retirees » (éteint par défaut).
Éteint, absent ou lecture en échec : pages génériques indexées, dans le plan du site et dans les ItemList, comme sur main.
Allumé : noindex, hors plan du site, hors ItemList. Plus aucune dépendance à l'affichage des fiches locales.
Garde des profils non publics (SIREN, contrat) inchangé ; test ajouté qui le prouve.
Tests ajoutés ou réécrits : défaut/panne = indexé, coupe-circuit = retiré, garde SIREN/contrat, coupe-circuit sans prérequis.
Tests ciblés : 1684 + 601 verts (equipe lib/app/console/server) ; src/server/equipe complet non terminé en une passe, aucun échec vu.
Typecheck : vert (13 Go de mémoire) ; hooks de commit passés.
