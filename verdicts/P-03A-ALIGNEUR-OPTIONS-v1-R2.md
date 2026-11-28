VERDICT A CORRIGER sha=18c83ca4 (R2) : studio-aligneur/aligneur/image.py:727,706,698-699 — 3 comportements ajoutés à `executer_cadrage` survivent à la mutation (cadence du découpage au décor, cadence du secours `preparer`, repli d'une cadence invalide) : ajouter un test qui rougit pour chacun (+ image.py:628, progression, en option)

# Relecture R2 (indépendante) — video/P-03A-ALIGNEUR-OPTIONS-v1

- Dépôt : `will383842/studio-axion-ia-public`, branche `origin/video/P-03A-ALIGNEUR-OPTIONS-v1`.
- Tête vérifiée : `18c83ca490f23ccb03e8db4999de499167c10f34` (attendu `18c83ca4` : **conforme**, tête inchangée).
- Aucune fiche fournie (dépôt des plans privé) : diff jugé seul.

## 1. Périmètre du diff

```
studio-aligneur/aligneur/image.py          |  83 ++++---
studio-aligneur/aligneur/media.py          |   8 +-
studio-aligneur/aligneur/son.py            |  47 +++-
studio-aligneur/tests/test_p03a_options.py | 360 +++++++++++++++++++++++++++++
4 files changed, 460 insertions(+), 38 deletions(-)
```

- Petit et cohérent avec le nom de la branche : deux options facultatives de l'aligneur,
  `parametres.imagesParSec` (passe image puis cadrage, 12 à 60, absent → 25) et `parametres.normaliser`
  (`/son`, absent → vrai).
- Ne touche **ni** `.github/**`, **ni** `deploiement/**`, **ni** `outils/gardes/**`, **ni**
  `scripts/echecs-connus.json`. Aucun secret.
- Comportement par défaut conservé : les tests de référence comparent la ligne de commande entière
  (encodeur, chaîne voix, mesure loudnorm) à la construction d'origine.

## 2. Tests lancés

Le code touché est en Python : `npx vitest` ne le couvre pas. Les tests sont lancés avec `unittest`.

| Commande                                                                            | Résultat                                                                                                                 |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `python -m unittest tests.test_p03a_options` (Python 3.14 sans numpy)               | 16 lancés, OK, **8 ignorés** (« numpy absent »)                                                                          |
| idem dans un venv avec numpy 2.5.5                                                  | **16/16 OK**, aucun ignoré                                                                                               |
| `python -m unittest discover -s tests -t .` (suite complète de l'aligneur, branche) | 116 tests, OK (29 ignorés, déjà ignorés sur master)                                                                      |
| idem sur `origin/master`                                                            | 100 tests, OK (29 ignorés) → +16, aucune régression                                                                      |
| `npx tsc --noEmit -p .` (branche puis master, `--max-old-space-size=6144`)          | 157 erreurs **des deux côtés, liste identique** (`diff` vide) → aucune erreur neuve ; le diff ne touche aucun fichier TS |

⚠️ La moitié des tests de la branche (exécutants `executer_passe`, `executer_son`, `chaine_pro`,
`executer_cadrage`) est ignorée sans numpy (`skipUnless(AVEC_NUMPY)`). Ils ne prouvent quelque chose
que là où numpy est installé (conteneur de l'aligneur). Ils passent tous avec numpy.

Noms des tests : chacun dit sa promesse (« absente garde la ligne de commande d'origine »,
« 30 règle la préparation et l'encodeur sur 30 », « faux ne lance aucune passe loudnorm »,
« après une passe à 30 utilise 30 », « sans clé reste le 25 d'origine »…). Conforme.

## 3. Mutations (9, chacune annulée par `git checkout -- aligneur`, rien poussé côté Studio)

Suite complète de l'aligneur, avec numpy :

| #      | Mutation                                                                                              | Résultat                   |
| ------ | ----------------------------------------------------------------------------------------------------- | -------------------------- |
| M1     | `images_par_sec` : borne haute `<= 60` → `< 60` (image.py:545)                                        | 🔴 rouge (1 erreur) ✅     |
| M2     | `chaine_pro` : mesure loudnorm toujours lancée, même avec `normaliser=False` (son.py)                 | 🔴 rouge (2 échecs) ✅     |
| M3     | `executer_passe` rend `imagesParSec: 25` en dur (image.py:652)                                        | 🔴 rouge (2 échecs) ✅     |
| M5     | `faut_normaliser` : garde « booléen attendu » supprimée (son.py)                                      | 🔴 rouge (1 échec) ✅      |
| M6     | `executer_passe` appelle l'encodeur sans la cadence (image.py:605)                                    | 🔴 rouge (1 échec) ✅      |
| **M4** | `executer_cadrage` : garde de repli sur une cadence invalide supprimée (image.py:698-699)             | 🟢 **reste vert : trou**   |
| **M7** | `executer_cadrage` appelle `pieces_du_plan(...)` sans la cadence (image.py:727)                       | 🟢 **reste vert : trou**   |
| **M8** | secours `preparer` de `executer_cadrage` : `filtre_preparation(sonde)` sans la cadence (image.py:706) | 🟢 **reste vert : trou**   |
| **M9** | progression de la passe : `n % IMAGES_PAR_SEC` au lieu de `n % cadence` (image.py:628)                | 🟢 reste vert (cosmétique) |

## 4. À corriger

1. **image.py:727 / 808 (`pieces_du_plan`)** : à 30 i/s avec un décor, si l'appel perd la cadence, les
   bornes des morceaux du décor sont calculées à 25 i/s alors que le plan est compté à 30 → coupe au
   mauvais endroit, sans qu'aucun test ne le voie. Ajouter un test de `pieces_du_plan(debut, images, decor, 30)`
   (fonction pure : borne `round(debutSec*30)`), **et** un test `executer_cadrage` avec
   `imagesParSec: 30` et un décor (ou un double de `pieces_du_plan` qui note la cadence reçue).
2. **image.py:706 (secours `preparer=True`)** : à 30 i/s, si la préparation reste à `fps=25`, le
   `-frames:v` compté à 30 i/s ne correspond plus à la durée → montage plus long que le son. Ajouter un
   test `executer_cadrage` avec `preparer: True, imagesParSec: 30` qui vérifie `fps=30:start_time=0`
   dans le `-vf` de la découpe.
3. **image.py:697-699 (repli d'une cadence invalide)** : comportement ajouté (repli SILENCIEUX sur 25,
   alors que la passe REFUSE la même valeur) sans aucun test. Ajouter un test (ex. `imagesParSec: 61`,
   `True`, `"30"` → commande à 25 : `-ss 0.480`, `-frames:v 25`) ; ou, si le repli n'est pas voulu,
   refuser comme `images_par_sec` et le tester.
4. (Facultatif) **image.py:628** : un test de progression à 30 i/s fermerait M9.

## 5. Remarques non bloquantes

- `controles_machine` (image.py:852, 1012) garde `IMAGES_PAR_SEC` = 25 : le seuil « image isolée »
  (< 3 images) et l'échantillonnage du contrôle visage restent à 25 sur un montage à 30 i/s. Écart
  faible, hors du cœur de l'option ; à noter pour la suite.
- Aucun appelant (orchestrateur TS) n'envoie encore `imagesParSec` ni `normaliser`, ni ne recopie le
  `imagesParSec` rendu par la passe dans la demande de cadrage : sans ce report, le cadrage relirait un
  intermédiaire à 30 i/s à 25 i/s. Normal pour une branche « options » côté aligneur, mais le
  câblage devra recopier la clé, sinon rien ne marche à une cadence autre que 25.
- `faut_normaliser` est appelé avant `sonder` et `images_par_sec` avant le reste de `executer_passe` :
  une valeur invalide est refusée avant tout travail. Bien.
