# Correction PR #4231 : deux tests e2e rouges (Gate B, tranche 3)

Tête de branche relue : `e6b4c4c040` (`claude/pages-sans-contact-direct`), après fusion de `origin/main` (reprend #4213 et #4233, fusion propre) et du correctif poussé en parallèle par une autre session (`2574703472`).

## 1. `27-demandes-depuis-page.spec.ts:352` « (j) interrupteurs éteints »
- **Échec du journal** : `a[href*="/equipe/<slug>/contact"]` compté 4 fois au lieu de 0, sur la fiche publique.
- **Cause : le code de la PR.** `ActionsFiche`/`ProfilCollaborateur` renvoyaient toujours vers `/equipe/<slug>/contact`, « que la page soit allumée ou non », alors que cette sous-page répond 404 quand `equipe.contact_page` est éteint. Lien mort, et trace du parcours à l'écran.
- **Décision appliquée** (« aucune trace quand les interrupteurs sont éteints ») : on corrige le CODE, pas le test (le test vise bien le comportement voulu).
- **Fait** : le correctif de la fiche (aucun bouton, aucun lien mort quand la page de contact est éteinte) était déjà poussé par une autre session (`2574703472`) ; je l'ai repris tel quel. J'ai ajouté le même traitement à la page provisoire (`ProfilProvisoire`, nouvelle propriété `contactPage`, branchée dans `page.tsx`) avec un test unitaire (commit `e6b4c4c040`).

## 2. `02-declaration.spec.ts:103` « 2.4 doublon d'un AUTRE apporteur »
- **Échec** : « Déclaration reçue » introuvable après 60 s (aussi aux 2 reprises).
- **Constat** : la PR ne touche aucun code de déclaration ni aucun test de ce parcours. Hors `src/components/equipe` et ses tests, son diff contre la base ne contient que 2 lignes dans `ma-page/page.tsx` et `ma-page/textes.ts` (espace apporteur, page « Ma page »). La déclaration vit dans `declaration-entreprise.ts`, `DeclarationEntreprise.tsx` et `textes-declaration.ts`, non modifiés.
- **Contrôle** : une autre PR (`claude/repli-axion-sans-apporteur`, run 50633835791), dont la tranche 3 est aussi rouge, ne rapporte pas ce test parmi ses échecs (elle échoue sur `27 (h)` et `equipe-examen`).
- **Limite honnête** : je n'ai pas pu lire la capture d'écran de l'échec (téléchargement des artefacts refusé par le proxy de la session) ni rejouer Playwright (build complet du site non fait dans cette session). La cause exacte n'est donc pas établie. **Rien n'a été modifié pour ce test.** Piste : le test 2.4 ne refuse pas les cookies et dépend de 2.1 (même SIRET, mode `serial`) ; à relire sur la capture `p2-05` de l'artefact `gate-b-<run>-3` si l'échec revient après ce push.

## Contrôles lancés
- `vitest` : `provisoire/` et `aucun-contact-direct-collaborateur.spec.tsx` : 8 tests verts.
- Hook de commit : Prettier, ESLint, `tsc --noEmit`, gardes statiques : verts. Les tests unitaires du lot sont laissés à la CI.
- Pas de Playwright local.
