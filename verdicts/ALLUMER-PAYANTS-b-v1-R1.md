VERDICT OK sha=bf8c7ed8 (R1) — 14 fichiers (2 src, 12 tests), 12 fichiers de test lancés (224 tests verts), tsc identique à master, 2 mutations tuées (défaut facecam-animee retiré ; défaut coller remis à false)

Tête vérifiée : bf8c7ed8a0f646b764186e32b326b7750930fced (merge-base 9682844e).

## Périmètre

- Aucun fichier dans `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json` ; aucun secret.
- Source modifiée : `src/services/retouche-chat/generateurs.ts` (`RETOUCHE_ALLUMEE_PAR_DEFAUT` = `["facecam-animee", "demo-facecam"]`) et `src/components/retouche-chat/RetoucheChatGenerateur.tsx` (défaut de `retoucheChat.coller` : `false` → `true`). Diff petit, cohérent avec le nom de la branche.
- La lecture en échec reste « éteint » dans les deux cas (`catch → false`).

## Tests lancés (pnpm, store dans $TMPDIR)

- `npx vitest run` sur les 12 fichiers de test touchés : 12 passés, 224 tests verts.
- `npx tsc --noEmit -p .` : 139 fichiers en erreur, liste et nombres d'erreurs IDENTIQUES à `origin/master` (aucune erreur neuve).

## Promesses → tests

- `facecamAnimee` absent / null → allumé ; `false`, `"true"`, `1`, `0`, `{}` → éteint ; lecture qui lève → éteint ; `true` → allumé : `allumer-payants-b-v1.test.ts` (« absent (undefined ou null) → allumé ; `false` écrit → éteint… »).
- Les autres générateurs restent éteints, la démo reste allumée : même fichier (« les autres générateurs restent éteints à l'absence »).
- `coller` absent → zone rendue et plan lu ; `false` → rien rendu, plan non lu ; lecture qui lève → éteint : trois tests du bloc « retoucheChat.coller ».
- Les tests de master figés sont bien élargis comme annoncé : `retouche-gratuite-reglage` (a), `generateurs`, `conformite-generateur`, `demo-allumee-v21r`, `coller-operations` (cas absent ET `false`), `reglages-eteints-filet`, inventaires `retouche-chat`, `divers`, `facecam-animee`, `interrupteurs-inventaire`.

## Mutations

- Retrait de `facecam-animee` de `RETOUCHE_ALLUMEE_PAR_DEFAUT` : 1 test échoue (tué).
- `lireParametre("retoucheChat.coller", true)` remis à `false` : 1 test échoue (tué).

REMARQUES NON BLOQUANTES :

- Le test « aucun appel réel ni réseau » n'appelle rien dans son propre corps ; il est surtout couvert par les `expect(fetchEspion).not.toHaveBeenCalled()` du bloc `coller`. À renforcer en PR de suivi.
- Aucun test ne prouve de bout en bout que « Appliquer » sur la face caméra animée n'engage aucune dépense (la promesse de gratuité repose sur `retoucheParPlan` et les tests existants de retouche gratuite) ; ajouter un test de plafond de dépense à 0 € sur ce chemin.
- Les changements d'inventaire `epingles.articlesAuto` (allumé) et `facecamAnimee.ameliorerPrise` (éteint) n'accompagnent aucune modification de source dans ce diff : ils rattrapent un écart déjà présent sur master (le source porte déjà `{ actif: true }` et le défaut `false`). Cohérent, mais hors du nom de la branche ; à signaler dans la PR.
- Le réglage `retoucheChat.facecamAnimeeLecteur` n'a pas de test d'allumage par défaut ici (hors périmètre, resté éteint).
- `tsc` sort 139 fichiers en erreur sur master comme sur la branche (dette préexistante, notamment `tests/zernio`).
