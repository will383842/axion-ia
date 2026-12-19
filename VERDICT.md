# Verdict PR #4041 : fusion de main

- Branche : `claude/petits-correctifs-phase0`, ancienne tête `ba21dc72`, **nouvelle tête `29b2a5439d`** (poussée sans force, fusion par `git merge`).

## Conflits

| Fichier                                                           | Résolution                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_v10/__tests__/offres-en-cours-doublon.spec.tsx`                 | seul vrai conflit. Les deux blocs `describe` sont gardés : « refus du serveur » (#4041) et « régime garde sans lecture de la garde » (#4039, boutons « J'ai parlé au client » / « J'ai essayé »). Le `rendre` de #4041 normalise `&#x27;` en `'` : les attentes de #4039 écrites avec `J&#x27;ai` auraient été sans objet (le `not.toContain` vrai à vide, le `toContain` faux). Elles sont écrites avec `'`, même texte, même force. Aucun test retiré ni affaibli. |
| `_v10/VueDemandesV10.tsx`                                         | fusion automatique, sans conflit.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts` | fusion automatique, sans conflit.                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## Contrôles

- prettier (diff vs main) : OK
- eslint (17 fichiers du diff) : OK
- tsc `--noEmit` (13 Go) : OK
- vitest related : 299 fichiers, 3535 tests, tous verts (redis absent : `ECONNREFUSED` attendu, sans effet)
- Tests d'intégration `tests/integration/**` : non joués (pas de base disponible ici).
