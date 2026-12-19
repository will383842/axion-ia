BON AVEC RÉSERVES

# Verdict Sonnet · PR #4091, tête `2405e4cf54`

**Tête relue : `2405e4cf54`** (« panne de la table au rattrapage = refus, jour d'émission sur toutes les lignes »), delta depuis `180809ee07` : 2 fichiers (`facturation.ts`, `tva-figee-par-piece.spec.ts`). Réserves de départ : `verdict/4091-opus` (R1 à R5) et `verdict/4091-bis` (réserves 2, 3, 4). PR non modifiée.

## Contrôles

| Contrôle                                               | Résultat    |
| ------------------------------------------------------ | ----------- |
| `vitest tva-figee-par-piece.spec.ts`                   | 22/22 verts |
| `tsc --noEmit` (arbre complet, `prisma generate` fait) | 0 erreur    |
| prettier / eslint (2 fichiers)                         | verts       |

## Réserves de départ

| Réserve                                                        | État                         | Preuve                                                                                                                                                                               |
| -------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Commentaire exact (écriture avant refus, « rien n'est écrit ») | **LEVÉE** pour le rattrapage | `facturation.ts:1137-1140` dit vrai : figer n'écrit ni montant ni versement, seulement le régime au jour d'émission, idempotent. Le commentaire sur la panne est trop large, voir R1 |
| Panne de la table = refus propre                               | **PARTIELLE**                | voir R1                                                                                                                                                                              |
| Ligne suspendue plus ancienne traitée                          | **LEVÉE**                    | la liste relit toutes les lignes portant le numéro ; test « dont une suspendue plus ancienne » ; mutation rouge                                                                      |
| Un seul jour d'émission par pièce                              | **LEVÉE** pour les factures  | une seule fonction (`dateEmissionDeLaPiece`), minimum des dates connues, utilisée des deux côtés ; voir R2 pour les avoirs                                                           |
| Écriture d'une pièce à moitié émise                            | **LEVÉE**                    | le rattrapage ne touche aucun montant ni statut ; en cas d'échec au milieu, une nouvelle confirmation termine (idempotent)                                                           |

## Mutations (une à la fois, remises ensuite ; arbre propre)

| Mutation                                             | Résultat           |
| ---------------------------------------------------- | ------------------ |
| M1 : le `catch` relance l'erreur au lieu du refus    | 1 rouge ✔          |
| M2 : jour d'émission sur les lignes lues seulement   | 1 rouge ✔          |
| M3 : refus sans signalement Sentry                   | 1 rouge ✔          |
| M4 : maximum au lieu du minimum                      | 2 rouges ✔         |
| M5 : première ligne au lieu de la définition commune | 2 rouges ✔         |
| M6 : relecture des lignes sans les numéros d'avoir   | **0 rouge** ✘ (R2) |

## Réserves

### R1. « Panne de la table = refus » n'est vrai qu'en cours de rattrapage

- `tva-pieces.ts` : `piecesFigeesDisponible` (l. 40-50) et `piecesFigees` (l. 105) avalent toute erreur (table absente ou panne, indistinctes). Si la lecture de présence échoue (mémoire de 10 min vide), `figerPiecesManquantes` rend 0 sans lever, les régimes sont vides, et `marquerVerse` se replie sur la fiche (comportement d'avant), sans refus. Le `try/catch` ajouté n'attrape que les erreurs survenues après une présence déjà lue. Le garde-fou reste le montant attendu saisi (`montantAttenduCents`), facultatif.
- Correction : au minimum corriger le commentaire de `facturation.ts:1140` (« une panne pendant ce rattrapage », pas « de la table »), idéalement un test de panne dès la lecture de présence qui dise ce qui est voulu. Le trancher à part : distinguer « table absente » de « base en panne » demande de ne plus avaler l'erreur dans `piecesFigeesDisponible`.

### R2. Numéros d'avoir de la relecture non testés

- `facturation.ts:1427` : la relecture des lignes cherche les numéros de facture ET d'avoir ; retirer la moitié « avoir » ne fait rougir aucun des 22 tests.
- Correction : un cas où une reprise (avoir) a une ligne suspendue plus ancienne que la ligne lue.

### R3. Un test de panne simulé

- La panne du test est celle d'une seule lecture simulée ; aucune panne de l'écriture en milieu de rattrapage n'est jouée. Sans risque d'argent (idempotent), à noter seulement.

## Nouveau défaut d'argent

Aucun trouvé dans le delta : la lecture ajoutée est en lecture seule, une requête pour toute la liste, bornée aux numéros lus ; le refus ne confirme aucun versement et ne modifie aucune commission.

## Verdict

**BON AVEC RÉSERVES** : les réserves de correction de départ sont levées, sauf la panne de la table, levée en partie (R1, texte et test). R2 est un test de plus. Aucune fusion, aucun passage en « prête ».
