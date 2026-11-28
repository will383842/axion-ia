VERDICT OK sha=1fa3a01c (R1) — 3 fichiers (client.ts +10, simulation.ts +1, tests/facecam/p03b-options-fournisseur.test.ts +125) ; vitest 5/5 + facecam 348/348 + 5 suites voisines 54/54 ; tsc 157 erreurs = master (0 neuve) ; eslint 0 ; 8/8 mutations tuées

# Relecture R1 — video/P-03B-CLIENT-OPTIONS-v1 (Studio, lecture seule)

Tête vérifiée : `1fa3a01c2a396b49bd6e40da223b02ef330dfe6c` (pas de « TÊTE CHANGÉE »).
Aucune fiche fournie (dépôt des plans privé) : jugement sur le diff seul.

## Diff (`origin/master...origin/video/P-03B-CLIENT-OPTIONS-v1`)

| Fichier | Changement |
| --- | --- |
| `src/fournisseurs/facecam/client.ts` | +2 champs facultatifs dans `DemandeFacecam` : `imagesParSec?: number`, `normaliser?: boolean` (commentés). Aucun code exécutable modifié : `soumettre` fait déjà `JSON.stringify(demande)`, donc les champs passent tels quels s'ils sont présents et sont absents sinon. |
| `src/fournisseurs/facecam/simulation.ts` | +1 commentaire (options acceptées puis ignorées). |
| `tests/facecam/p03b-options-fournisseur.test.ts` | nouveau, 5 tests, `fetch` en double mémoire (aucun réseau). |

Petit, cohérent avec le nom de branche (options client du fournisseur facecam). Rien sous
`.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, ni aucun secret.

## Promesses → test nommé

| Promesse | Test |
| --- | --- |
| Sans option, corps `/image` identique à l'ancien (contenu ET octets) | « sans option, le corps /image reste exactement celui d'avant » |
| Sans option, corps `/son` identique à l'ancien | « sans option, le corps /son reste exactement celui d'avant » |
| `imagesParSec` transmis tel quel | « avec imagesParSec: 30, le corps /image transmet le champ tel quel » |
| `normaliser: false` transmis (le `false` n'est pas perdu) | « avec normaliser: false, le corps /son transmet le champ tel quel (false n'est pas perdu) » |
| Simulation : accepte sans erreur, ignore | « la simulation accepte les deux champs sans erreur et les ignore » |

## Commandes lancées

- `pnpm install --frozen-lockfile` (magasin local) : OK.
- `npx vitest run tests/facecam/p03b-options-fournisseur.test.ts` : 5/5.
- `npx vitest run tests/facecam/` : 26 fichiers, 348 passés, 3 ignorés (préexistants).
- Suites qui importent le client ou la simulation : `facecam-garde-travaux`, `facecam-chaine`, `v2-chaine-facecam`, `v5-reprise-redemarrages`, `facecam-decor-g` (+ p03b) : 6 fichiers, 54/54.
- `npx tsc --noEmit -p .` (tas de 10 Go ; OOM avec le tas par défaut, sur master comme sur la branche) : 157 erreurs sur la branche, 157 sur master, liste identique (2 lignes ne diffèrent que par l'ordre d'affichage des membres d'une union, non déterministe). Aucune erreur dans les fichiers touchés.
- `npx eslint` sur les 3 fichiers : 0.

## Mutations (toutes tuées)

| Mutation | Résultat |
| --- | --- |
| M1 le client n'envoie que idTravail/source/depots/parametres | 2 échecs |
| M2 `normaliser: true` par défaut sur `/son` | 1 échec |
| M3 `normaliser: false` perdu (`\|\| undefined`) | 1 échec |
| M4 `imagesParSec` converti en texte | 1 échec |
| M5 la simulation lève si `imagesParSec` est présent | 1 échec |
| M6 la simulation recopie `normaliser` dans le résultat | 1 échec |
| M7 ordre des clés du corps changé | 2 échecs (comparaison octet pour octet) |
| M8 `imagesParSec: 60` forcé sur toute route | 4 échecs |

## Remarques non bloquantes

1. Les commentaires disent « Route `image` seulement » et « Route `son` seulement », mais rien ne l'impose : un appelant qui passe `imagesParSec` à `/son` le verra transmis. C'est cohérent avec la promesse écrite (« transmis tel quel s'il est fourni »), mais si la fiche exige un filtrage par route, il manque le code et un test « imagesParSec n'est pas transmis à /son ».
2. Les tests « sans option » comparent le corps à `JSON.stringify(<fixture>)`, ce qui reproduit le comportement de master (`JSON.stringify(demande)`) : équivalent, et M7 montre qu'ils tiennent l'ordre des octets.
3. Sans fiche, je n'ai pas pu vérifier si des tests de master devaient être élargis. Aucun test existant n'est modifié par la branche.
