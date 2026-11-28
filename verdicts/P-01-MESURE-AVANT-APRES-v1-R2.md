VERDICT A CORRIGER sha=7c28c20f (R2) : tests/facecam/mesure-avant-apres.test.ts:168 erreur tsc neuve (passer un env typé ProcessEnv) ; outils/mesures-facecam/avant-apres.mjs:185-191,174,503-516,246,281-285,608,718,720-735 = 13 mutants sur 15 survivent (égalité du bruit, crête à −1 dBTP pile, alertes durée/images/ΔE00/bruit, gardes --sortie/--reel/adresse/vidéo, codes de sortie) : écrire un test nommé par promesse pour chacun ; et « rapport.mp4 » écrase son rapport par la synthèse (réserver le nom « rapport »).

## Tête et périmètre

- Tête vérifiée : `7c28c20f6e47f480920b97def39de9e7356f3cf8` (pas de « TÊTE CHANGÉE »).
- `git diff --stat origin/master...origin/video/P-01-MESURE-AVANT-APRES-v1` : 3 fichiers, +1 104 lignes, aucune suppression.
  - `docs/facecam/MESURE-PRISE-PARFAITE.md` (+157)
  - `outils/mesures-facecam/avant-apres.mjs` (+746)
  - `tests/facecam/mesure-avant-apres.test.ts` (+201)
- Rien sous `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Diff cohérent avec le nom de la branche (outil de mesure avant/après, sans code de production). Périmètre : OK.
- Champs lus chez le studio-aligneur vérifiés dans le code Python : `niveauLufs`, `cretedBTP`, `dureeSec` (son.py:303-306), `mesures.peauLab`, `bruitVisageAvant/Apres`, `deltaE00Peau` (image.py:632-660). Les noms concordent.

## Ce qui a été lancé

- `pnpm install --frozen-lockfile` (magasin pnpm privé, `--ignore-scripts` : le magasin partagé est en lecture seule).
- `npx vitest run tests/facecam/mesure-avant-apres.test.ts` : 12/12 verts.
- `npx eslint` sur les deux fichiers : 0 erreur.
- `npx tsc --noEmit -p .` sur la branche (155 erreurs) et sur `origin/master` (154 erreurs) ; diff des deux listes triées : **une erreur neuve**, introduite par la branche :
  `tests/facecam/mesure-avant-apres.test.ts(168,63): error TS2345: Argument of type '{}' is not assignable to parameter of type 'ProcessEnv'.`
  (`principal(argv, env = process.env)` fait inférer `ProcessEnv` ; le test passe `{}`.)

## Mutations (15, code remis à l'identique après chaque essai, `git status` propre)

| #   | Mutation                                                                | Résultat                                                                |
| --- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| M1  | `comparerBruit` : `b <= a` → `b < a` (l.190-191)                        | **SURVIT** : la promesse « aussi propre » (égalité) n'est jamais testée |
| M2  | `instantsComparaison` : `duree <= 0` → `< 0`                            | tuée                                                                    |
| M3  | sonie : `>` → `>=` cible+tolérance                                      | tuée                                                                    |
| M4  | crête : `creteApres > plafondDbtp` → `>=` (l.174)                       | **SURVIT** : crête à −1,0 dBTP pile non testée                          |
| M5  | alerte « durée change » supprimée (l.513)                               | **SURVIT**                                                              |
| M6  | alerte « nombre d'images change » supprimée (l.514)                     | **SURVIT**                                                              |
| M7  | alerte ΔE00 > 10 neutralisée (l.516)                                    | **SURVIT**                                                              |
| M8  | garde `valeur.startsWith("--")` de `lireOptions` supprimée (l.246)      | **SURVIT** : `--sortie --reel` n'est pas testé                          |
| M9  | garde « Vidéo introuvable » supprimée (l.718)                           | **SURVIT**                                                              |
| M10 | garde `STUDIO_ALIGNEUR_URL` de `choisirClient` supprimée (l.284)        | **SURVIT**                                                              |
| M11 | garde « Adresse signée absente » supprimée (l.608)                      | **SURVIT**                                                              |
| M12 | tolérance de durée 0,1 s → 10 s (l.503)                                 | **SURVIT**                                                              |
| M13 | alerte « visage plus bruité » supprimée (l.506)                         | **SURVIT**                                                              |
| M14 | code de sortie 4 (arguments invalides) → 0 (l.709)                      | **SURVIT**                                                              |
| M15 | `ecartCouleurMoyen` : aucune paire valide → 0 au lieu de `null` (l.150) | **SURVIT** : liste de triplets tous invalides non testée                |

Bilan : 2 tuées / 15. Le module `construireRapport` (toutes les alertes et verdicts de durée/images) et tout le chemin `--reel` (`choisirClient`, `chargerAdresses`, `adressesDe`, `mesurerPrise` réel, gestion des échecs de route) n'ont **aucun** test. « Non testé en CI » est écrit pour les appels réseau réels, mais ces branches se testent sans réseau avec un client factice injecté (`mesurerPrise(prise, { client, reel: true, adresses })`, client qui rend `echec` ou des `mesures`).

## Défaut fonctionnel trouvé

- `outils/mesures-facecam/avant-apres.mjs:720-735` : une prise nommée `rapport.mp4` (ou `rapport.mov`) écrit `rapport.json`, puis la synthèse écrase ce fichier. Reproduit : `tsx avant-apres.mjs <d>/rapport.mp4 --sortie <d>/out` → `out/` ne contient que `rapport.json` (clés `genereLe, mode, sortie, prises`) et `rapport.txt` ; le rapport par prise a disparu. Corriger : pré-remplir `utilises` avec `"rapport"` (le nom devient `rapport-2.json`) et le tester.

## À corriger (dans l'ordre)

1. `tests/facecam/mesure-avant-apres.test.ts:168` : typer l'environnement (`{} as NodeJS.ProcessEnv`) ou typer `env` en JSDoc dans le script ; `tsc` ne doit plus avoir d'erreur neuve.
2. Ajouter des tests nommés par leur promesse, chacun devant tuer le mutant indiqué :
   - « un visage aussi bruité qu'avant reste conforme » (M1) ; « une crête à −1 dBTP pile est conforme » (M4) ;
   - « alerte si la durée ou le nombre d'images change, pas sous 0,1 s » (M5, M6, M12) ; « alerte si le visage est plus bruité » (M13) ; « alerte si ΔE00 dépasse 10 » (M7) ;
   - « ΔE00 non mesuré si aucune paire d'instants n'est complète » (M15) ;
   - « --sortie suivie d'une option est refusée » (M8) ; « vidéo introuvable → code 5 » (M9) ; « arguments invalides → code 4 » (M14) ;
   - « --reel sans STUDIO_ALIGNEUR_URL http(s) est refusé » (M10) ; « --reel sans adresse signée est refusé » (M11) ;
   - mode réel avec client factice injecté : passe/son en échec → alertes, dépôts absents → alertes, `deltaE00Peau` de repli utilisé avec son alerte.
3. Réserver le nom `rapport` dans `principal` et tester « une prise nommée rapport n'écrase pas la synthèse ».
