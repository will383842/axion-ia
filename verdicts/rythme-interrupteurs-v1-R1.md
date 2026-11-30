VERDICT OK sha=7f5aaec1 (R1) — 5 fichiers (+356/-2, brique pure reglage.ts, service rythme-video.ts, 3 tests), 14 fichiers/339 tests verts (reglage, interrupteurs-inventaire, inventaire/*), tsc identique à master (141 fichiers en erreur des deux côtés, aucun touché), 4 mutations tuées

Tête vérifiée : 7f5aaec1af9e52825789dbbd4cfa3458738c038a (pas de « TÊTE CHANGÉE »).

Périmètre : aucun fichier dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret. Diff cohérent avec le nom de branche.

Comportements et tests nommés (reglage.test.ts, 27 tests) :

- clé `rythmeVideo.<générateur>` : 3 tests (préfixe, un par générateur, id repris tel quel)
- allumé (`true`, `{actif:true}`, avec niveau, sans champs parasites, niveau non-chaîne) : 5 tests
- éteint (false/null/absent, chaînes, nombres, liste, objets sans `actif:true`) : 4 tests
- lecture en échec (rejet, throw synchrone, rejet non-Error, clé inchangée) : 4 tests
- indépendance format/durée/générateur : 4 tests
- pureté (pas de réseau/horloge/hasard, aucun import, lecture injectée) : 3 tests
- service : gabarit + défaut `false`, gabarit == cleReglageRythme pour 9 générateurs, aucune règle recopiée, dépôt mémoire : 4 tests
- tests de l'inventaire élargis comme annoncé : préfixe `rythmeVideo` dans TABLE_A_PREFIXES, nouvelle entrée gabarit dans habillage-et-briques (gabarits 4→5).

Mutations (sur reglage.ts, toutes détectées) : `=== true` → truthy (8 échecs) ; `actif !== true` → `!actif` (1) ; catch qui relance (4) ; niveau « chaîne » → « défini » (1).

tsc : sature le tas par défaut (--max-old-space-size=6000 nécessaire). Le diff d'erreurs par fichier branche vs master est vide.

Note d'environnement : pnpm install a dû utiliser un store temporaire (--store-dir, --ignore-scripts) car le store par défaut est en lecture seule.

REMARQUES NON BLOQUANTES :

- Aucune ; pas de trou relevé.
