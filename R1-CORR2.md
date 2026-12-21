# Consigne R1-CORR2 (PR #4313), branche EXISTANTE claude/r1-siren-avenant-commission, ne crée ni branche ni PR. Dépôt PUBLIC : aucun montant, nom, secret.

## Ajout (relecture Opus, 05 h 30) : à faire dans la même correction
A. `src/features/apporteurs-reseau/controle-registre.ts` ~l.155-156 : le texte de l'alerte hebdomadaire dit qu'aucune action automatique n'a lieu ; c'est faux désormais. Dire que les nouvelles commissions et l'acceptation des avenants sont suspendues tant que l'entreprise est fermée au registre sans justificatif récent.
B. `passage-quotidien.ts` : remonter la garde registre (apporteur direct) AVANT les alertes `apporteur_grille_inconnue` et `apporteur_commande_bloquee` (juste après `calc.statut === "aucune"`), pour ne pas envoyer d'alerte trompeuse quand rien ne sera créé. Garder l'ordre « même SIREN » avant registre si c'est le cas aujourd'hui ; les tests existants doivent rester verts.
C. `avenant/acceptation.ts` : en cas de PANNE de lecture du registre, renvoyer `raison: "panne"` (même libellé neutre), pas `"refus"`.
D. Tests de bornes dans `registre-apporteur-actif.spec.ts` : 90 jours pile non bloqué, 90 jours + 1 ms bloqué, `verifieeAt` dans le futur bloqué.

## Vérifications et livraison
vitest ciblé : passage-commissions*.spec.ts, passage-rendez-vous.spec.ts, registre-apporteur-actif.spec.ts, avenant/__tests__/acceptation*.spec.ts, controle-registre (spec s'il existe). Prettier + ESLint sur les fichiers touchés, tsc --noEmit (tas de 10 Go). Jamais --no-verify ni HUSKY=0. Commit conventionnel `fix(apporteurs): ...`, push sur la même branche, PR en brouillon. VERDICT.md sur `verdict/r1-corr2`.
