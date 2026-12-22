# feat(equipe) : la page générique prend la mise en page de la page complète

## Pourquoi

La page d'un collaborateur contresigné qui n'a pas encore validé « Ma page » était pauvre et différente. Elle reprend maintenant exactement le gabarit de la page complète (`FicheAvecPalette` + `ProfilCollaborateur`), avec le prénom seul et un avatar à l'initiale. Rien de personnel n'est inventé.

## Ce qui change

- `src/lib/equipe/depuis-provisoire.ts` : fiche neutre construite depuis `FicheProvisoirePublique`, passée à `ficheDepuisMembre`. Mention « depuis <mois année> » issue de la contresignature (mois et année seuls).
- `page.tsx` : branche générique rendue comme un membre ; `index, follow`, canonique propre, titre et description par prénom et département, JSON-LD ProfilePage et Person (prénom seul), aucune image de partage avec photo.
- Plan du site `equipe.xml` et liste « Les collaborateurs » de `/fr/equipe` : pages génériques ajoutées (`listFichesProvisoires`), sous `equipe.page_provisoire`.
- Libellés neutres « Collaborateur Axion-IA.com » / jobTitle « Collaborateur d'Axion-IA.com ».
- Lieu : jamais « département NN » (`lieu-departement.ts` : chef-lieu et département ; Isère : département seul).
- Pastille de `/fr/equipe` : personnes placées sur la carte, « lieux ».
- Carte d'accueil : un seul cadre pour la silhouette et les points (repère unique).
- Retrait de `ProfilProvisoire`, `BlocAxionProvisoire`, `provisoire-page.ts` et de leur test.

## Garde-fous

Aucune migration, aucun interrupteur allumé : tant que `equipe.page_provisoire` est éteint, rien ne sort.

## À vérifier avant « prête »

First Load JS de `/[locale]/equipe/[slug]` (non mesuré ici : pas de build) ; `pnpm pre-pr`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01Qdj3f7vZKH3vufdjPwE4EE
