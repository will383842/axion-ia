BON AVEC RÉSERVES

# Relecture groupée de la PR #4092 (exactitude des règles de commission)

- Tête relue : `42c38a094f3c6b12be429c22391f76f658db3b8b` (base `main`, 13 fichiers, brouillon). Elle regroupe #4092, #4108 et #4111.
- Aucune modification de la PR, aucune mise « prête ». Angle : exactitude seulement.

## Réponses aux sept points

1. **Attribution forcée d'une entreprise du même SIREN que l'apporteur : OK.**
   La console exige la confirmation (`affectation-forcee.ts:408`), puis le passage quotidien refuse la commission (`passage-quotidien.ts:1856`, contrôle posé avant le calcul, relu juste avant l'écriture et relu sous verrou). L'alerte porte la clé stable `apporteur-commande-propre-entreprise-<facture>` (`:1311`) et `alerteInterne` écarte les doublons : une seule alerte par commande, même si chaque passage repasse par là.
2. **Console prioritaire, « aucune » définitif : OK.** Les deux branches lisent la décision avant tout contrôle (`:1759`, `:1776`). Une décision « aucune » n'est jamais relevée. Même une attribution décidée en console passe par le contrôle « même entreprise » (point 1).
3. **SIREN vides ou invalides jamais égaux : OK** (`sirenNet` `:1281`, `memeEntrepriseQueLApporteur` `:1291`, `recouperApporteur` côté console).
4. **Commission déjà née jamais touchée : OK.** Les contrôles sont sous `!deja.has(...)` et la branche `dejaUneCommission` ne contrôle rien.
5. **Client sans SIREN, commande soldée avant le 2026-12-19 : OK.** La constante vaut `2026-12-18T23:00:00Z`, soit minuit à Paris (`:191`). Une date de paiement absente compte comme antérieure, et `some` sur les factures de la commande est prudent. La commande passe « à attribuer », jamais en commission automatique.
6. **Part du parrain : OK.** Pas de part si le filleul est bloqué (le `continue` précède) ni si le SIREN du parrain est celui de la commande. Le parrain d'une commission du filleul déjà née reste traité normalement.
7. **Fusion de main : rien de perdu.** Les 13 fichiers de la tête sont identiques à `41176591` pour le passage et `regles.ts`, et à `751f63ae` pour l'attribution forcée (console, actions, cœur et tests). La tête `4f5104cd01` (avant la fusion de main) n'a aucune différence sur ces fichiers.

## Réserves (aucune ne bloque)

- **R1 (tests)** : retirer `|| d.aucune` en `passage-quotidien.ts:1776` ou `:1759` laisse les 152 tests verts. C'est sans effet aujourd'hui, car « aucune » force `presentationId` à `null` (`etablissement-presentation.ts:404`), donc `choisie` est vide. Défense en profondeur non verrouillée. Correctif : un test avec `aucune: true` ET `presentationId: "P1"` doit rendre 0 commission.
- **R2 (cohérence)** : la console reconnaît un SIREN à 9 chiffres sans clé de contrôle, ou tiré d'un SIRET (`sirenNormalise`). Le passage exige 9 chiffres valides (`sirenNet`). Un SIREN faux mais identique des deux côtés demande donc la confirmation en console, puis ne bloque pas la commission. C'est du côté prudent pour « invalide jamais égal », et sans effet sur de vrais SIREN. Correctif possible : une seule fonction partagée, ou une phrase dans la décision.
- **R3 (message)** : `relancerAAttribuer` (`:1142`) recalcule le motif « soldée avant le 19/12/2026 » (client sans SIREN et paiement antérieur) sans SIRET invalide ni les autres motifs. Une ligne ouverte pour un autre motif sur un client sans SIREN peut recevoir ce libellé. Texte seulement, aucune écriture.
- **R4 (mineur)** : si tous les candidats sont « propres », aucune ligne n'est ouverte. Si seulement certains le sont, la ligne s'ouvre. Un choix de la console sur un candidat propre est ensuite refusé avec l'alerte et la ligne reste ouverte. Cohérent avec le point 1, mais sans issue visible.

## Tests lancés (résultats réels)

- `tsc --noEmit` sur le dépôt : 0 erreur.
- `vitest run` sur les 8 fichiers de test touchés : **261 passés / 261**.
- Mutations (une à la fois, annulées ensuite, arbre propre) :
  - M1 contrôle « même entreprise » désactivé (`:1856`) : 2 tests rouges (bon).
  - M2 `|| d.aucune` retiré (`:1776`) : 152 verts, mutant survivant (voir R1).
  - M2b `|| d.aucune` retiré (`:1759`) : 152 verts, mutant survivant (voir R1).
  - M3 garde « apporteur sans SIREN valide » retirée dans `memeEntrepriseQueLApporteur` (deux vides égaux) : 1 test rouge (bon).
  - M4 clé de contrôle retirée dans `sirenNet` : 1 test rouge (bon).
  - M5 date de solde absente non traitée comme antérieure : 1 test rouge (bon).
  - M6 branche « commission déjà née » désactivée : 3 tests rouges (bon).
- Non rejoués : la suite `tests/unit/ci` entière, prettier et eslint (relecture seule, la CI fait foi).
