# Consigne R1-CORR : garder aussi la part du parrain (PR #4313)

Travaille sur la branche EXISTANTE `claude/r1-siren-avenant-commission` (PR #4313, brouillon). Ne crée pas de nouvelle branche ni de nouvelle PR. Dépôt PUBLIC : aucun montant, nom de personne, secret dans le code, les tests, les commits.

## Défaut à corriger (bloquant)
`src/features/apporteurs-reseau/passage-quotidien.ts`, bloc « La part du parrain » (~l.2308-2380) : `entrepriseApporteurBloquee` n'est appelé que pour `p.apporteurId`. La part du parrain (`parrainage: true`) naît même si l'entreprise du PARRAIN est `fermee` au registre sans justificatif récent.

## Correctif
1. Juste avant la création de la part du parrain (après le test `memeEntrepriseQueLApporteur` du parrain) : `entrepriseApporteurBloquee(prisma, parrainId, maintenant)` dans un `try`.
   - Bloqué : alerte interne à clé stable `apporteur-commission-registre-ferme-parrain-${commande.factureCleId}-${parrainId}` (même forme que l'alerte de l'apporteur direct, sans nom), puis on passe SANS rien écrire ni marquer (la part naîtra au passage suivant, `deja.has(parrainId, true)` restant faux).
   - Lecture en panne : `signalerErreurReseau` et on passe, sans alerte (comme l'apporteur direct).
   - Attention : ne pas sauter le reste du traitement de la commande si la part directe doit encore naître ; regarde la structure exacte (continue vs saut du seul bloc parrain).
2. Corrige le commentaire « Dernier contrôle JUSTE avant l'écriture » s'il est faux pour la garde registre, et le texte de l'alerte s'il promet quelque chose de faux.

## Tests à ajouter dans `passage-commissions-registre-ferme.spec.ts`
- parrain fermé, filleul actif : part directe créée, part du parrain non créée, 1 alerte parrain ;
- reprise : fermée au passage 1 (aucun create, 1 alerte), active au passage 2 (1 create, alerte non rejouée, pas de doublon) ;
- commission directe déjà née puis entreprise fermée : rien n'est touché ;
- fermée + même SIREN que le client : l'alerte « propre entreprise » l'emporte ;
- deux commandes dans le même passage, l'une bloquée, l'autre non.

## Vérifications
vitest ciblé : la spec ci-dessus, `passage-commissions*.spec.ts`, `passage-rendez-vous.spec.ts`, `registre-apporteur-actif.spec.ts`. Prettier + ESLint sur les fichiers touchés. `tsc --noEmit` si la mémoire le permet. Jamais `--no-verify` ni `HUSKY=0`. Commit conventionnel `fix(apporteurs): ...`, push sur la même branche. La PR reste en brouillon.

## Livraison
Écris `VERDICT.md` (fait, tests réellement lancés, réserves) sur une branche `verdict/r1-corr` et pousse-la.
