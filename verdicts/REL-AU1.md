À CORRIGER

# Relecture AU1 — `claude/au1-textes-apporteurs` (PR #4528, commit 8d614788) contre `origin/main`

Les textes modifiés sont justes. Mais deux tests existants attendent encore les anciens textes : Gate A (couverture) sera rouge dès le passage en « prête ». Deux lignes de test à changer, le reste est secondaire.

## Problèmes bloquants

1. `src/features/apporteurs-reseau/__tests__/annule-par-axion-vaut-tenu.spec.ts:72` : attend « Rendez-vous annulé par Axion IA, réputé tenu (art. 3.2) ». Le motif est devenu « … Axion-IA.com, réputé tenu (art. 3.2) » (`annulations-rendez-vous.ts:35`).
   Correction : mettre le nouveau texte dans le test (en dur, pas la constante importée, pour que le test garde le texte).
2. `src/features/apporteurs-reseau/__tests__/prise-en-charge-actions-console.spec.ts:405` : attend « Entreprise prise en charge par Axion IA pour 60 jours. ».
   Correction : « Entreprise prise en charge par Axion-IA.com pour 60 jours. ».

## Points secondaires

3. Nom de marque corrigé à moitié : les messages disent « Axion-IA.com », les écrans et messages voisins disent encore « Axion IA » (antérieur à la PR, mais désormais incohérent sur le même écran). À corriger ensemble, car les messages citent l'intitulé exact de l'option :
   - `src/features/apporteurs-reseau/validation-rendez-vous.ts:127` et `:149` ;
   - `src/components/admin/apporteurs/entreprises/ValidationRendezVous.tsx:70, 71, 133, 207, 211, 236` ;
   - `src/components/admin/apporteurs/entreprises/AnnulationRendezVous.tsx:45`, `PriseEnChargeSociete.tsx:85` ;
   - `src/app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/page.tsx:598` et `file-attente/page.tsx:57`.
   Ajouter `validation-rendez-vous.ts` et ces écrans à la liste `FICHIERS` de `textes-console-axion-ia-com.spec.ts`.
4. Visible par l'apporteur dans son espace : `src/app/apporteur/dossier/[id]/[jeton]/textes.ts:16`, « Votre espace apporteur Axion IA ». Correction : « Axion-IA.com », avec son test `dossier-public-client.spec.tsx:328`.
5. `src/lib/equipe/libelle-role.ts`, fonction `libelleRoleAccorde` : les deux dernières branches rendent la même valeur. Correction : `return f.accord === "f" ? "Collaboratrice" : "Collaborateur";`. Le commentaire au-dessus (« accord neutre : les deux formes ») est devenu faux : écrire « accord neutre : Collaborateur ».
6. `src/components/equipe/hub-maquette/__tests__/carte-hub-zoom.spec.tsx:73` : `toContain("Collaborateur")` ne vérifie presque plus rien de la forme exacte. Correction : `toContain("Collaborateur,")`, comme la ligne du dessus, si une virgule suit ; sinon ajouter `not.toContain("Collaboratrice")`. Ajouter aussi le cas `accord: "n"` dans `src/lib/equipe/__tests__/audit-l11-equipe.spec.ts:90-91`.
7. À trancher (non exigé) : sur le hub, pour un accord inconnu, le compteur et l'intertitre disent encore « collaboratrice ou collaborateur » (`src/lib/equipe/accords-hub.ts:19` et `intertitreCategorie`, tests `ecarts-recette.spec.ts:151` et `:168`), alors que la petite fiche dit « Collaborateur ». Si la règle vaut partout, les aligner ; les phrases qui s'adressent aux deux (légende, pied de page, espace apporteur) peuvent rester.
8. E-mails ajoutés ou modifiés : `candidature-reponse.tsx:71` signe « Axion-IA.com » seul, alors que `submission-reply.tsx:112` signe « Axion-IA.com, start-up française » en citant la charte. À confirmer ou aligner ; le nouveau test fige la version courte.

## Vérifié, rien à signaler

- Survol de la carte : « Collaboratrice » ou « Collaborateur », jamais « apporteur » (tests de `carte-france` verts). Le mot « apporteur » reste sur les pages de recrutement, où il désigne le statut proposé.
- Le diff n'ajoute ni « Aucun gain garanti », ni ancien slogan (seulement des tests qui les refusent), ni « département 85 », ni nom de famille.
- Non touchés : `src/components/carte-france/**`, pied de page, `FicheWilliams.tsx`, blog, `HeroCollaborateur.tsx`. Aucun snapshot à mettre à jour.
- Le motif d'annulation n'est comparé nulle part dans le code : les lignes déjà enregistrées avec l'ancien texte ne posent pas de problème.

## Tests joués

- `pnpm install --frozen-lockfile` : OK.
- `vitest run` sur apporteurs-reseau, équipe (composants, lib, pages), e-mails, console apporteurs, llms : 1070 fichiers, 18236 passés, **2 échecs** (points 1 et 2). Rejoués seuls : mêmes 2 échecs, dus aux textes changés.
- `vitest run` sur `src/components/carte-france` (49) et `src/features/admin-job-applications` (241) : tout passe.
- `eslint` et `prettier --check` sur les 10 fichiers touchés : OK.
- `tsc --noEmit -p .` (NODE_OPTIONS=--max-old-space-size=12288) : OK.
- Non joués : E2E, rendu dans un navigateur, build. La CI complète n'a pas tourné (PR en brouillon).
