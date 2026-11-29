VERDICT OK sha=1a31d337 (R1) — 5 fichiers (+872, tous neufs sous src/briques/rythme-video et tests/rythme-video), vitest 61/61 verts, tsc sans erreur sur ces fichiers, fuzz indépendant (durées 1 ms–300 s × 2 formats × 3 niveaux) sans violation

Tête vérifiée : 1a31d3370c7d (conforme, pas de « TÊTE CHANGÉE »).

Périmètre : aucun fichier dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret ; module pur, non branché aux générateurs. Diff petit et cohérent avec le nom de la branche.

Vérifications :

- `npx vitest run tests/rythme-video` : 2 fichiers, 61 tests verts (constantes 8, planifier 53).
- `npx tsc --noEmit -p .` : aucune erreur sur les fichiers de la brique. Réserve d'environnement : `pnpm install` impossible (magasin en lecture seule), node_modules emprunté à axion-ia ; la sortie du tsc a été filtrée sur « rythme », pas lue en entier.
- Fuzz hors dépôt (non commité) : plans contigus, sans plan vide, fin = durée, aucun plan > planMaxMs, jamais deux plans voisins de même durée, aucun événement dans les 400 dernières ms ni débordant la durée, cartes verticales ≤ 2 s, forces 3 espacées d'au moins 6 s : 0 violation.
- Entrées invalides (durée ≤ 0, NaN, infinie, > 5 min, générateur hérité d'Object.prototype) : couvertes par des tests nommés, plan vide + réserve « À vérifier ».

REMARQUES NON BLOQUANTES :

- Aucune fiche fournie : la correspondance promesse/test est jugée sur les noms de tests et les commentaires du code, pas sur la fiche.
- constantes.test.ts fige les valeurs de NIVEAUX ; comparaison aux tests de master impossible (brique neuve, aucun test de master sur ce module).
- Le test « 20 s, 60 s, 180 s : médiane ±25 % » ne couvre pas 3 s ni 300 s ; le fuzz n'y a rien trouvé, un test de suivi pourrait l'ajouter.
- Pas de test de mutation lancé.
