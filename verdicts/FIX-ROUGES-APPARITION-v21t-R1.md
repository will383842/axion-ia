VERDICT OK sha=d63ec07d (R1) — 3 fichiers (comparer-echecs.mjs, comparer-echecs.test.ts, apparition.test.ts), 28/28 tests verts avec deps studio-rendu (22 + 6 sautés sans), tsc sans erreur neuve (83 lignes vs 87 sur master), 2 mutations tuées
REMARQUES NON BLOQUANTES :

- Tête vérifiée : d63ec07dcefa805822039651f2a31b7e50aae486 (pas de « TÊTE CHANGÉE »).
- Périmètre : aucun fichier dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Diff de 76 + / 15 −, cohérent avec le nom de branche.
- Tests lancés : `npx vitest run tests/scripts/comparer-echecs.test.ts tests/image-video/variete/apparition.test.ts` → 28/28 avec `studio-rendu` installé (npm ci) ; sans, 22 passés + 6 sautés (les suites `describeRendu`), le fichier n'est jamais entièrement sauté.
- Mutations : (1) retrait de la condition « aucun cas passé/échoué » dans `fichiersSautes` → 2 tests rouges (« 12 cas sautés », « fichier sauté parmi… ») ; (2) empreinte `EMPREINTE_TOILE_REFERENCE` altérée → les 2 tests de référence rouges. L'empreinte ff1dbf99… est donc bien celle reproduite par le rendu.
- tsc : seules erreurs préexistantes (remotion absent à la racine, ResultatImport, etc.) ; la liste ne gagne aucune ligne.
- Trous à combler en suivi : (a) pas de test sur le statut `todo`/`pending` de vitest (traités comme non lancés, comportement probablement voulu) ; (b) le `vi.mock("remotion")` à repli Proxy n'a pas de test propre : le chemin « sans deps » n'est exercé que par la CI ; (c) le filtre de `compterLances` n'est tué que via le `toBe(0)` du premier test, une assertion dédiée serait plus lisible ; (d) l'empreinte reste fragile à chaque fusion de master touchant la toile (déjà recalée 2 fois en 4 jours) : envisager une empreinte par bloc.
