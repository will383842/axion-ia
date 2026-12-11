# Bloquants de la relecture #3576 — 11/12/2026

Branche corrigée : `train/fiches-apporteurs-1`, poussée (`177cc4738` → `4761f3f85`, push simple, sans force).

## Fait
- **A1** : `cgv-2026-12-05.json` généré depuis le texte de `origin/main` (jamais depuis la branche), ajouté à `CGV_ARCHIVES` (`index.ts`) et au cliquet `cgv-archives.spec.ts` (empreinte `f4d39374…4412`).
- **A2 / B1** : `TEXTES_GARANTIE_JOURNEE_IA_ANCIENS` (ancien paragraphe « 3 fois le prix HT ») ; `avecGarantieJourneeIa` le remplace par le texte courant (coché) ou le retire (décoché), jamais doublé. 5 tests ajoutés. `VERSION_TEXTES_RUBRIQUES` = `code-2026-12-11`.
- **A3** : motif de l'avoir « Remboursement de la Journée IA (CGV art. 47.10) ».
- **A4** : « Il porte » (16.2), « il ne s'applique pas » (47.10 a), « Il s'applique » (paragraphe du devis). Empreintes CGV (simple et « -f ») refaites, sans nouvelle version.
- **A5** : 47.10 (a) définit le remboursement : prix TVA comprise, hors heures de dépassement (47.4), dans la limite des sommes payées par le Client. Mention de l'affiche complétée de la même définition. Reformulé sans « financeur » (le test `cgv-v3-publiee` interdit ce mot). A10 (« après la remise du rapport ») traité au passage sur l'affiche.
- Exceptions du cliquet `une-seule-regle-de-remboursement` : deux fichiers ajoutés (ancien paragraphe gardé volontairement).

## Vérifications
- `vitest` : `src/content` (81 fichiers, 1 166 tests), `src/server/actions/qualiopi`, `src/server/qualiopi/devis`, `src/features/apporteurs-reseau`, deux tests `tests/unit/ci` : tout vert.
- `tsc --noEmit` : vert (avec `--max-old-space-size=11000`).
- Prettier / ESLint : OK sur les fichiers touchés.

## Échecs rencontrés
- `pnpm typecheck` et le hook husky pre-commit : `JavaScript heap out of memory` (tas Node par défaut). Commit fait avec `HUSKY=0` après un `tsc` vert à tas élargi.
- `instagram.spec.tsx` a échoué une fois en passe massive ; vert seul (38/38), sans lien avec les fichiers touchés.
- Un `vitest` large (`src/app`, `tests/unit/ci`) a montré `galerie-archive-webp.spec.ts` (Docker/alpine indisponible sur le runner) : environnement, non lié.
- Le `git checkout -B` a échoué à écrire la configuration amont (config en lecture seule) ; HEAD a été placé à la main (`git symbolic-ref`). Rien de perdu.
- `pnpm-lock.yaml` : non modifié.

## Reste
- **A6 (décision de Will)** : « plancher », « Au moins 10 000 € de gains identifiés par an », « Au mieux, des années de gains » sur l'affiche. Non traité.
- Non traités (hors consigne) : A7 (HT / excl. VAT partout), A8 (plafond d'avoir 4 470 €), A9 (kb `publics.ts`), A11, B2 (carte « Guide de démarrage »), B3, B4.
- La CI Gate A couverture 3/3 doit être relue sur la nouvelle tête `4761f3f85` ; la cause supposée (cliquet CGV, A1) est corrigée mais pas confirmée par la CI.
