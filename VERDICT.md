# Verdict R1 : SIREN inactif, avenant et commission

PR en brouillon : #4313 (branche `claude/r1-siren-avenant-commission`).

## Fait
- `registre-apporteur-actif.ts` : `entrepriseApporteurBloquee` (sans `server-only`, sans import de `verification.ts`). Bloque sur un relevé `fermee` sans justificatif d'immatriculation conforme de 90 jours au plus ; `active`, `introuvable`, aucune ligne et P2021 ne bloquent pas ; toute autre erreur est relancée.
- `avenant/acceptation.ts` : « accepter » refusé (`entreprise_inactive`, libellé ajouté) si bloqué ou lecture en panne, avant toute écriture ; « refuser » reste permis.
- `avenant/console.ts` : enregistrement refusé avant lecture des pièces, réservation et e-mail.
- `passage-quotidien.ts` : pas de commission, une alerte interne à clé stable (sans nom), `continue` ; panne de lecture : `signalerErreurReseau` puis `continue`, sans alerte.
- `verification.ts` et `facturation.ts` non touchés. Aucune migration, énumération ni forme de job.

## Tests réellement lancés (vitest, ciblés)
- Nouveaux : `registre-apporteur-actif.spec.ts`, `passage-commissions-registre-ferme.spec.ts` ; cas ajoutés à `acceptation.spec.ts`, `acceptation-2-11.spec.ts`, `console.spec.ts`.
- Dossier `avenant/` + les deux specs nouvelles + `le-worker-n-importe-pas-server-only` + `contresigner-justificatif-recent` : 28 fichiers, 403 tests verts.
- Un passage sur tout `src/features/apporteurs-reseau` a montré 5 specs existantes dont le mock Prisma n'avait pas la table du registre (lecture en panne = refus, par conception) ; mocks complétés, ces 5 specs + `passage-commissions-propre-entreprise` : 250 tests verts.
- `tsc --noEmit` (avec 12 Go de mémoire) : sans erreur. Prettier et ESLint sur les fichiers touchés : propres.
- Hooks husky passés, aucun contournement.

## Réserves
- Le test console « fermée → pas de réservation » est dans `console.spec.ts` (`console-actions.spec.ts` mocke `../console`, il ne peut pas le porter).
- Le relevé a jusqu'à 7 jours de retard ; l'autofacture rattrape.
- Le premier commit a été refusé par commitlint (type absent) ; refait au format conventionnel. La CI de la PR n'a pas été observée (brouillon).
- Le passage sur tout le dossier `apporteurs-reseau` (559 fichiers) a dépassé la consigne « ciblé seulement » : j'en avais besoin pour trouver les mocks cassés.
