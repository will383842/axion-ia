BON AVEC RÉSERVES

# Verdict Sonnet · PR #4091, commit `180809ee`

**Commit relu : `180809ee07`** (« un seul jour d'émission par pièce, refus qui dit quoi faire »), au-dessus de la tête `f012d3fe91` relue plus tôt. Réserves de départ : celles de `origin/verdict/4091-sonnet` (`origin/verdict/4091` n'existe pas), avec, pour mémoire, la R2 de `verdict/4091-opus`.

## Contrôles lancés

`vitest` sur `tva-figee-par-piece.spec.ts` : 20 tests verts.

## Les trois réserves de départ : lesquelles restent ouvertes

| Réserve (verdict Sonnet) | État | Preuve |
| --- | --- | --- |
| 1. Le point 3 (mise en attente d'une fiche incomplète) n'est couvert par aucun test | **FERMÉE** | Nouveau test « mise en attente d'une fiche incomplète : le régime lu est celui du jour, jamais `fiche.regimeTva` ». Mutation (retour à `fiche.regimeTva`) : 1 test rouge ✔ |
| 2. `figerPiecesManquantes` écrit avant les derniers refus (montant changé, compte, recalcul) | **OUVERTE** | `marquerVerse` appelle toujours le rattrapage avant les contrôles ; le commit ne touche pas cet ordre. Idempotent et sans montant, donc sans risque d'argent ; le texte « rien n'est confirmé » reste vrai pour les commissions seulement. |
| 3. Une panne de la table lève au lieu de refuser proprement | **OUVERTE** | L'appel n'est pas encadré ; une erreur de base remonte en exception de l'action console. Aucun changement dans le commit. |

Réserve R2 d'Opus (deux définitions du jour d'émission) : **FERMÉE** par ce commit (voir ci-dessous). Sa R4 (refus sans voie de réparation) : **FERMÉE** pour le texte (voir ci-dessous).

## Ce que fait le commit, vérifié

- **Une seule définition du jour d'émission** : `dateEmissionDeLaPiece` (`tva-pieces.ts`) = minimum des `autofactureEmiseAt` connus, repli sur le plus ancien `majAt` seulement si aucune ligne n'en a ; indépendante de l'ordre des lignes. Utilisée par le rattrapage (`figerPiecesManquantes`, pour factures et avoirs) et par la liste à virer (`lireVirementsAFaire`). Plus de « première ligne rencontrée ».
- **Message de refus** : « Complétez le régime de TVA de l'apporteur, puis recommencez. » Exact : le refus ne se produit que lorsqu'aucun régime ne peut être établi pour la pièce (fiche sans régime et aucun changement daté) ; l'écran `ChangerRegimeTva` existe côté console. Aucune donnée personnelle ni montant dans le texte.
- Une pièce déjà figée n'est jamais réécrite : test ajouté.

## Mutations (une à la fois, remises ensuite ; arbre propre)

| Mutation | Résultat |
| --- | --- |
| M1 : liste à virer sans la définition commune | 1 rouge ✔ |
| M2 : maximum au lieu du minimum | 1 rouge ✔ |
| M3 : point 3 relu sur `fiche.regimeTva` | 1 rouge ✔ |
| M4 : refus « régime illisible » retiré | 1 rouge ✔ |
| M5 : rattrapage revenu à « première ligne » | 1 rouge ✔ |

## Nouvelle réserve

4. **[RÉSERVE, étroite]** La liste à virer calcule le jour d'émission sur les lignes qu'elle a lues (`statut due` hors litige, ou `reprise` non versée, `montantCents` non nul), le rattrapage sur **toutes** les lignes portant le numéro. Si une pièce a des lignes hors de la liste (suspendue, déjà versée) ET que les `autofactureEmiseAt` y diffèrent ou manquent, les deux jours peuvent encore différer. En pratique les lignes d'une même pièce sont datées ensemble ; seul un ancien lot sans date le permettrait, avec un échec sûr (refus « le montant a changé », jamais un mauvais versement). Un test avec une ligne suspendue plus ancienne le dirait.

## Recommandation

Fusionnable. Réserves 2 et 3 restent à traiter (peuvent l'être à part) ; la 4 est un test de plus.
