À CORRIGER

Relecture de la PR #4583, tête ffb737e4, contre origin/main.

## Bloquants : deux formulaires perdent la saisie quand l'envoi échoue

Le message s'affiche bien, mais les champs sont vidés. Prouvé par une sonde locale non commitée (3 cas rouges). Le vidage existait déjà sur main ; la PR touche ces deux envois et annonce que la saisie reste.

1. `src/app/apporteur/dossier/[id]/[jeton]/MonCompteBancaire.tsx:118` : `<form action={…}>` avec des champs non contrôlés, que React vide après chaque issue. Après une coupure **ou** un refus du serveur, l'IBAN et le fichier du RIB sont à ressaisir. Remède : `onSubmit` + `preventDefault`, comme dans `NouvellePresentationForm.tsx:44`. Le test `compte-et-lien-coupure.spec.tsx` (« le formulaire reste ») ne vérifie que le bouton : ajouter la valeur de l'IBAN, pour la coupure et le refus.
2. `src/components/admin/collaborateurs/InvitationsQuestionnaire.tsx:72` : `form.reset()` part avant la réponse. Après un échec, catégorie, e-mail et prénom sont perdus. Remède : vider seulement si `r.ok`, avec un test.

## Non bloquants

- `NouvellePresentationForm.tsx:131` : l'erreur de « Vérifier » n'est pas effacée à l'enregistrement ; deux coupures de suite montrent deux fois la même phrase. Même cas dans `ChangerRegimeTva.tsx:158` (enregistrement coupé, puis lecture des pièces coupée). Lu dans le code, non sondé.
- `CollaborateurForm.tsx:334` : « proposer » une adresse n'efface pas l'erreur précédente, même après une réussite (déjà ainsi sur main).
- Hors PR, déjà notés par AU16 : `EtendreALEntreprise.tsx:30` (coupure), `modeles-reponse.ts:197` et `tunnel-facebook.ts:56` (« Axion-IA » seul).

## Vérifié, bon

- Aucune vraie réussite avalée : les actions enveloppées rendent un résultat, aucune ne redirige. Lien valable jamais dit « mort » après une coupure.
- « Axion-IA.com » : les 3 fichiers de textes sont complets ; titres de 55 et 59 caractères, description de 139.
- Aucun interrupteur ni envoi d'e-mail changé ; aucun « Aucun gain garanti » ajouté.
- Les tests rougissent sans le correctif : 5 fichiers remis à l'état de main, 7 tests rouges.
- Vitest sur les dossiers touchés : 1 065 fichiers verts, en deux passes (la première coupée par ma limite de temps à 331 fichiers verts, les 734 autres joués ensuite). `tsc`, ESLint et Prettier verts. Fusion avec main sans conflit.
- Non joués : build, poids des pages, E2E, intégration.
