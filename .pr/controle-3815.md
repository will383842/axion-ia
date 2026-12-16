BON — les trois points de la relecture sont corrigés en entier, rien n'est cassé, la branche fusionne proprement avec main.

# Contrôle du correctif de la PR #3815 (`feat/socle-provisoire-affectation`, tête `edf731eb`)

Relecture d'origine : `.pr/relecture-3815.md` (branche `verdict/rel-3815`, sur `e8103bf0`).
Contrôlé : le seul commit du correctif, `edf731eb` (8 fichiers, +108 / −25). Branche de la PR non modifiée.

## Point 1 — règle d'argent : corrigé

- L'entrée s'appelle désormais `entrepriseDejaClienteALaReception`. Sa documentation dit que l'art. 3.3 se compte
  **avant la réception**, jamais au moment de l'évaluation, et que le devis ou la facture émis grâce à la personne ne
  retire pas une entreprise gardée. Plus aucune trace de l'ancien nom dans `src` ni dans `tests`.
- `gardee` ne bouge plus face à un avenant lu faux (`!avenantV2Accepte && !gardee`) ni face à un contrôle devenu
  impossible (`=== null && !gardee`) : les deux cas de la même famille sont couverts.
- Seules causes de chute pour une `gardee` : déjà cliente À LA RÉCEPTION (fait daté, stable) et une réservation
  antérieure (datée elle aussi). C'est voulu et c'est écrit dans le commentaire de la fonction.
- Tests : l'ancien test qui verrouillait le défaut (l. 86) est remplacé par un test avec une valeur datée, plus
  « devis émis APRÈS le geste ⇒ reste gardée » (30 jours après) et « contrôle impossible / avenant lu faux ⇒ reste
  gardée ».
- Aucun appelant en production (le seul autre `evaluerAffectation` du dépôt est celui de Qualiopi, sans rapport).

## Point 2 — retour arrière rejouable : corrigé

- `rollback.sql` suit le modèle des retours arrière voisins : `CREATE SCHEMA IF NOT EXISTS "retrait"` puis
  `SET SCHEMA "retrait"` pour les deux tables. Clés primaires et index partent avec la table : leurs noms se libèrent
  dans `public`, la migration peut être relancée, et l'index UNIQUE sur `apporteur_id` est recréé.
- Le repli par renommage (si le rôle n'a pas le droit CREATE) est écrit en commentaire, avec la table, la clé
  primaire et chaque index (7 `ALTER INDEX`), plus la ligne « Ne pas relancer `migrate deploy` tant que le dossier de
  la migration reste dans le dépôt ». Aucun DROP.
- Nouveau test de garde : il lit chaque `_pkey` et chaque index des deux tables dans `migration.sql` et exige un
  `ALTER INDEX "<nom>" RENAME TO` pour chacun dans le retour arrière. Il passe.

## Point 3 — effacement RGPD de `affectation_empreinte_email` : corrigé

- `eraseSubmissionsForEmail` remet `team_member_demandes.affectation_empreinte_email` à NULL, cherchée par la même
  empreinte (`hashEmailForLookup`) que `contactEmailHash`, dans la même fonction et donc dans tous les chemins qui
  l'appellent.
- L'annotation `rgpd:` du modèle `TeamMemberDemande` et la doc de la colonne sont corrigées (donnée pseudonymisée,
  effacée avec la personne).

## Ce que le correctif a fait de plus

- `etatPublic` lit maintenant `accordRetireAt` et `preavisOuvert` (remarque non bloquante de la relecture, D9) :
  paramètres optionnels, aucun appelant cassé, deux cas ajoutés au test.
- Le contrat de `reservationAutreAt` dit maintenant « l'appelant passe la PLUS ANCIENNE » (autre remarque).

## Fusion avec `origin/main`

- Essai de fusion (`git merge-tree`, tête `main` = `127fd951`) : **aucun conflit**.
- Migrations : `main` porte `20261216100000_seo_deploiements` ; la PR n'ajoute que
  `20261216110000_page_provisoire_affectation_suivi`, **seule nouvelle migration**, après celle de `main`.
  Le schéma fusionné se génère (`prisma generate` OK).

## Tests lancés (Vitest, fichiers ciblés seulement)

46 fichiers : les 4 tests de la PR (règles d'affectation, page provisoire, interrupteurs, migration additive) et
les 42 tests qui lisent ou appellent `rgpd-erase` (`src/lib/__tests__`, route `gdpr-erase`, gardes `tests/unit/ci`).

- Sur la tête de la PR : 46 fichiers, **441 tests verts**.
- Sur l'arbre fusionné avec `main` : 46 fichiers, **446 tests verts**.

## Remarques (non bloquantes)

- Aucun test n'exerce la nouvelle remise à NULL dans `eraseSubmissionsForEmail` (les tests d'effacement simulent
  Prisma sans `teamMemberDemande`). Le code est simple et juste ; un test d'une ligne
  (`teamMemberDemande.updateMany` appelé avec l'empreinte) peut venir avec le premier écrivain de la colonne.
- Si `hashEmailForLookup` rend une valeur vide (clé absente), la colonne n'est pas vidée. C'est le même
  comportement que pour `contactEmailHash`, et l'écrivain utilisera la même fonction : rien n'est écrit dans ce cas.
