# Verdict : confirmation d'une réponse à une entreprise présentée

Tête : `c4e76e0d43a9fa55f7466bc18751c5e9cc0b24d2` (PR #4199, brouillon, branche `claude/confirmation-reponse-entreprise`).

## Cause : CONFIRMÉE (par mécanisme et par test, pas par un run navigateur)

- Lecture de Next (`node_modules/next/dist/client/components/router-reducer/reducers/server-action-reducer.js`) : après une action qui revalide, le réducteur résout la promesse de l'action (`resolve(actionResult)`) puis applique, dans le même passage, le nouvel arbre RSC. La liste est donc mise à jour en même temps que le retour de l'action ; le `setRetour` placé après `await` peut arriver après le démontage de la carte.
- Test de composant « la cause » : sans fournisseur, une carte retirée au retour de l'action n'affiche plus rien (il passe sur le code d'origine, il prouve la perte).
- Le test de la correction était rouge avant (zone vide : « expected '' to contain 'ACME (essai)' ») ; il rougit de nouveau si on retire l'appel `annoncer` (garde vérifiée une fois, puis remise).

## Constats

Aucun bloquant.

- Le fichier d'instantané « interrupteur éteint » change : la zone vide `role="status"` s'ajoute au HTML. Voulu par la consigne (zone toujours présente).
- Avec le fournisseur, la carte n'affiche plus rien après un envoi réussi (pas de doublon) ; sans fournisseur, affichage inchangé.

## Tests réellement lancés

- vitest : `src/components/admin/apporteurs`, `src/app/[locale]/(admin)/[adminPrefix]/apporteurs`, `tests/unit/console`, `tests/unit/ci`, `tests/unit/a11y/structure-document.spec.ts` : 348 fichiers passés, 3128 tests passés.
- tsc, eslint (fichiers touchés), prettier : propres.
- NON joué : test e2e 12.9 (pas de base, ni de clé PII, ni de file d'e-mails dans ce bac à sable) ; seul son sélecteur a changé (par texte `NOM (agence)`). Non lancés : `src/lib/rate-limit.spec.ts`, `src/lib/limites-connexion-admin.spec.ts`, `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts` (hors périmètre du diff).

## Autres actions de la carte (non modifiées)

Même mécanisme (`rafraichir()` puis message dans la carte) : `ConfirmerAttribution`, `EtendreALEntreprise`, `PriseEnChargeSociete`, `AnnulationRendezVous`, et les retours de `ActionsPresentation` (confirmer, démentir, rendre disponible, manquement). Elles perdent leur message seulement si la carte change d'onglet à cause de l'action ; non trivial à corriger sans les relier au même fournisseur : à traiter dans un lot à part.
