# PR-2 · le catalogue des réalisations nourrit les titres (consigne de la Tour, 21/12)

Dépôt will383842/axion-ia (PUBLIC : aucun nom de client, aucun prix, aucun chemin personnel). Lis AGENTS.md avant.

## Branche
- Crée `feat/titres-catalogue-realisations` à partir de `origin/feat/titres-2027-v2` (C23, PR #4307, pas encore fusionnée) : elle porte le CSV V2 et sa colonne `realisation_ids`.
- Ne pousse RIEN sur `feat/titres-2027-v2`. Ouvre une PR BROUILLON vers main, avec la mention « dépend de #4307, rebase --onto origin/main après sa fusion ».

## À coder
1. `scripts/contenu/titres-2027-vers-ts.mjs` : lire la colonne `realisation_ids`.
   - Format : identifiants séparés par « | », chacun de la forme `/^[A-Z]{1,3}-\d{1,3}$/`.
   - Pas de doublon, 3 au plus par ligne, sinon une erreur claire.
   - Le champ généré est `realisationIds`, omis si la colonne est vide.
   - Puis régénère le fichier TS généré avec `pnpm contenu:titres-2027`.
2. `src/server/content-gen/plan-365/types.ts` : ajouter `readonly realisationIds?: readonly string[];`.
3. `src/server/content-gen/chaine/roles/strateg-brief.ts`
   - Ajouter `ContextePlan365.situations?: string` (un bloc déjà sérialisé).
   - `blocsPlan` l'écrit en DONNÉES (`encadrerDonnees`) sous ce titre : « Situations concrètes liées au sujet : à utiliser pour nommer le gain dans le metaTitre ; jamais de chiffre inventé ».
4. `src/server/content-gen/chaine/branchement/adaptateurs.ts`, dans `contextePlanDepuisSujet`
   - Si `CONTENU_SITUATIONS_V1 === "true"` et que `sujet.realisationIds` n'est pas vide : `situations = serialiserSituations(REALISATIONS.filter(r => ids.includes(r.id)))`.
   - `serialiserSituations` et `REALISATIONS` viennent de `src/server/realisations-concretes/`.
   - Le filtre public s'applique tel quel : jamais `pourQui` ni `ligneDevis`, au plus 400 caractères par champ et 3 000 par bloc.
   - Interrupteur éteint : pas de champ.
   - Lis l'interrupteur avec la fonction déjà présente dans `src/server/content-gen/prompt-augmentation.ts` si elle est exportable ; sinon, ajoute un seul petit helper exporté au même endroit.
5. NE TOUCHE PAS à `src/server/realisations-concretes/donnees.generated.ts` : la Tour le régénère elle-même.

## Tests (ciblés seulement, jamais la suite complète)
- `plan-365/__tests__/titres-2027.spec.ts` : chaque identifiant de `realisationIds` existe dans `REALISATIONS`.
- `chaine/branchement/adaptateurs.test.ts`
  - Interrupteur à true avec des identifiants : `situations` contient le titre de la fiche, et jamais le texte de `pourQui` ni de `ligneDevis`.
  - Interrupteur éteint : pas de champ.
- Générateur blog-article, avec `CONTENU_GUIDE_CONVICTION_V1=true` et `CONTENU_SITUATIONS_V1=true` : le prompt du PLAN contient `MARQUEUR_SITUATIONS`. Sans l'interrupteur, il ne le contient pas.
- `pnpm tsc --noEmit` doit donner 0 erreur, et les tests de plan-365 et de chaine/ doivent être verts.

## Fin
- Un seul push, à la fin. La PR reste en BROUILLON, avec dans sa description : les fichiers touchés, les tests lancés, leur résultat.
- Si un identifiant du CSV n'existe pas dans `REALISATIONS`, ne l'invente pas et ne le retire pas : liste-le dans la PR.
