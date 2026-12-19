À CORRIGER (textes seulement, gravité faible)

# Contre-relecture Opus n° 2 de la PR #4093 « lecteurs du régime appel »

- Tête relue : `064d6d4511352e03abd4e717c6216a0e36b1dfb0`. Delta relu depuis `cb14b1f1` (1 commit, 15 fichiers). Verdicts précédents : `verdict/4093-opus` et `verdict/4093-sonnet` (tous deux BON AVEC RÉSERVES).
- Je n'ai rien modifié dans la PR. Arbre remis propre.

## Réserves de `verdict/4093-opus` : toutes levées

| # | Réserve | État |
| --- | --- | --- |
| 1 | L'espace de la personne ne lisait pas le régime appel | **Levée** : `lecture.ts:96-98` et `:201-205` lisent et passent `regime`, `appelPrisAt`, `appelJusquAt`, `appelEtat`, `gardeJusquAt` ; boutons « J'ai parlé / J'ai essayé » masqués pour tout régime non vide (`VueDemandes.tsx:96-98`, `VueDemandesV10.tsx:115-117`) ; `actions.ts:146` refuse « J'ai essayé » pour tout régime non vide. `garde_v3` inchangé (il était déjà masqué par `regimeOffre`). |
| 2 | Relances hors de l'ordre d'`etatRappel` | **Levée** : `relances.ts:64` sort aussi sur `rappelAxionIssue`. |
| 3 | Champ oublié dans un `select` invisible | **Levée** : `lecteurs-select-regime-appel.spec.ts` ; ma mutation qui retire `appelEtat` du `select` de l'espace rougit. |
| 4 | Condition de mise en ligne (app et worker avant le premier écrivain d'`appel_v4`) | Information, toujours vraie : à vérifier au moment de fusionner l'écrivain. |
| 5 | « Reprendre la main » sans contrôle du régime ; commentaire incomplet | **Levées** : `src/server/actions/equipe/demandes.ts:127-129`, `acces-collaborateur.ts:103`. |

## Réserves de `verdict/4093-sonnet` : deux sur trois NON levées

Le commit de correction ne touche ni `file-rappel.ts` ni `console.ts`.

1. **Non levée, faible** : `src/server/equipe/demandes/file-rappel.ts:83`. `motifAxion` rend toujours « Appel non pris » pour tout régime autre que `garde_v3`, même quand `appelPrisAt` est posé (la personne a pris l'appel mais ne l'a pas fait). La console dit au même moment « Pris par X, appel pas encore fait » (`console.ts:171`) : deux écrans de l'équipe se contredisent. Aucun test n'éprouve le cas « pris mais pas fait » : une sonde qui rend « Appel pas fait » quand `appelPrisAt` est posé laisse les 167 tests verts. Correctif : `l.appelPrisAt ? "Appel pas fait" : "Appel non pris"` pour `appel_v4`, un texte neutre pour un régime inconnu, et un test à côté de `regime-appel-lecteurs.spec.ts:167`.
2. **Non levée, faible** : `src/server/equipe/demandes/console.ts:171`. « Pris par X, appel pas encore fait » garde sa majuscule alors que les autres états du même champ sont en minuscules (« à faire », « appel fait le … », « fait le … »). Le test `regime-appel-lecteurs.spec.ts:192` fige la majuscule : à changer avec le texte.
3. **Levée par vérification** : filtre des régimes inconnus de `garde.ts:663` (`regime: { not: null, notIn: [...] }`). Essayé avec le vrai client Prisma sur un Postgres 16 local, table minimale, huit lignes (régime vide en base, `garde_v3`, `appel_v4`, chaîne vide, inconnu échu, inconnu à venir, inconnu sans échéance, inconnu déjà repris). SQL produit : `"regime" IS NOT NULL AND "regime" NOT IN (…)`. Seule la ligne inconnue échue et non reprise sort. Les valeurs nulles ne passent jamais. Remarque sans effet : un régime inconnu sans échéance n'est jamais pris par ce filet, mais `etatRappel` le laisse déjà à l'équipe.

## Preuves

- `prisma generate`, puis `tsc --noEmit` sur tout le dépôt : **0 erreur**.
- Les 12 fichiers de test de la PR : **167 tests verts**. `vitest related` sur les fichiers de code de la PR : **80 fichiers, 849 tests verts**.
- Mutations sur le delta :

| # | Mutation | Résultat |
| --- | --- | --- |
| M1 | « J'ai essayé » de nouveau accepté en `appel_v4` | tuée (2 rouges) |
| M2 | relances : issue de l'équipe ignorée | tuée (2 rouges) |
| M3 | boutons de la vue V10 rendus en régime appel | tuée (2 rouges) |
| M4 | boutons de la vue classique rendus en régime appel | tuée (2 rouges) |
| M5 | `appelEtat` retiré du `select` de l'espace | tuée (1 rouge) |
| M6 | « Reprendre la main » sans contrôle du régime | tuée (2 rouges) |
| M7 | sonde : `motifAxion` corrigé (« Appel pas fait » si pris) | 167 verts : aucun test ne fige ce cas (réserve Sonnet 1) |

## Pour passer à BON

Corriger les réserves Sonnet 1 et 2 (deux textes et un test). Rien d'autre.
