BON AVEC RÉSERVES

# Contre-relecture Opus n° 3 de la PR #4092 « Commissions : mêmes contrôles à la validation et au paiement » (argent)

- Tête relue : `7a696cf55089bffea6257a5ce80ac7a3b7df1cb1`. Delta relu depuis `675fc5bd` (verdict précédent `verdict/4092-opus-2`, BON AVEC RÉSERVES R1 à R4).
- Je n'ai rien modifié dans la PR. Données d'essai fictives. Arbre remis propre après les essais et mutations.

## Règles d'argent : aucun défaut trouvé

| Règle | État à cette tête |
| --- | --- |
| Décision de la console toujours prioritaire | Tenu : la décision est lue avant toute autre branche, y compris le nouveau motif « SIRET du devis invalide » ; essai « devis invalide puis apporteur choisi » : une commission, une seule fois sur deux passages |
| En cas de doute : à attribuer avec tous les candidats admissibles | Tenu pour le motif ; réserve R2 sur la liste quand le SIRET du devis est faux |
| Verrou avant lectures, Read Committed | Inchangé par ce commit (transaction non touchée) |
| Client sans SIREN, soldée avant le 2026-12-19 : jamais de commission automatique | Tenu ; un SIRET de devis faux part aussi à attribuer, sans commission automatique |
| Une commission déjà née n'est jamais touchée | Tenu : la branche « commission déjà née » reste avant le nouveau motif |
| Au plus une commission par commande | Inchangé |

## Réserves du verdict précédent

- **R1 (SIRET du devis invalide)** : levée pour un SIRET de 14 chiffres à clé fausse : plus de repli sur la fiche, motif et message dédiés, aucune commission automatique (`passage-quotidien.ts:1580-1594`, `:1706-1710`). Voir R3 pour un reste.
- **R2 (libellé des relances)** : traitée, mais par une approximation (voir R1 ci-dessous).
- **R3 (candidats en console)** : levée dans le cas ordinaire (autre établissement, établissement exclu : filtrés, deux tests). Voir R2 ci-dessous pour le cas du SIRET faux.
- **R4 (acompte avant, solde après)** : choix prudent écrit en commentaire (`:1615-1616`). Levée.

## Réserves nouvelles

### R1. Le libellé des relances se décide par la date de paiement, pas par le motif de la ligne (faible, interne, sans argent)

- **Où** : `src/features/apporteurs-reseau/passage-quotidien.ts:1138-1142`.
- **Effet** : toute ligne à attribuer dont la facture clé est payée avant le 2026-12-19 (ou sans date de paiement) reçoit « ligne ouverte car la commande a été soldée avant le … », quel que soit le motif réel (devis, société première, devis illisible, SIRET du devis invalide, client AVEC SIREN). Toutes les lignes en attente aujourd'hui sont dans ce cas. Le texte est alors faux et la référence au délai contractuel de 15 jours disparaît pour elles. Le motif n'est pas stocké sur la ligne, d'où l'approximation.
- **Correctif** : stocker le motif à l'ouverture (ou le recalculer : client sans SIREN ET solde antérieur), et un test « ligne ouverte pour le devis, payée avant la date » qui garde le libellé du contrat.

### R2. SIRET du devis faux : la liste de la console filtre les établissements avec ce SIRET faux (moyenne, sans argent automatique)

- **Où** : `passage-quotidien.ts:1636-1642` (`tousLesCandidats`), avec `siret` issu de `siretDeLaCommande`, qui rend le SIRET du devis même à clé fausse.
- **Essai** (ajouté puis retiré) : présentation entreprise P1 + présentation Q1 limitée à l'établissement du SIRET de la fiche client, SIRET du devis à clé fausse : la ligne ouverte porte `["P1"]` seulement. Q1 est écartée parce que son SIRET ne vaut pas le SIRET faux. Or c'est précisément un cas de doute : l'établissement qui commande est inconnu.
- **Correctif** : quand `devisInvalide`, ne pas filtrer par établissement (tous les candidats du SIREN qui couvrent la commande), ou filtrer avec le SIRET valide de la fiche. Un test.

### R3. SIRET du devis d'une longueur fausse : repli silencieux sur la fiche (faible, théorique)

- **Où** : `passage-quotidien.ts:1582` et `etablissement-presentation.ts:40-43` (`siretNet` rend `null` hors 14 chiffres, donc `siretDeLaCommande` passe à la fiche).
- **Essai** : devis à 13 chiffres, fiche client valide, solde après la date : une commission automatique, sans alerte. Le nouveau message affirme pourtant qu'un SIRET du devis n'est « pas remplacé par un autre SIRET sans votre accord ».
- **Portée** : le seul écrivain (`actions-etablissement.ts:139-141`) exige 14 chiffres et la clé ; seule une écriture hors application y mène. Correctif : traiter toute valeur non vide non valable comme `devisInvalide`.

## Preuves

- `tsc --noEmit` sur tout le dépôt, après `prisma generate` : **0 erreur**.
- Vitest, 3 fichiers de la PR : **130 tests verts**. Dossier `src/features/apporteurs-reseau` entier : **525 fichiers, 6 785 tests verts** (3 sautés, 6 à faire).
- Mutations sur `passage-quotidien.ts` :

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | SIRET du devis faux : plus d'ouverture (commission automatique) | tuée (2 rouges) |
| M2 | SIRET du devis faux jamais détecté | tuée (2 rouges) |
| M3 | filtre « établissement exclu » retiré | tuée (1 rouge) |
| M4 | filtre « autre établissement » retiré | tuée (1 rouge) |
| M5 | libellé « date fixe » des relances jamais choisi | tuée (1 rouge) |
| M6 | motif « devis faux » placé avant « commission déjà née » | survit ; probablement sans effet (rien n'est ouvert si aucune commission ne naîtrait), mais non éprouvé par un test |
| M7 | règle de la date fixe réappliquée quand le devis est faux | survit, équivalente (le motif « devis faux » passe avant) |

## Conclusion

Aucun défaut d'argent : aucune commission indue ni perdue en automatique dans le delta. Les trois réserves portent sur l'exactitude d'un libellé interne et sur la complétude de la liste proposée à la console dans un cas rare. À traiter dans cette PR ou la suivante.
