# Verdict — refus visibles des gestes de l'avenant d'appel (PR #4214)

Tête relue : `3ca44670535bb88226ce8c2f1c7ad7abe596c2b3` (branche `claude/appel-refus-visible`, départ `1e457514a4`).

## Résultat : BON AVEC RÉSERVES

La réserve : réunion avec `claude/appel-avant-allumage` à résoudre à la main (voir plus bas). Rien d'autre de bloquant.

## Ce qui est fait

- Les 4 gestes du bloc (proposer, retirer, renvoyer la confirmation, enregistrer la fin) rendent une phrase d'écran, affichée à côté des boutons (`FormulaireGesteAppel.tsx`) : `role="alert"` si refus, `role="status"` si réussite. La zone reste montée quand la fiche se rafraîchit, donc la phrase de réussite ne disparaît pas avec le bouton utilisé.
- Les cas muets d'avant (droit manquant, demande illisible, panne) sont dits aussi.
- Le refus « empreinte » est traduit (`messagePourEcran`) ; rien dans l'adresse de la page.
- Parcours 30 : cas (e) ajouté, proposition refusée sur une fiche semée sans contrat archivé (option `sansEmpreinte` du monde de test).

## Autres actions du lot qui jetaient un refus en silence

Aucune autre. Les actions touchées par le lot (`actions-affectation-forcee.ts`, `appel-equipe.ts`, `examen-appel.ts`) rendent déjà un état à l'écran ; l'action de l'espace (`avenant-appel/actions.ts`) redirige avec un code de refus que la page traduit. Pour mémoire, `console-actions.ts` (avenant « Demandes reçues par votre page », antérieur au lot, non modifié) est muet de la même façon ; hors périmètre, à faire à part.

## Réunion avec les autres branches

- `origin/main` : `git merge-tree` propre.
- `origin/claude/appel-avant-allumage` (tête relue à la fin du travail) : 2 conflits de texte, `BlocAvenantAppel.tsx` (leurs conditions `vue.actif` collent à mes lignes `<form` → `<FormulaireGesteAppel`) et `tests/e2e/apporteurs-ui/30-avenant-option-appel.spec.ts` (les deux ajoutent des cas). Résolution : garder leurs conditions et mon changement de balise ; garder les deux jeux de cas. Les lignes touchées dans ce bloc sont réduites au minimum (balises et enveloppe, sans changement d'indentation).

## Tests lancés et résultats réels

- `vitest` ciblé (avenant-page, fiche apporteur) : 6 fichiers / 92 tests verts après la dernière retouche ; 39 fichiers / 288 tests verts avant.
- `tests/unit/ci` en entier : 248 fichiers verts, 1 sauté (2270 tests passés, 11 sautés).
- Types (`tsc --noEmit`, via le crochet de commit) : vert. ESLint et Prettier sur les fichiers touchés : verts.
- Garde vérifiée : `messagePourEcran` retiré → le test « traduit le refus empreinte » rougit ; remis → vert.
- `pnpm bundle:check` après build webpack complet : exit 0. Console admin : 680,05 kB pour un plafond de 683 kB (marge ~3 kB). Plafond non relevé.
- NON JOUÉ ici : le parcours 30 de Playwright (cas (e) inclus), qui demande base, Redis, graine et serveur construit ; il est laissé à Gate B. Aucun `pnpm db:seed` ni serveur lancé.
