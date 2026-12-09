# ADR 0083 — Cliquet de la console admin : limite = poids mesuré + 5 Ko

- Statut : accepté (décision de Will, 09/12/2026, réponse « OUI » à la recommandation de l'audit `AUDIT-CI-FILE-ATTENTE-2026-12-09`)
- Remplace, **pour le seul bucket « SOMME des page chunks de la CONSOLE ADMIN »** de la clé `size-limit` de `package.json`, la marge de moins de 1 Ko.

## Contexte

L'audit de la file d'attente CI a relevé que 6 des 16 CI rouges de l'échantillon venaient de ce cliquet : posé à la mesure + moins de 1 Ko, il se dépasse à chaque écran de console ajouté. Chaque rouge coûte un cycle de CI complet (~115 min-machine) sur une file déjà saturée. Les écrans de la console sont authentifiés et hors budget Web Vitals (ADR 0049) ; ce cliquet ne protège donc aucune mesure de performance publique.

## Décision

La limite du bucket console vaut **mesure arrondie au Ko supérieur + 5 Ko**. Mesure du 09/12/2026 : **645,77 kB** (CI Gate B, build complet) → 646 + 5 = **651 KB** (ancienne limite : 647 KB, relevée par #3417). La même marge de 5 Ko s'applique déjà à l'espace apporteur (ADR 0079).

**Console seulement.** Les cliquets des pages publiques (265 KB), de `/appel` et des autres buckets ne changent pas.

## Conséquences

- Le cliquet reste une alerte anti-croissance : il rougit encore au-delà de la marge, et la règle de relèvement datée dans le `name` continue (une ligne par relèvement, mesure à l'appui).
- À réévaluer si la somme console dépasse **700 KB** : à ce stade, la question n'est plus la marge mais le poids de la console.
- Les gardes `tests/unit/ci/size-limit-buckets.spec.ts` et `budget-public-et-admin-sont-separes.spec.ts` restent valides.

## Alternatives écartées

- **Garder une marge de moins de 1 Ko** : cause des rouges constatés, coût de CI disproportionné.
- **Retirer le cliquet** : supprimerait toute alerte de croissance de la console.
- **Étendre la marge aux pages publiques ou à `/appel`** : ces budgets comptent pour les Web Vitals ; hors décision.
