# Mobile lot 3 : pastilles de villes, « Autre sujet », hub équipe

Code : branche `fix/fiche-mobile-3-pastilles-hub` (cette branche ne porte que ce corps de PR).

## Changements
- Pastilles de villes de la fiche (`.zp .pil`) : zone de 44 px minimum, largeur bornée à 100 %, retour à la ligne permis (prénom ou ville longs jamais coupés ni débordants).
- Bouton « Autre sujet » du formulaire : `min-h-11`, texte de 14 px, retour à la ligne permis, jamais tronqué.
- Hub équipe : lien de titre de rôle passé à 44 px (feuille régénérée par `generer-css-hub.ts`).

## Tests
- `src/components/equipe/__tests__/mobile-lot3-zones-tactiles.spec.ts` (tailles et absence de `nowrap`/`truncate`) ; 56 fichiers, 520 tests verts dans `components/equipe` et `components/forms`.
- Non joué : Playwright à 360/390/430/600 px (pas de navigateur ni de base ici) ; vérification des images coupées et du débordement horizontal à faire en CI (`equipe-hub-390` couvre 390 px).
- Poids : changement CSS et classes seulement, aucun JS ajouté ; `bundle:check` non lancé ici.
- `pnpm typecheck` non lancé ; lockfile inchangé.
