59a174815b3fd4fda55f0f429da2ff08f374e095 BON AVEC RÉSERVES

# Relecture PR #4132 (claude/appel-gestes) — données et argent

Périmètre : commit 59a174815b seul (`src/server/equipe/demandes/appel-gestes.ts`,
`tests/integration/apporteurs/appel-gestes-postgres.spec.ts`). Rien de #4124 ni de `main`.
Module non branché : aucune page ni action ne l'importe.

## Ce qui tient (vérifié à la lecture et sur Postgres 16 réel + pgvector, migrations appliquées)

- Serializable dans `avecRelanceSerialisation` ; `maintenant = horloge()` lu DANS la fonction relancée,
  après `verrouillerDemande` (première requête, SIREN trié puis demande) ; SIREN relu sous verrou (l. 205-253).
- Lectures toutes par `tx` ; traces et alerte dans `apres`, vidé à chaque relance, joué après commit.
- Prise : aucune présentation ; option d'un autre, même échue, = `deja_prise` sans rien clore
  (`optionAppelOccupe` ignore l'heure) ; même SIREN que l'apporteur = rien écrit ; deux vides jamais égaux.
- Essai : +1 jour ouvré (`prolongationApresEssai`), 2 au plus, 2e strictement après la fin initiale,
  0 ligne mise à jour => `RefusGeste` => journal annulé avec la transaction.
- Contact : réservation sur 60 jours depuis la déclaration (`recueAt = declareAt = maintenant`),
  présentation existante du même périmètre liée sans toucher ses dates, heure exacte ou après =
  `trop_tard` + ligne `non_retenue` seule (sans coordonnée ni texte).
- Heure déclarée bornée : minute de la prise <= fait <= maintenant. Clé d'envoi cherchée sous verrou
  avant tout contrôle d'heure (rejeu = même réponse). Accès : demande d'un autre = `refus`, comme absente.
- Codes de refus : union fermée, identique à `CODES_REFUS` de `contrat-appel.ts`.

## Tests

- `appel-gestes-postgres.spec.ts` 17/17 et `option-appel-postgres.spec.ts` 9/9 verts sur Postgres réel.
- ESLint propre sur les deux fichiers.
- Mutations : 4 tuées sur 5.
  1. l. 431 `<=` -> `<` (essai à l'heure exacte) : tuée.
  2. l. 445 `<=` -> `<` (2e essai à la fin initiale) : tuée.
  3. l. 320 refus « même SIREN » retiré : tuée.
  4. l. 643 présentation existante ignorée : tuée.
  5. l. 370 `traduireOption: false` : SURVIT (cf. R1).

## Réserves (à traiter avant de brancher le moteur)

R1. appel-gestes.ts:242 — la traduction P2002 de l'index d'option n'est couverte par aucun test.
Scénario : les verrous SIREN sérialisent les deux prises, donc le test concurrent passe par
`optionAppelOccupe` ; le chemin P2002 (ligne dont le SIREN est vide ou invalide mais le SIRET
renseigné, donc hors verrou SIREN) n'est jamais exercé. Une régression rendrait `indisponible`.
Correctif : test Postgres avec deux demandes de même SIRET dont l'une a un SIREN vide, ou test
unitaire qui fait échouer `updateMany` avec un P2002 ciblant `team_member_demandes_une_option_par_siret`.
R2. appel-gestes.ts:589-703 et 406-482 — contact et essai ne relisent ni le statut de l'apporteur
(signé, non résilié, sans retrait ouvert, non effacé) ni son SIREN.
Scénario : apporteur résilié ou en retrait entre la prise et le contact ; la résiliation ne reprend
pas les demandes ; le contact crée alors une présentation `reservee` avec réservation de 60 jours
(et l'essai prolonge l'option). Même lacune dans `garde-clic.ts`, mais ici c'est du code neuf.
Correctif : factoriser le contrôle d'apporteur de la prise (l. 305-320) et l'appeler dans le contact
avant `presentationExistante` (journal gardé, aucune présentation, affectation `a_trancher`) et
dans l'essai avant toute prolongation.
R3. appel-gestes.ts:444-445 — « fin initiale » relue sur `gardeJusquAt`, pas sur une valeur figée à la
prise. Aucun écrivain ne la change aujourd'hui sous `appel_v4` ; si un écrivain futur la déplace,
le seuil du 2e essai bouge. Correctif : condition `regime` documentée dans les écrivains de
`gardeJusquAt`, ou test qui fige l'égalité `appelJusquAt initial = gardeJusquAt`.
R4 (mineur). appel-gestes.ts:500 — `take: 20` : au-delà de 20 présentations de l'apporteur sur ce
SIREN, la présentation du même périmètre peut être manquée et une seconde créée. Correctif : filtrer
par établissement en SQL ou retirer la borne. Et l. 553 : `.catch(() => null)` sur l'avenant peut
masquer une erreur ; sous Postgres la transaction échoue ensuite de toute façon (fermé, sans
écriture fausse), comme dans `garde-clic.ts`.

Aucun montant, secret ni donnée personnelle dans ce verdict. Branche de la PR non modifiée.
