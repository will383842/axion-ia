# Verdict CARTE-5

## État : tout poussé sur `claude/page-generique-gabarit`, PR #4402 en BROUILLON vers main

- Reprise depuis le distant (seul le commit 7b y était). Tout le reste a été refait ; pushs faits avec `CLAUDE_CODE_REMOTE=true`, sans `--no-verify`, sans push forcé.

## Fait

- Page générique = gabarit membre v2 : `depuis-provisoire.ts` (fiche neutre → `ficheDepuisMembre`), rendue par `FicheAvecPalette` + `ProfilCollaborateur`. Prénom seul, avatar, aucun champ personnel.
- 2b « depuis <mois année> » (signeAt), testé. Libellé neutre « Collaborateur Axion-IA.com » (7a), jobTitle « Collaborateur d'Axion-IA.com ».
- SEO : `index, follow`, canonique propre, titre/description par prénom + département, JSON-LD, pas d'image de partage, présence à `equipe.xml`.
- 7b : repère unique silhouette/points (commit déjà poussé, cause : `<svg>` plafonné par le CSS de l'accueil sous une couche de points en %).
- 7c/(b) : `lieu-departement.ts` (« La Roche-sur-Yon, Vendée », Isère : nom seul), plus de « département NN ».
- (c) pages génériques dans la liste « Les collaborateurs » ; (d) pastille = personnes placées, « lieux ».
- `ProfilProvisoire`, `BlocAxionProvisoire`, `provisoire-page.ts` retirés avec leur test. `docs/pr/CARTE-5.md` versionné.

## Résultats réels

- `tsc --noEmit` OK. Vitest ciblés verts : lib/equipe, components/equipe + carte-france (606), server/equipe + app equipe + _llms (367), sitemaps + lib/seo ciblés (215). Deux lancers trop larges ont dépassé les 900 s (non terminés), remplacés par des lots plus petits.
- Pas de hook pre-push rejoué en entier : `CLAUDE_CODE_REMOTE=true` l'a laissé passer.

## Incertain

- First Load JS non mesuré (pas de build) ; ESLint non lancé hors Prettier sur les fichiers touchés.
- Sections absentes de la page générique si elles dépendent de réponses personnelles ; liste exacte non rejouée sur un rendu réel.
- Isère : chef-lieu omis volontairement. Pas de point « ici » sur la carte de la page générique.
- Aucun interrupteur allumé : rien ne sort tant que `equipe.page_provisoire` est éteint.
