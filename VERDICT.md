42e8f7fa (#4132 `claude/appel-gestes`, delta 59a17481..42e8f7fa, tête relue) : BON AVEC RÉSERVES

Relecture seule. Le delta contient aussi les corrections de #4124 (voir `verdict/4124-delta`), identiques.

## Constats précédents (verdicts 4132 et 4132-opus)
- **Comparaison à la minute** : corrigée. `appel-gestes.ts` (2e essai) : `minute(faitAt) <= minute(gardeJusquAt)`. Test Postgres avec secondes (12:00:00, :49, :55 tous refusés « trop tôt »). Résidu : la minute de la limite elle-même reste « trop tôt » (limite 17:42:17, saisie « 17:42 » refusée, « 17:43 » acceptée) ; c'est le sens de « strictement après », à dire à l'écran.
- **`suiteAt`** : corrigé. Facultatif ; refusé avec `rien` / `ne_plus_contacter` (contrôle d'entrée, `noterContactAppel`) ; `controlerSuiteAt` : jamais avant la minute de maintenant, au plus un an (`appel-gestes.ts:163`), appelé après les contrôles d'état. Test « refusée…, bornée à un an, jamais dans le passé » (cas refusés et acceptés).
- **Rejeu avec une autre clé** : corrigé, réponse « deja » (`fait("deja")`) sans double ; testé.
- **Traces des refus** : corrigé. `refuserAvecTrace` (code fermé + identifiant de demande, après la transaction) pour essai et contact sur demande non prise ou hors option ; testé, y compris « essai après contact », sans donnée personnelle.
- **Conflit d'unicité (R1 Opus)** : corrigé. Test Postgres « traduction P2002 … rend deja_prise » (SIREN vide, hors verrou SIREN).
- **Contrôle d'apporteur (R2 Opus)** : corrigé et factorisé. `apporteurAutorise` (`:227`) sert la prise (SIREN exigé), l'essai (avant toute prolongation, auteur apporteur) et le contact (journal gardé, aucune présentation, `a_trancher`, trace dédiée). Exception voulue testée : un SIREN d'apporteur devenu inactif ne bloque pas un client déjà pris. Résilié, retrait ouvert, effacé, même SIREN : testés.
- **Demande d'un autre apporteur** : refusée pour les trois gestes, même refus qu'une demande absente, rien écrit (test en boucle).
- **R3** : commentaire à la prise + test « fin de l'option = heure limite de garde, secondes comprises ». **R4** : `take: 20` retiré, `.catch(() => null)` de l'avenant retiré (la transaction échoue fermée).
- Constat 3 Sonnet (autre clé après contact) et constat 4 (refus sans trace) : couverts ci-dessus.

## Nouveau défaut ?
Aucun. Ordre vérifié : le contrôle d'apporteur de l'essai précède la création de la ligne de journal, donc un refus ne laisse pas de ligne orpheline. Une demande dont l'apporteur n'est plus habilité garde son contact au journal mais n'obtient pas de réservation : voulu, à signaler à l'équipe par la trace `…apporteur_refuse`.

## Preuves
- `tsc --noEmit` : 0 erreur. Vitest `apporteurs-reseau` + `equipe/demandes` : 558 fichiers, 7 168 verts.
- Postgres 16 réel : `appel-gestes-postgres.spec.ts` + `option-appel-postgres.spec.ts` : 41/41 verts.
- Mutations (annulées, toutes tuées) :
  1. refus `rien`/`ne_plus_contacter` retiré : le test `suiteAt` rougit.
  2. contrôle d'apporteur du contact neutralisé : 3 tests rougissent.
  3. comparaison à la minute remise à la milliseconde : le test « MINUTE » rougit.
