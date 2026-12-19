BON AVEC RÉSERVES

# Contre-relecture Opus n° 4 de la PR #4092 « Commissions : mêmes contrôles à la validation et au paiement » (argent)

- Tête relue : `c58f42e85779652bcfb47c192149243f609c057f`. Delta relu : le seul commit `c58f42e8` sur `7a696cf5` (verdict précédent `verdict/4092-opus-3`, BON AVEC RÉSERVES R1 à R3 ; verdict initial `verdict/4092-opus` relu pour les règles d'argent).
- Je n'ai rien modifié dans la PR. Données d'essai fictives. Arbre remis propre après chaque mutation (`git status` vide).

## Réserves du verdict précédent

| Réserve | État | Où |
| --- | --- | --- |
| R1. Libellé des relances décidé par la seule date de paiement | **Levée** : le libellé « date fixe » exige désormais client sans SIREN ET solde antérieur (ou sans date) ; test « ligne ouverte pour le devis (client AVEC SIREN), soldée avant » qui garde le libellé du contrat. Mutation M1 tuée. Reste mineur ci-dessous (O1). | `passage-quotidien.ts:1122-1146` ; `passage-commissions-controles.spec.ts` (bloc « relances ») |
| R2. Liste de la console filtrée avec un SIRET de devis faux | **Levée** : `if (!siret \|\| devisInvalide) return true;` dans `tousLesCandidats` ; test « SIRET faux sur le devis : la liste de la console ne filtre pas par établissement » (`["P1","Q1"]`). Mutation M2 tuée. | `passage-quotidien.ts:1645-1646` |
| R3. SIRET de devis de longueur fausse : repli silencieux sur la fiche | **Levée** : toute valeur non vide (espaces retirés) et non valable = `devisInvalide` ; vide ou blanc = absent. Tests « mauvaise longueur », « non numérique, client AVEC SIREN », « vide ou blanc ». Mutations M3 et M4 tuées. Deux valeurs vides ne sont jamais comparées entre elles : le vide sort par `devisSiret !== ""` avant toute comparaison. | `passage-quotidien.ts:1588-1589` |
| M6 (opus-3). Motif « devis faux » avant « commission déjà née » | **Levée** : test « commission déjà née, SIRET du devis faux : jamais touchée, rien ouvert, aucune alerte ». Mutation M5 (même inversion) tuée. | `passage-quotidien.ts:1714-1717` |

## Non-régression des règles d'argent

| Règle | État à cette tête | Preuve |
| --- | --- | --- |
| Décision de la console toujours prioritaire | Tenu : la décision est lue avant « commission déjà née », « devis invalide », « date fixe » et les contrôles | M6 (décision ignorée si devis invalide) tuée ; M7 (« aucune » non définitive) équivalente, voir plus bas |
| Doute = à attribuer avec TOUS les candidats | Tenu dans la branche principale (`tousLesCandidats`, sans filtre si devis invalide). Dans la branche `aAttribuer`, la liste vient de `attributaireDeLaCommande`, qui rend toutes les couvrantes sans filtre d'établissement | M2 tuée ; M9 survit (remarque O2) |
| Verrou avant lectures, Read Committed | Inchangé par ce commit (`:1975-1991`) | M11 (verrou retiré) tuée |
| Commission déjà née jamais touchée | Tenu, y compris avec un SIRET de devis faux | M5 tuée |
| Client sans SIREN, commande soldée avant le 2026-12-19 : jamais de commission automatique | Tenu (`sirenParSiretAncien`, inchangé) ; un devis invalide part aussi « à attribuer » | M8 tuée (4 rouges) ; M10 (devis invalide = commission automatique) tuée (5 rouges) |

## Observations (non bloquantes, sans argent)

### O1. Libellé des relances : deux cas rares restent approchés (faible, interne)

- **Où** : `passage-quotidien.ts:1141-1143` comparé à `:1627-1632` (`sirenParSiretAncien`) et `:1714-1719`.
- **Cas a** : client sans SIREN, SIRET de fiche valable, SIRET du devis invalide, soldée avant la date : la ligne est ouverte au motif « SIRET du devis invalide », la relance dit « soldée avant le … ».
- **Cas b** : acompte payé avant la date, solde (facture clé) après : le motif d'ouverture est « date fixe » (`some`), la relance lit la seule facture clé et affiche le libellé du contrat.
- **Effet** : texte interne inexact, aucune commission en jeu. **Correctif durable** : stocker le motif sur la ligne à son ouverture.

### O2. Branche `aAttribuer` : la liste complète des candidats n'est pas figée par un test (faible, antérieur à la PR)

- **Où** : `passage-quotidien.ts:1672-1676` (`candidats: qui.candidats.map((c) => c.id)`), code déjà présent sur `main`.
- **Preuve** : mutation M9 (`qui.candidats.slice(0, 1)`) : survit sur les 3 fichiers de la PR (136 tests) et sur les 24 fichiers du dossier qui touchent « à attribuer » (450 tests). Le code est juste ; seul le test manque.
- **Correctif** : un test à deux candidats couvrants sans attributaire, qui attend les deux identifiants.

### O3. Le SIRET enregistré sur la ligne quand le devis est invalide (information)

- Avec un SIRET de devis de longueur fausse, `siretDeLaCommande` rend celui de la fiche ; la ligne « à attribuer » porte donc le SIRET de la fiche (`siret` passé à `ouvrirAAttribuer`, `:1672-1675`). Aucune commission automatique n'en découle et le message dit bien « invalide » ; la console affiche toutefois un SIRET qui n'est pas celui du devis.

## Résultats bruts

- `prisma generate` puis `tsc --noEmit -p .` (`NODE_OPTIONS=--max-old-space-size=13000`) : **rc=0, 0 erreur**.
- `vitest related --run passage-quotidien.ts passage-commissions-controles.spec.ts` : **47 fichiers, 765 tests verts**.
- Mutations sur `passage-quotidien.ts` (3 fichiers de test de la PR, 136 tests) :

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | relance : condition « client sans SIREN » retirée | tuée (1 rouge) |
| M2 | `tousLesCandidats` refiltre quand le devis est invalide | tuée (1 rouge) |
| M3 | ancienne détection (14 chiffres seulement) | tuée (2 rouges) |
| M4 | valeur vide comptée invalide | tuée (28 rouges) |
| M5 | devis invalide traité avant « commission déjà née » | tuée (1 rouge) |
| M6 | décision de la console ignorée si devis invalide | tuée (1 rouge) |
| M7 | « aucune » non définitive (`\|\| d.aucune` retiré) | survit, **équivalente** : « aucune » s'écrit toujours avec `presentationId = null` (`etablissement-presentation.ts:404`), donc `choisie` est introuvable et rien ne naît. Aussi survivante sur tout le dossier (6 791 tests verts) |
| M8 | règle de la date fixe neutralisée | tuée (4 rouges) |
| M9 | branche `aAttribuer` : un seul candidat | **survit** (O2) |
| M10 | devis invalide : commission automatique | tuée (5 rouges) |
| M11 | verrou par SIREN retiré | tuée (1 rouge) |
| M12 | devis invalide : `tireDuSiret` vrai | survit, équivalente (le motif « devis invalide » passe toujours avant « date fixe ») |

## Conclusion

Les trois réserves et la remarque M6 du verdict précédent sont levées, chacune figée par un test qui tue sa mutation. Aucune régression sur les règles d'argent. Restent deux imprécisions de libellé internes et un trou de test antérieur à la PR, sans argent en jeu.
