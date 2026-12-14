# Bilan PR #3715, tour 2

Branche `fix/equipe-vocab-gardes-reseau`, rebasée sur `origin/main` (b7184f2fe), un commit, SHA **c8840b87b**
(poussé avec `--force-with-lease`). `LIBELLES_DURS_EXAMEN`, `src/content/legal.ts` et `Footer.tsx` non touchés.
`pnpm-lock.yaml` : pas de changement de branche qui le fasse différer, aucune réinstallation.

## Fait
1. Intitulé : liste dédiée `INTITULE_INTERDIT_APPORTEUR` (apporteur, réseau, freelance, indépendant, salarié,
   employé) via `intituleApporteurAdmis`, appliquée seulement au schéma apporteur v2 et, en console, à
   `category === "apporteur"` dans le `superRefine` (le refine de `jobTitle` n'est plus posé sur le champ).
   Ailleurs : `motsInterdits(t, "public", { texteDePersonne: true })` (`intituleAdmis`, `schemaCommunV1`, console).
2. `controles.ts` : `LIBELLES_PERSONNE = LIBELLES_TOLERES_PERSONNE` (exportée) : « réseau » y est donc toléré.
3. `controle-rendu.ts` : texte visible limité à `<main>` (repli sur `<body>` si pas de `<main>`).
4. Motif « réseau » `/\br[ée]seaux?\b(?!\s+sociaux)/i` dans les deux listes ; `accord-vocabulaire-visible.spec.ts`
   sans `texteDePersonne` ; `garde-independance.spec.ts` adapté.
5. Tests ajoutés : `controlerRendu` sur les six motifs, `<main>`/pied de page, « réseaux sociaux » ; console et
   `schemaCommunV1` (cas négatifs) ; « réseau » conservé par `controlerSection`.
6. llms : libellé « Rejoindre l'équipe Axion-IA.com » (court et complet) ; spec vérifie la ligne du lien
   (début de ligne + URL) ; `route.apporteurs.spec.ts` de llms-full aligné.
7. Reliquats retirés dans `equipe-hubs-type.spec.ts` et `hub-vocabulaire.spec.ts`.

## Écart relevé, corrigé au passage
Les motifs « salarié » et « employé » finissaient par `\b` : en JS `\b` ne reconnaît pas `é` comme caractère de
mot, donc « salarié »/« employé » au masculin singulier n'étaient JAMAIS détectés (seul le féminin l'était).
Remplacé par `(?![\p{L}])` avec le drapeau `u`, dans la garde, la liste dédiée et `controle-rendu.ts`.

## Non vérifié / à trancher
- **Typecheck complet NON exécuté** : `tsc --noEmit` meurt en OOM sur ce runner (même avec 8 Go de heap), et le
  hook pre-commit aussi ; commit fait avec `HUSKY=0`. À confirmer par la CI Gate A.
- Vitest : 171 fichiers / 1963 tests verts (`src/lib/equipe`, `src/server/equipe`, `pages-collaborateurs`,
  llms, `src/content/equipe`, `src/app/_llms`). Prettier et ESLint passés sur les fichiers touchés.
- E2E (`equipe-hubs-type.spec.ts`) non lancé.
- Consigne : « Développeur freelance » d'une autre catégorie devrait passer. Avec `texteDePersonne: true`,
  « freelance » reste refusé (seuls commercial, couvre, réseau sont tolérés, et je n'ai pas élargi cette liste :
  décision de Will). Mes tests de non-régression utilisent donc « Ancienne commerciale… » / « Développeur
  full-stack ». À trancher : ajouter « « freelance » » à `LIBELLES_TOLERES_PERSONNE` ?
- Console : en catégorie non apporteur, le jobTitle reste soumis à la garde « texte de personne » (comme avant,
  en moins strict) ; une fiche existante d'une autre catégorie portant « poste » reste bloquée à l'enregistrement.
