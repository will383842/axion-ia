À CORRIGER (deux points petits, même correctif)

# Contre-relecture Opus n° 4 de la PR #4088 « Contrôles de cohérence des demandes »

- Tête relue : `5fe04dbe341c393adf676f63e0d83cb15a5d2c7a` (delta relu : le seul commit `5fe04dbe` sur `043ea805`, verdict précédent `verdict/4088-opus-3`).
- Je n'ai rien modifié dans la PR. Arbre remis propre après les mutations.
- Choix assumé non rediscuté : une panne du calcul laisse passer la déclaration et prévient l'équipe.

## Constats de `verdict/4088-opus-3`

| Constat | État | Où |
| --- | --- | --- |
| 1. Panne du calcul non figée par un test | **Levé.** Test « panne du calcul : la déclaration passe et l'erreur est remontée » ; choix écrit dans l'en-tête. Mutation M1 tuée. | `presentations.ts:311-313`, `:326-333` ; `coherence-demande.spec.ts:137-142` |
| 2. Requête de la console attachée au message `info` | **Levé pour le message `info`.** `withScope` + `setUser(null)` + processeur qui retire `request` et `user` ; test sur l'événement final. M3, M4, M5, M9 tuées. | `presentations.ts:335-347` ; `coherence-demande.spec.ts:144-151` |

## Vérifications demandées

| Règle | État |
| --- | --- |
| Trace `meme-siren` sans requête ni utilisateur | OK (processeur de scope, exécuté après ceux des intégrations, avant `beforeSend`) |
| Trace `meme-siren` sans numéro | OK (code seul dans le message et l'étiquette) |
| Trace sans fil d'événements personnel | **NON** : constat 1 |
| `captureException` sans requête, utilisateur, numéro ni fil d'événements | **NON** : constat 2 |
| Panne de la trace ne lève jamais le refus | OK (`try` autour de `withScope`, `presentations.ts:334-350` ; M8 tuée, 5 rouges) |

## Constats

### 1. Le fil d'événements (breadcrumbs) part avec la trace `meme-siren` (à corriger, faible)

- **Où** : `src/features/apporteurs-reseau/presentations.ts:338-342`. Le processeur retire `request` et `user`, pas `breadcrumbs`.
- **Pourquoi** : les intégrations par défaut du SDK serveur (console, appels HTTP sortants) restent actives (`src/lib/observability/sentry-options.ts`, aucune option qui les coupe). Le fil de la requête en cours est attaché à l'événement. `piiScrubBeforeSend` (`sentry-pii-scrub.ts:289-301`) masque e-mails et téléphones dans ce fil, pas les noms ni les numéros d'établissement.
- **Test** : `coherence-demande.spec.ts:144-151` ne vérifie pas `breadcrumbs` ; l'événement simulé (l. 21-25) n'en porte pas.
- **Correctif** : `delete evenement.breadcrumbs` dans le même processeur (ou `scope.clearBreadcrumbs()`), et un fil d'événements dans l'événement simulé du test.

### 2. `captureException` de la panne du calcul n'est pas isolé (à corriger, faible)

- **Où** : `presentations.ts:327-328`. Appel direct, hors du `withScope` : la requête (saisie de rattrapage de la console comprise), l'utilisateur éventuel et le fil d'événements y sont attachés, exactement ce que le constat 2 précédent a corrigé pour le message `info`. L'en-tête (l. 312) affirme « sans donnée de personne » : ce n'est vrai que des arguments.
- **Preuve** : mutation M6 (ajout du numéro d'établissement dans `extra` de `captureException`) : **survit**, 328 tests verts. Le test ne vérifie que le nombre d'appels, ni les arguments ni l'événement final.
- **Portée réelle** : `recouperApporteur` est un module pur sur des chaînes ; une levée y est très improbable. Le défaut est donc peu atteignable, mais il est sur un chemin documenté comme sûr.
- **Correctif** : un seul utilitaire « émettre sans contexte » (scope isolé retirant `request`, `user`, `breadcrumbs`) utilisé par les deux traces ; un test sur l'événement final de `captureException` et sur ses arguments.

### Remarque (non bloquante)

- Mutation M7 (retrait du `try` autour de `captureException`) : survit. Une panne de la remontée dans ce chemin ferait lever `estEntrepriseDeLApporteur` au lieu de laisser passer. Le code est juste ; seul le test manque (faire lever `captureException` dans le test de panne).

## Preuves

- `prisma generate` puis `tsc --noEmit` sur tout le dépôt (`NODE_OPTIONS=--max-old-space-size=13000`) : **0 erreur**.
- `vitest related --run src/features/apporteurs-reseau/presentations.ts` : **82 fichiers, 933 tests verts**.
- Mutations (`coherence-demande.spec.ts`, `refus-meme-entreprise.spec.ts`, `src/server/equipe/demandes`, 329 tests) :

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | panne du calcul : `return true` au lieu de `return false` | tuée (1 rouge) |
| M2 | `captureException` retiré | tuée (1 rouge) |
| M3 | `delete evenement.request` retiré | tuée (1 rouge) |
| M4 | `delete evenement.user` retiré | tuée (1 rouge) |
| M5 | `scope.setUser(null)` retiré | tuée (1 rouge) |
| M6 | numéro ajouté dans `captureException` | **survit** (constat 2) |
| M7 | `try` retiré autour de `captureException` | **survit** (remarque) |
| M8 | panne de la trace : refus annulé | tuée (5 rouges) |
| M9 | le processeur remet une requête avec un numéro | tuée (1 rouge) |

- Arbre propre après mutations (`git status` vide), tests de nouveau verts.

## Pour passer à BON

Constats 1 et 2 : un utilitaire commun, une ligne `breadcrumbs`, deux assertions de test. La remarque est souhaitable.
