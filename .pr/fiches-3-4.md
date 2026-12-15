# Équipe : fiches 3 et 4

Branche de code : `feat/equipe-fiches-3-4`.

## Fiche 3, llms.txt
- `src/app/_llms/collaborateurs.ts` : la ligne du hub dit maintenant « voici l’équipe Axion-IA.com, fondée et dirigée par ${FOUNDER.fullName} : ses collaborateurs… » (Williams Jullin, via le SSOT `FOUNDER`).
- Tests figés mis à jour : `collaborateurs.spec.ts` et `equipe-vocabulaire-l11.spec.tsx`.

## Fiche 4, /fr/a-propos
- Lien « Voir toute l’équipe d’Axion-IA.com » vers `/fr/equipe` (FR seulement).
- Portrait du fondateur : alt « Portrait de Williams Jullin, fondateur d'Axion-IA.com » (nouvelle prop optionnelle `photoAlt` de `TeamGrid`, défaut inchangé pour tous les autres membres).
- Test de rendu ajouté dans `lien-apporteurs.spec.tsx`.

## Vérifications
- Vitest : 21 fichiers, 164 tests verts (a-propos, _llms, TeamGrid/sections, équipe-vocabulaire, meta-v8 alt).
- Prettier et ESLint : propres sur les fichiers touchés.
- ⚠️ `pnpm typecheck` n'a pas pu aller au bout ici (abandon mémoire, code 134, même avec 8 Go) : à confirmer par Gate A.
- `pnpm-lock.yaml` : inchangé.
