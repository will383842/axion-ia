FAIT

Tête de `claude/au17-restes` : c1f600bf92e9be87028c3fb6b9a6580c57257258

## Corrigé

1. `src/app/apporteur/dossier/[id]/[jeton]/MonCompteBancaire.tsx` (formulaire de changement, vers l. 118) : `onSubmit` + `preventDefault` ; vidé au succès seulement. IBAN et RIB restent après coupure ou refus.
2. `src/components/admin/collaborateurs/InvitationsQuestionnaire.tsx` (`executer` et `envoyer`) : formulaire vidé seulement si `r.ok`.
3. `NouvellePresentationForm.tsx` (`enregistrer`) et `ChangerRegimeTva.tsx` (`onSubmit`) : l'ancienne erreur est effacée hors transition, dès le début. Sur la TVA, l'effacement existait mais ne s'affichait qu'à la fin.
4. `CollaborateurForm.tsx` (`proposer`) : erreur précédente effacée.
5. `src/content/recrutement/tunnel-facebook.ts:56` : texte lu par le visiteur (case de consentement), écrit « Axion-IA.com ». Texte versionné, donc version passée à v4 (`lead-apporteur.ts`).

## Tests ajoutés ou mis à jour (rouges avant, verts après)

- `compte-et-lien-coupure.spec.tsx` : coupure et refus, IBAN et fichier gardés.
- `collaborateurs/__tests__/coupure-reseau.spec.tsx` : questionnaire (coupure, refus, succès) et « Proposer ».
- `apporteurs/__tests__/coupure-reseau.spec.tsx` : rattrapage et TVA.
- `le-formulaire-apporteur-ne-promet-aucun-appel.spec.tsx` et `lead-apporteur-action.spec.ts` : version v4.

## Joué

Vitest ciblé (filtre large : 1 161 fichiers verts, 1 rouge sur l'ancienne version v3, corrigé puis rejoué vert), `tsc --noEmit`, eslint, prettier, contrôles des hooks.

## Non joué

Suite Vitest complète après la dernière retouche, `next build`, poids du bundle, Playwright, CI.

## À savoir (non modifié, hors consigne)

`src/lib/commercial-application/vsl-apporteur.ts:40` porte une autre case de consentement avec « Axion-IA » seul. Elle a sa propre version : à traiter à part.
