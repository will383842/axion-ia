59a174815b3fd4fda55f0f429da2ff08f374e095 BON AVEC RÉSERVES
# relecture #4132, src/server/equipe/demandes/appel-gestes.ts (commit 59a174815b seul)

Lecture complète du fichier (712 lignes) et des titres des tests. Base : 34bcdaed (#4124 exclue). Rien exécuté (tests Postgres, pas de base ici).

## Conforme

- Verrou en première requête, SIREN relu sous verrou, `maintenant` relu à chaque relance, effets après la transaction.
- Heure limite exacte = `trop_tard` partout (prise l. 301 et 357, essai l. 431, contact l. 614) ; ligne `non_retenue` seule.
- Refus : la demande d'un autre apporteur ou absente donne le même `refus` (l. 280) ; l'occupant n'est jamais nommé (l. 346) ; les alertes ne portent que le nom d'erreur.

## Constats

1. Moyenne : appel-gestes.ts:445. Le 2e essai compare `faitAt` (arrondi à la minute par la saisie) à `gardeJusquAt` avec ses secondes : `faitAt <= gardeJusquAt`. Scénario : limite de départ 17:42:17, essai noté à 17:42:40 en tapant « 17:42 » → `faitAt` 17:42:00 → `essai_trop_tot`, alors que l'heure limite est passée. Correctif : comparer `minute(faitAt) <= minute(gardeJusquAt)` ou documenter que la limite est toujours pile à la minute. Aucun test ne couvre des secondes.
2. Moyenne : appel-gestes.ts:576 et 628. `suiteAt` est seulement borné par le bas (≥ `faitAt`). Pas de borne haute (année 3000 acceptée) et pas de lien avec la suite : `rien` ou `ne_plus_contacter` peuvent porter une date, `rdv`/`rappel`/`documentation` peuvent n'en avoir aucune. Correctif : refuser `suiteAt` avec `rien`/`ne_plus_contacter`, borner (ex. un an), décider si la date est obligatoire.
3. Faible : appel-gestes.ts:597. Un contact déjà noté rend « deja » pour toute autre clé d'envoi, même avec une saisie différente ; voulu, mais non testé (seul le rejeu de la même clé l'est, l. 524).
4. Faible : l. 415 et 598. Essai ou contact sur une demande en état `contact` ou hors option rend `refus` sans trace ; un essai après contact n'est pas testé.

## Tests manquants (tests/integration/apporteurs/appel-gestes-postgres.spec.ts)

- « Demande d'un autre apporteur » : uniquement la prise (l. 307). Rien pour `noterEssai` ni `noterContact` : le test « le refus ne nomme jamais un autre » devrait boucler sur les trois gestes.
- Heures avec secondes (constat 1), minute de la prise avec secondes côté contact, essai après contact, `suiteAt` hors bornes.
- Ces tests sont d'intégration (base requise) : à confirmer qu'ils tournent en CI.
