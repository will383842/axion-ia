VERDICT OK sha=caafd4ae (R2) — 1 fichier (tests/usine/inventaire/site-et-visuels.test.ts, +2/-1) ; vitest site-et-visuels + encart-6-reprise-validees 32/32 verts (master : 1 rouge « site.repriseValidees ni en table ni exclue ») ; tsc 154 erreurs = master, 0 neuve ; 6 mutations, 5 rougissent, 1 survivante = trou ANTÉRIEUR du harnais (etat des clés par constante non contrôlé), hors périmètre

## Tête et périmètre

- Tête de `origin/video/FIX-INVENTAIRE-REPRISE-VALIDEES-v21w` : `caafd4aeba284b08b2cf75dda8f14d497c217aa2` (conforme, pas de « TÊTE CHANGÉE »).
- Deux commits au-dessus de `origin/master` (`c01b6d7b` ajout de la ligne, `caafd4ae` compteur 6 → 7).
- `git diff --stat origin/master...HEAD` : 1 fichier, `tests/usine/inventaire/site-et-visuels.test.ts`, 2 insertions, 1 suppression.
- Aucun fichier sous `.github/**`, `deploiement/**`, `outils/gardes/**`, ni `scripts/echecs-connus.json`, ni secret. Le diff est petit et colle au nom de la branche : la clé `site.repriseValidees` entre dans la table des interrupteurs, éteinte, et le compteur `constantes` suit.
- La branche ne modifie pas le code du Studio. `src/services/site-videos.ts:881-886` (sur master) lit déjà `lireParametre<boolean>(PARAM_REPRISE_VALIDEES, false)) === true`. Le motif ajouté correspond exactement à cette ligne.

## Ce qui est prouvé

1. **Le rouge de master est réel et cette branche le ferme.** Sur `origin/master`, `npx vitest run tests/usine/inventaire/site-et-visuels.test.ts` donne 1 échec / 24 : « recensement : chaque appel lireParametre de src/** est en table ou exclu… », message `services/site-videos.ts:885 : clé « site.repriseValidees » ni en table ni exclue`. Sur `caafd4ae`, les 24 passent.
2. **Tests des fichiers touchés et du comportement lié** : `npx vitest run tests/usine/inventaire/site-et-visuels.test.ts tests/site-videos/encart-6-reprise-validees.test.ts` → 2 fichiers, **32/32 verts**.
3. **tsc** : `npx tsc --noEmit -p .` plante en OOM avec le tas par défaut (sur master comme sur la branche). Relancé avec `NODE_OPTIONS=--max-old-space-size=12288` : **154 erreurs sur master, 154 sur la branche, ensembles identiques (diff vide)**, aucune dans le fichier touché. Aucune erreur neuve.
4. **Les noms de test disent la promesse** : « recensement : chaque appel lireParametre … est en table ou exclu » (présence de la clé), « clés par constante : texte lu (sans import) et défaut constaté » (défaut éteint, `=== true`), « domaines : compteurs de domaine … » (compteur 7), et côté service « interrupteur éteint (défaut) : valider n'envoie rien ».

## Mutations (toutes remises ; `git status` propre et tête `caafd4ae` après chaque passe)

| #   | Mutation                                                                                                   | Résultat                                                                                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | `src/services/site-videos.ts:885` : défaut `false` → `true`                                                | **ROUGE** ×3 : « clés par constante : … défaut constaté », « interrupteur éteint (défaut) : valider n'envoie rien », « éteint : rien ; allumé : … » |
| M2  | `src/services/site-videos.ts:885` : retrait de `=== true`                                                  | **ROUGE** : « clés par constante : … défaut constaté »                                                                                              |
| M4  | table : `constantes: 7` → `6`                                                                              | **ROUGE** : « domaines : compteurs de domaine … »                                                                                                   |
| M5  | `src/services/site-videos.ts:901` : garde `if (!(await repriseValideesAllumee())) return false;` supprimée | **ROUGE** : « interrupteur éteint (défaut) : valider n'envoie rien »                                                                                |
| M6  | table : `appel` pointé sur `src/services/kb-site.ts`                                                       | **ROUGE** : « clés par constante : … défaut constaté »                                                                                              |
| M3  | table, ligne 16 : `etat: "eteint"` → `"allume"`                                                            | **SURVIT** (32/32 verts)                                                                                                                            |

## La mutation survivante (M3) : un trou du harnais, antérieur à la branche

- Pour les clés **par constante**, `tests/usine/interrupteurs-inventaire.test.ts:468-475` ne vérifie que `motif`, `declare` et `aussi`. Le champ `etat` n'y est jamais lu. Il n'est recoupé qu'aux lignes 504-509, et seulement pour les clés listées dans `INTERRUPTEURS_PRODUCTION` (`src/services/etat-production.ts`), ce qui n'est pas le cas de `site.repriseValidees`. Les clés **littérales** sont, elles, recoupées (l. 454-458).
- Contre-épreuve : la même mutation sur la ligne voisine déjà présente sur master (`site.passeportParClaude`, ligne 15) survit aussi (24/24 verts). Le trou n'est donc **pas introduit par cette branche** et ne lui est pas imputable.
- La promesse « éteint par défaut » de cette branche reste prouvée : le défaut réel est verrouillé par le `motif` (`PARAM_REPRISE_VALIDEES, false\)\) === true`), et M1 et M2 le font rougir. Seule l'**étiquette déclarative** `etat` n'est pas contrôlée.
- Recommandation (lot à part, sinon on sort du périmètre « FIX-INVENTAIRE ») : dans « clés par constante », exiger que `etat === "eteint"` corresponde à un motif contenant `, false)`, et `etat === "allume"` à `, true)` ou à une règle `aussi` explicite.

## Environnement

- Clone dans `$TMPDIR/studio` (`/tmp/claude-1001/studio`). Lecture seule vis-à-vis du dépôt Studio : rien n'y a été poussé.
- `pnpm install --frozen-lockfile` a échoué sur le magasin partagé en lecture seule (EROFS). Relancé avec `--store-dir $TMPDIR/pnpm-store` : lockfile respecté, installation réussie.
