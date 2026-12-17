# G7 · page provisoire à la contresignature : constat du 17/12/2026

## Constat

1. **La création est déjà branchée sur `main`**, mais dans `src/features/apporteurs-reseau/verification.ts`
   (étape de contresignature, `await creerPageProvisoire(apporteurId, maintenant)`), pas dans `signature.ts`.
   `signature.ts` ne pose que l'accord (`validerLieuProvisoire` puis `enregistrerAccordProvisoire`) : c'est voulu,
   la page naît à la contresignature (statut `signe`).
2. L'appel est non bloquant (`try/catch` + `signalerErreurReseau`), placé après l'alerte, la demande d'avis et le code
   de carte. Le filet quotidien (`passage-quotidien.ts`) rattrape un échec.
3. `creerPageProvisoire` est idempotente (fiche déjà liée au dossier : `fiche_existante`, relue dans la transaction),
   éteinte par défaut (`equipe.page_provisoire`), et ne crée rien sans accord, sans département valide, après retrait
   ou préavis.
4. **PR #3885** (brouillon, `feat/carte-nouveaux-arrivants`) réembarque le commit « création de la page provisoire
   à la contresignature (PR 4) » de `feat/page-provisoire`, déjà sur `main` par #3823, et touche donc `verification.ts`
   (import + même `try { await creerPageProvisoire ... }`) et `signature.ts` (accord). Elle ajoute aussi l'écran
   d'accord « sur le site » dans l'espace et les cartes « nouveaux arrivants ». À rebaser sur `main` : l'appel doit
   rester unique (le test de verrou le vérifie).
5. Point non trouvé dans le code : aucune condition « SIREN » dans la création de la page provisoire (la règle est
   l'accord + le département). Si Will veut « sans SIREN, rien ne se crée », c'est une décision à ajouter, pas un
   oubli de branchement.

## Ce que cette PR change

Aucun code de production. Un test de verrou du branchement (non bloquant, à la contresignature, absent de
`signature.ts`) et cette note. Pas de migration.
