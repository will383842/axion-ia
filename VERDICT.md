FAIT — PR n° 4218, tête c50c5ab137

Branche `claude/avenant-2-11-restes`, partie de `claude/avenant-2-11-parcours` (la PR #4205 n'était pas encore dans main). PR en brouillon vers main ; elle montrera aussi les commits de #4205 tant que celle-ci n'est pas fusionnée.

## Fait

- **R1** : `VueAccueil.tsx` passe `tableauxAuClavier` à `ContratLisible` quand le gabarit 2.11 est présent. Rendu 2.9 inchangé. Nouveau test `accueil-contrat-tableaux-clavier.spec.tsx` : `tabindex="0"` avec gabarit, aucun tabindex sans. Contre-épreuve : correctif retiré, le test avec gabarit rougit ; remis.
- **R2** : nouveau scénario dans `documents-avenant-2-titre-interrupteur-eteint.spec.tsx` (2.6 → 2.8 puis 2.8 → 2.11 enregistrés, interrupteur éteint) : les deux titres, « contrat en vigueur » une seule fois (sur la seconde), contrat signé « 2.6 ». Contre-épreuve : `|| avenant?.versionCible === "2.11"` retiré de `VueDocuments.tsx`, le test rougit ; remis.
- **R3** : `outbox-policy.ts`, libellés neutres pour `apporteur-avenant-propose`, `-relance` et `-enregistre`. Aucun test ni instantané ne les citait.

## Joué

- tsc : vert.
- Prettier et ESLint sur les fichiers touchés : verts.
- Vitest `_vues` (espace apporteur) + `src/server/email` : 61 fichiers, 1 322 verts.
- `tests/unit/ci` en entier : 248 fichiers verts, 1 sauté ; 2 271 verts, 11 sautés.
- `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 33 verts avec le test R2.
- Contrôles du crochet de commit (anti-siren, anti-hex, use-client, radius, typecheck) : verts.

## Non joué

`next build`, `bundle:check`, Playwright, `pnpm pre-pr`, tests sur base réelle.
