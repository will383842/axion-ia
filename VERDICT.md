c9bdfac8d9a3194d14a30bd346c090a159e90a86 À CORRIGER

# PR 4133 — garde au clic, relecture du delta 4a980f56..c9bdfac8

Tête relue : `c9bdfac8` (branche `claude/garde-clic-controles`). Ancien verdict : `verdict/4133-opus` (BON AVEC RÉSERVES, R1 et R2).
Le delta compte un commit propre (`c9bdfac8`, 4 fichiers) et une fusion de `main` (`a344298b`, fusion sans conflit :
`git show --remerge-diff` vide). Seul le test d'intégration rouge empêche la fusion ; le code est bon.

## Constats de l'ancien verdict

### R1 — présentation déjà déclarée puis liée au clic : TRAITÉ

- `src/features/apporteurs-reseau/offre-acceptee.ts:30-48` : une présentation n'est « née d'une acceptation » que si
  `creeAt >= rappelPersonneAt - 5 s`. Celle que `garde-clic.ts` crée l'est dans la transaction qui pose
  `rappelPersonneAt` ; une présentation déclarée avant l'offre et seulement liée (`garde-clic.ts:252-256`) garde son
  `creeAt` antérieur et redevient démentissable. Aucune migration.
- `maintenant` est figé avant la transaction (`garde-clic.ts:118`) et une relance de sérialisation ne peut que
  retarder `creeAt` : pas de faux « non née ». `creeAt` vient de `@default(now())` (même horloge que l'application).
- Le chemin « sans SIREN » (présentation créée plus tard, à l'identification) reste compté comme né d'une acceptation,
  comme avant : cohérent avec la règle.
- Effet de bord accepté : une présentation déclarée moins de 5 s avant l'acceptation serait comptée comme née d'elle.
  Sans conséquence pratique.

### R2 — panne de lecture de la fiche : TRAITÉ

- Documenté dans l'en-tête, `garde-clic.ts:24-26` (refus générique, rien n'est écrit, distinct de la panne du calcul
  « même entreprise »).

## Nouveau constat

### N1 — le test d'intégration qui prouve R1 est rouge (BLOQUE la fusion)

- `tests/integration/equipe/garde-clic-controles.spec.ts:183-190` (« aucune présentation avant le clic… ») échoue
  quand le fichier est joué entier : `expected { ok: false, … } to deeply equal { ok: true, deja: false }`.
- Cause : le test précédent (`:144-181`) laisse une réservation vivante sur `SIREN_CLIENT` jusqu'au 2026-12-26
  (`MAINTENANT + 10 jours`). Le nouveau test clique avec l'heure réelle, pour un AUTRE apporteur, sur le même
  `SIREN_CLIENT` : `occupeeParUnAutre` refuse (`non_reservable`). Joué seul (`-t "aucune présentation"`), il passe.
  Le test dépend donc de l'ordre et de la date du jour.
- Correctif : donner au troisième test un SIREN client propre (constante dédiée, valide et distincte), ou supprimer
  dans ce test la présentation du test précédent avant le clic. Ce fichier n'est pas joué par `ci.yml` : la CI restera
  verte, le rouge ne se voit qu'à la main.

## Fusion de `main` (chevauchements)

- Neuf fichiers touchés des deux côtés depuis la base commune ; huit sont identiques à `main` (le travail de la PR de
  base y est déjà). `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts` : la version fusionnée est celle de
  `main`, qui contient déjà le `SIREN_APPORTEUR` de la PR. Rien de perdu.
- Le reste de la fusion (≈ 390 fichiers) vient de `main` tel quel et ne touche ni `garde-clic.ts` ni `offre-acceptee.ts`.

## Ce qui bloque la fusion

1. N1 : rendre le test d'intégration indépendant de l'ordre et de la date (test seulement, aucun code produit).

## Ce qui peut attendre

- Ajouter `tests/integration/equipe/` au passage d'intégration de `ci.yml`, sinon ce genre de rouge reste invisible.

## Tests réellement joués (tête `c9bdfac8`, Postgres 16 local + pgvector, migrations appliquées)

- `prisma generate` puis `prisma migrate deploy` : OK.
- Vitest unitaire : `offre-acceptee`, `bien-recu-ferme-offre-acceptee`, `dementir-presentation-confirmee`,
  `manquement-fraude`, `coherence-demande`, `refus-meme-entreprise`, tout `src/server/equipe/demandes` :
  38 fichiers, 468 verts, 1 en attente.
- Intégration `garde-clic-controles.spec.ts` : 2 verts, 1 rouge (N1) ; le rouge passe joué seul.
