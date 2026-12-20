# Verdict — relecture d'ensemble de la PR #4205 (avenant n° 2, signature du contrat 2.11)

Tête relue : `fc057030228c41ac07e353e5995c4f7b3b5d8359` (`claude/avenant-2-11-parcours`).

**Relecture en cours** : ce fichier est complété au fil des contrôles.

## Premiers constats (au fil de la lecture)

- Fusion à blanc avec `origin/main` (`45a5283023`) : aucun conflit. Les textes validés (`texte-avenant-2-11.ts`, `docs/contrat-apporteur-clauses.md`, le corps de `CONTRAT_V2_11_MARKDOWN`) sont identiques à `main` ; seul l'en-tête de `contrat-v2-11.ts` change (l'interrupteur est déplacé dans `interrupteur-contrat-2-11.ts`, ré-exporté).
- « Mes documents », interrupteur éteint après un avenant n° 2 accepté : la ligne n° 2 est titrée « Avenant 2.8 ». Détail plus bas.
- `tests/unit/ci` en entier + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` et `aucun-e-mail-ne-parle-de-financement-tiers.spec.tsx` : **252 fichiers verts, 1 sauté ; 2 307 tests verts, 11 sautés**.
- Tests de l'avenant et de la signature 2.11 (29 fichiers) : 481 verts. Postgres 16 réel (`signature-2-11`, `avenant-2-11-parcours`, `avenants-index`) : 15/15 verts.
