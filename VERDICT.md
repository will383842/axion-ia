751f63ae5234a12b93d513031cfa37cb3d832c74 À CORRIGER

# PR 4111 — attribution forcée avec confirmations, relecture du delta 3af4f021..751f63ae

Tête relue : `751f63ae` (branche `claude/attribution-forcee-confirmations`). Anciens verdicts : `verdict/4111-opus`
(C1, R1 à R5) et `verdict/4111-delta` (C1 toujours ouvert, R1, R2). Le delta compte un commit propre (`751f63ae`,
2 fichiers, +31) et une fusion de `main` (`309aebd8`) avec un conflit résolu dans l'en-tête de `affectation-forcee.ts`.

## Constats des anciens verdicts

### C1 — commission automatique sur l'entreprise de l'apporteur : NON TRAITÉ (bloque la fusion)

- Rien dans le delta ne touche le calcul des commissions. `src/features/apporteurs-reseau/passage-quotidien.ts:1169-1190`
  (`SELECT_PRESENTATION_PROTEGEE`) ne lit toujours pas `apporteur.siren`, et aucun contrôle « même SIREN » ne précède
  les `commissionApporteur.create` (`:1621`, `:1638`, `:1681`, `:1697`).
- `affectation-forcee.ts:415` crée toujours une présentation `confirmee` protégée quand la case « même entreprise » est
  cochée. L'en-tête (`:17-21`) se contente de dire « Aucun calcul de commission n'est touché ici » : c'est exact, mais
  c'est précisément le problème.
- Correctif inchangé (verdict `verdict/4111-opus`, C1) : lire `apporteur.siren` dans le passage quotidien et, en cas de
  même SIREN, poser une ligne « à qualifier » ou nulle avec motif et une alerte interne, avec un test ; OU garder la
  case de confirmation hors service (refus net du même SIREN) jusqu'à ce garde-fou. Si Will a tranché qu'une
  commission sur l'entreprise de l'apporteur est acceptable sans revue, l'écrire dans l'en-tête avec la référence de
  la décision, et ce constat tombe.

### R1 (verdict delta) — test « suivie par un autre + case cochée » : DÉJÀ COUVERT avant le delta

- Le test existait à `3af4f021` (`affectation-forcee.spec.ts:716-736`, « refusée MÊME avec la case ») : l'ancien
  verdict l'avait manqué. Le delta ajoute le pendant sans la case (`:738-759`). Couvert dans les deux sens.

### R2 (verdict delta) — `findFirst` sans `orderBy` : TRAITÉ

- `affectation-forcee.ts:281` : `orderBy: { creeAt: "desc" }` ; `creeAt` existe sur la table (index sur `demandeId`
  suffisant). Test `affectation-forcee.spec.ts:850-856` (vérifie l'argument passé, pas l'effet en base : suffisant).

### R1 à R5 du premier verdict

- Restent levés (confirmé par `verdict/4111-delta`, rien dans ce delta ne les rouvre).

## Fusion de `main` (chevauchements)

- Conflit unique : en-tête de `affectation-forcee.ts:17-24`. `main` (venu de la PR 4088) disait que ce geste n'était
  « VOLONTAIREMENT pas soumis » à la règle « même entreprise », décision du responsable : l'équipe peut forcer. La
  résolution garde le texte de la PR (refus au premier envoi, passage avec confirmation). C'est compatible avec la
  décision (l'équipe peut toujours forcer, après une case) et c'est ce que fait le code. Rien d'autre perdu : les
  5 lignes ajoutées par `main` dans ce fichier étaient ce seul paragraphe.
- Les autres fichiers de `main` (refus même entreprise dans `presentations.ts`, facturation, TVA figée) ne touchent
  pas `affectation-forcee.ts` ; `tsc` et les tests liés le confirment.

## Ce qui bloque la fusion

1. C1 : garde-fou côté commissions, ou case de confirmation hors service, ou décision écrite de Will.

## Ce qui peut attendre

- Rien de nouveau.

## Tests réellement joués (tête `751f63ae`)

- `prisma generate` : OK.
- `tsc --noEmit` (`NODE_OPTIONS=--max-old-space-size=13000`) : 0 erreur.
- `vitest related --run src/features/apporteurs-reseau/affectation-forcee.ts` : 12 fichiers, 279 tests verts.
- Non joué : concurrence réelle sur Postgres pour ce chemin (les specs remplacent Prisma), Gate B.
