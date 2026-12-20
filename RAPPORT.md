# Logo incrusté dans la photo servie (PR 4247)

Tête de la PR : `bad67a51bd025f0111dbbdef91dd8ad9b90b589c` (branche `claude/page-apporteur-claire`).

## Fait
- `composerLogo` : logo rectangulaire officiel (fond clair, empreinte vérifiée), sur un cartouche blanc arrondi, en bas à droite, largeur du logo 28 % de la photo, marge 4 %. Plus jamais le logo rond.
- Variante `-l2` (l'ancienne `-l` n'est plus servie, mais reste purgée avec la photo). Absente du disque : composée à la volée depuis la variante sans logo, écrite de façon atomique (fichier temporaire puis renommage), puis servie. Composition impossible : repli sans logo. Dépôt d'une nouvelle photo : `-l2` composée directement.
- Route et `photo-logo.ts` : choix par l'interrupteur `equipe.logo_photo`. ETag = version de la photo, largeur, format et version du logo (`l2` ou `n`).
- Héros : calque HTML retiré (props `logoPhoto` retirées du héros, du profil et de la page ; règle de style retirée). Rien d'autre changé dans `HeroCollaborateur.tsx`.
- Remise à niveau sur main faite avant (conflits sur les textes et le contact éteint résolus en gardant main).

## Fichiers
`src/server/equipe/photo-variantes.ts`, `photo-logo.ts`, `src/app/equipe/photo/[fichier]/route.ts`, `HeroCollaborateur.tsx`, `ProfilCollaborateur.tsx`, `fiche-v4-ajouts-css.ts`, `src/app/[locale]/equipe/[slug]/page.tsx`, tests (`photo-logo-incruste.spec.ts` neuf, `logo.test.ts`, `photo-variantes.spec.ts`, `page-collaborateur-claire.spec.tsx`, `page-equipe-retrait.spec.ts`), `tests/e2e/equipe-publication.spec.ts` (noms de fichiers semés), `photo-logo-sans-incrustation.spec.ts` supprimé.

## Aperçu (photo de test 1024 × 1280)
Cartouche mesuré : 321 × 156 px, soit 31,3 % de la largeur (logo 28 % + bords du cartouche), x 662 à 982, y 1083 à 1238 : marge droite 41 px, marge basse 41 px (4 %). À 256 px de large, le logo mesure au moins 64 px.

## Tests joués (résultats réels)
- tsc : propre. Prettier, eslint, anti-hex : propres.
- Garde « jamais `logo-axion-ia.png` » : ajouter la chaîne au code l'a fait rougir, retirée ensuite.
- Vitest : `vitest related` sur les fichiers touchés (520 fichiers verts, aucun échec), puis `tests/unit/ci` en entier + structure-document + rate-limit + limites-connexion-admin + delai-interne : 256 fichiers verts, 1 sauté ; 2319 tests verts.
- Unitaires neufs : zone bas droite avec logo ≥ 25 % ; route : allumé = octets de `-l2`, composé à la volée si absent (écrit sur disque, sans fichier temporaire restant), éteint = sans logo, ETag.

## E2E concernés
`tests/e2e/equipe-publication.spec.ts` (noms de fichiers semés : ajout de `-l2`). NON JOUÉ (pas de base ni de Playwright dans cette routine) ; attentes alignées sur le code.

## Limite connue
Réserve : l'avif composé à la volée coûte une passe de décodage et d'encodage à la première demande par fichier (puis lu sur disque).
