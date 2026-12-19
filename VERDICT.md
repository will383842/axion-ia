BON

# Contre-relecture Opus n° 5 de la PR #4088 « Contrôles de cohérence des demandes »

- Tête relue : `7780868e7ad7ca0cfc583325eec89da1163ada58`. Delta relu : le seul commit `7780868e` sur `5fe04dbe` (verdict précédent `verdict/4088-opus-4`, À CORRIGER, constats 1 et 2 et remarque M7).
- Je n'ai rien modifié dans la PR. Arbre remis propre après les mutations.
- Choix assumé, non rediscuté : une panne du calcul laisse passer la déclaration et prévient l'équipe.

## Constats du verdict précédent

| Constat | État | Où |
| --- | --- | --- |
| 1. Fil d'événements attaché à la trace `meme-siren` | **Levé** : le processeur retire `request`, `user` et `breadcrumbs` ; l'événement simulé porte désormais un fil d'événements et le test vérifie son absence. N1 tuée. | `src/lib/observability/emettre-sans-contexte.ts:14-20` ; `coherence-demande.spec.ts:9-22`, test « meme-siren … ni fil d'Ariane » |
| 2. `captureException` de la panne non isolé | **Levé** : les deux traces passent par le même utilitaire `emettreSansContexte` (scope isolé, `setUser(null)`, processeur). Tests sur les arguments (étiquette seule, aucun numéro) et sur l'événement final. Ancienne M6 (numéro ajouté) : tuée (N8) ; émission directe hors utilitaire : tuée (N10). | `presentations.ts:326-329` ; `coherence-demande.spec.ts` tests « panne du calcul » |
| Remarque M7. Panne de la remontée non testée | **Levée** : test « panne du calcul et panne de la remontée : la déclaration passe quand même ». Retrait du `try` : tuée (N7, 6 rouges). | `emettre-sans-contexte.ts:12,23-25` |

## Vérifications demandées

| Règle | État |
| --- | --- |
| Aucune requête, utilisateur ni fil d'événements dans les deux traces | OK. Vérifié dans `@sentry/core` 10.78.1 (`utils/prepareEvent.js:41-47`) : les données du scope (fil d'événements compris) sont appliquées à l'événement AVANT les processeurs, et les processeurs du scope tournent APRÈS ceux du client (intégrations qui ajoutent la requête). La suppression est donc effective sur l'événement envoyé. |
| Une panne de la trace ne change jamais le refus | OK : la décision est calculée avant toute trace, l'utilitaire ne lève jamais (N7 tuée, 6 rouges dont le refus). |
| Une panne de la trace ne change jamais la déclaration | OK : `return false` après la trace de panne, test de double panne (N9 tuée). |
| Aucun numéro dans les traces | OK : code seul en message et en étiquette ; `recouperApporteur` ne lève aucune erreur explicite (pas de numéro dans un message d'exception). |

## Remarque (non bloquante)

- **Mutation N6 survit** : appeler `emettre(Sentry)` APRÈS la sortie de `withScope` (donc hors du scope isolé) laisse les 330 tests verts. En réel, cette mutation ferait partir l'événement sans le processeur. Le code actuel est juste ; c'est le simulacre qui ne modélise pas la sortie du scope (`scope.processeurs` reste rempli après `withScope`). **Correctif possible** : vider `scope.processeurs` à la sortie de `withScope` dans le simulacre.

## Résultats bruts

- `prisma generate` puis `tsc --noEmit -p .` (`NODE_OPTIONS=--max-old-space-size=13000`) : **rc=0, 0 erreur**.
- `vitest related --run presentations.ts emettre-sans-contexte.ts` : **82 fichiers, 935 tests verts**.
- Mutations (`coherence-demande.spec.ts`, `refus-meme-entreprise.spec.ts`, `src/server/equipe/demandes` : 330 tests, 1 à faire) :

| # | Mutation | Résultat |
| --- | --- | --- |
| N1 | `delete evenement.breadcrumbs` retiré | tuée (2 rouges) |
| N2 | `delete evenement.request` retiré | tuée (2 rouges) |
| N3 | `delete evenement.user` retiré | tuée (2 rouges) |
| N4 | `scope.setUser(null)` retiré | tuée (2 rouges) |
| N5 | processeur retiré | tuée (2 rouges) |
| N6 | émission hors du scope isolé | **survit** (remarque) |
| N7 | `try` retiré de l'utilitaire | tuée (6 rouges) |
| N8 | numéro ajouté dans `captureException` | tuée (1 rouge) |
| N9 | panne du calcul = refus | tuée (3 rouges) |
| N10 | `captureException` direct, sans l'utilitaire | tuée (2 rouges) |

## Conclusion

Les constats 1 et 2 et la remarque M7 sont levés, chacun figé par un test qui tue sa mutation. Une seule faiblesse de simulacre, sans effet sur le code relu.
