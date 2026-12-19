# Verdict : notice des demandes (PR 4196, branche `claude/notice-demandes-appel`)

Tête relue : `aa433b7f98bbe25d5571705da9c72d50a977d67e`. Avis : **BON AVEC RÉSERVES** (une phrase imposée est contredite par le code, voir « Écarts »). PR laissée en brouillon, rien de fusionné, aucun interrupteur modifié.

## Tests réellement lancés

- Vitest sur `src/content`, `src/components/forms`, `src/components/equipe`, `src/app/[locale]/equipe`, `src/lib/email/templates`, `src/features/apporteurs-reseau` : 858 fichiers verts, 3 rouges sur d'anciennes phrases (e-mail et le mot « commission », test L4a, case de rappel masculin). Les 3 ont été corrigés ; relance des 3 fichiers : 23 tests verts.
- `tests/unit/ci` en entier, sur la tête : 246 fichiers verts, 1 sauté, 2256 tests verts.
- `tsc --noEmit` sans erreur (relancé par le crochet de commit) ; ESLint et Prettier des fichiers touchés verts.
- Garde « les deux cases de rappel divergent » (`src/components/forms/__tests__/cases-de-rappel-identiques.spec.ts`) : retirée une fois (« rappelé(e) » devenu « rappelé » dans `FormulaireEcrireA.tsx`), le test a rougi, puis remise.
- NON lancés : `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` (aucun fichier concerné touché).

## Chaque phrase finale et le code qui la prouve

1. « Avant de la prendre, il connaît seulement le nom de votre entreprise tel que vous l'avez écrit et, quand nous les connaissons, son secteur, sa tranche d'effectif, son département et votre besoin. » (FR + EN). Secteur, effectif, département « quand connus » : `origin/claude/appel-assemblage:src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/construire-appel.ts` (`faitsDepuisEntreprise`, `null` si inconnu) et `.../demandes/lecture.ts` (`lireFaitsAppel`). Nom de l'entreprise : `src/server/equipe/demandes/emails-garde.ts` (champ `entreprise`). **« votre besoin » est CONTREDIT** : `construire-appel.ts:203` : « Le besoin du client n'est jamais montré avant la prise : toujours `null` ». Posé mot pour mot comme demandé, non corrigé.
2. « ainsi que le nom et la ville de votre entreprise » (à la prise) : `lecture.ts` (~l. 395-400 : `entreprise`, `ville`, `message` visibles après la prise ; plus de SIRET). Réserve : la ville lue est `d.ville` de la demande ; si c'est la ville de la personne, « de votre entreprise » est approximatif.
3. « Ils peuvent aussi être informés du nom et de la ville de votre entreprise. », placée juste après « sans vos coordonnées. » (cohérent) : `src/server/equipe/demandes/informer.ts` (champs `entreprise`, `ville`) et `decision.ts` (motifs `sans_coordonnees_*`).
4. Cinq ans « à compter du dernier versement de commission relatif à votre entreprise ou, à défaut, de la fin de la réservation ou de l'attribution de votre entreprise à l'apporteur ou, si aucune n'est née, de l'enregistrement de sa déclaration » : **article 7.2** du contrat 2.11, `origin/claude/contrat-2-11-corrections:src/features/apporteurs-reseau/contrat-v2-11.ts` (substitution de « dans la limite de cinq ans après la fin du contrat »). Seul écart de forme : « l'entreprise concernée » du contrat devient « votre entreprise » (la rubrique s'adresse à la personne).
5. `FormulaireEcrireA.tsx` : « J'accepte d'être rappelé(e) par {prénom} ou par Axion-IA.com au sujet de cette demande. », identique à `UnifiedContactForm.tsx`, jamais cochée d'avance. Autres occurrences de l'ancienne formule (« Souhaite, si possible, être rappelé par vous », `textes-demandes.ts`, `apporteur-demande-via-page.tsx`, `contact-confirmed.tsx`) : e-mails et écrans, pas des formulaires, non modifiées.
6. `entreprise-information-coordonnees.tsx` : « Conservation : trois ans à compter de leur réception ou du dernier contact venu de vous, puis mise à l'écart : … conservées seulement le temps nécessaire à la preuve de la rémunération de la personne qui nous a présenté votre entreprise. » Même règle que la rubrique et le contrat 2.11. Rien d'autre changé dans l'e-mail.

## Écarts restants

- **À trancher avant fusion** : la phrase 1 annonce « votre besoin » alors que le code ne le montre jamais avant la prise. Soit retirer « et votre besoin », soit changer le code.
- L'e-mail ne reprend pas la limite de cinq ans : un test existant y interdit le mot « commission ».
- Ancienne formule de rappel encore présente dans les e-mails et écrans cités en 5.
