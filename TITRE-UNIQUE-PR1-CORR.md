# Correction PR-1 #4309 (feat/titre-unique-21-types) — consigne de la Tour, 21/12

Même branche, PR reste en BROUILLON. Ne pas passer prête, ne pas fusionner.

1. Corriger les erreurs `pnpm tsc --noEmit` introduites par la PR :
   - src/server/content-gen/chaine/branchement/adaptateurs.ts:252 environ ;
   - src/server/content-gen/porte-qualite/observation.ts:70 environ ;
   - les erreurs exactOptionalPropertyTypes dans shared/titre-unique.ts, generators/blog-article.ts et tout autre fichier touché par la PR (ne pas passer `undefined` à une propriété optionnelle : omettre la clé, ou typer `?: T | undefined` seulement si c'est déjà l'usage du fichier).
   Lancer `pnpm tsc --noEmit -p .` et vérifier qu'il ne reste AUCUNE erreur dans les fichiers de la PR (`gh pr diff 4309 --name-only`).
2. Dans `contextePlanDepuisSujet` (chaine/branchement/adaptateurs.ts) : passer `metaTitreImpose: sujet.metaTitre` quand `sujet.metaTitre` est présent (omis sinon), et le faire suivre jusqu'au stratège pour que le metaTitre du CSV soit repris tel quel (contrôlé par titre-unique, jamais coupé). Test dans adaptateurs.test.ts : avec metaTitre → champ présent ; sans → absent. Si le champ n'existe pas encore dans ContextePlan365, l'ajouter (`readonly metaTitreImpose?: string`).
3. Tests ciblés seulement (vitest sur les fichiers touchés), pas la suite complète. Commit, push, puis commentaire court sur #4309 : ce qui a été corrigé, sortie tsc des fichiers de la PR.
