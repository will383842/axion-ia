# Rapport : correction des deux tests e2e rouges (PR #4230)

Branche de travail : `claude/repli-axion-sans-apporteur` (merge de `origin/main`, puis commit de tests `610e0d4fb9`, poussé normalement).

## Ce que fait le code (vérifié, aucun changement de code)
`src/app/[locale]/equipe/[slug]/page.tsx` renvoie en 307 vers `/fr/contact?depuis=relais-equipe#formulaire` pour une page non publiée, en examen, d'un apporteur parti, résilié ou en pause. La sous-page `/contact` fait de même. Seul le cas « locale autre que fr » garde un 404. Une page en examen doit donc rediriger : c'est la décision, et le garde `tests/unit/ci/equipe-jamais-404.spec.ts` le verrouille. Pas de correction du code.

## Tests corrigés
1. `tests/e2e/equipe-examen.spec.ts` (scénario 1 et le cas « bloquée ») : `maxRedirects: 0`, attend 307 et une `location` vers le formulaire d'Axion-IA.com.
2. `tests/e2e/apporteurs-ui/27-demandes-depuis-page.spec.ts` :
   - (h) : pause et résilié renvoyés en 307 (page et sous-page) ; le visiteur écrit par le formulaire du site (`#unified-*`), « Demande reçue. » s'affiche, aucune ligne en base pour l'apporteur, aucune coordonnée dans son espace.
   - (h2) : réécrit, il passait aussi par le formulaire de l'apporteur ; vérifie le 307 et zéro ligne.
3. Autres attentes 404 : `tests/e2e-prod/06-apporteur-retire-sa-page.spec.ts` et `09-moteur-de-recherche.spec.ts` (page et sous-page contact d'une page retirée) passent à 307. Les 404 de `/api/og/equipe/<slug>` restent : hors décision.

## Contrôles
- tsc : OK. prettier et eslint sur les 4 fichiers : OK.
- Vitest `tests/unit/ci` et `src/lib/equipe` : 342 fichiers passés, 3500 tests verts.

## Non joué
- Playwright sur les 2 specs : non joué (pas de bac à sable base + serveur construit dans cette routine).
- Le cas (h) remplit le formulaire de `/fr/contact` d'après les identifiants lus dans `UnifiedContactForm.tsx`, sans l'avoir exécuté : si un champ obligatoire manque, la CI le dira.
- Les gardes de `.husky` ont tourné au commit (pas de `--no-verify`).
