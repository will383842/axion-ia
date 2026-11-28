VERDICT A CORRIGER sha=48cc3328 (R1) : studio-aligneur/aligneur/image.py:553 et son.py:292/297/331, le câblage des deux options n'a aucun test (6 mutations sur 6 survivent) ; ajouter des tests de executer_passe et de executer_son avec FFmpeg simulé. image.py:715-737 (executer_cadrage) lit l'intermédiaire en supposant 25 i/s : rendre la cadence dans le résultat et la traiter en aval, ou la refuser.

## Contexte

- Tête vérifiée : `48cc3328aaf173f70ee225fd731c259d6589f234` (tête inchangée).
- Diff `origin/master...origin/video/P-03A-ALIGNEUR-OPTIONS-v1` : 4 fichiers, +191/−24, tous sous `studio-aligneur/` (`aligneur/image.py`, `aligneur/media.py`, `aligneur/son.py`, `tests/test_p03a_options.py`). Taille réduite et cohérente avec le nom de la branche. Le diff ne touche ni `.github/**`, ni `deploiement/**`, ni `outils/gardes/**`, ni `scripts/echecs-connus.json`, et ne contient aucun secret.
- Aucune fiche n'a été fournie (dépôt des plans privé) : le jugement porte sur le diff seul.

## Ce qui a été lancé

- `python -m unittest tests.test_p03a_options -v` : 8/8 OK.
- Suite complète `studio-aligneur` (`python -m unittest discover -s tests -t .`, numpy installé dans un venv jetable ; torch, mediapipe et les autres dépendances lourdes sont absents) : 108 tests OK, 29 ignorés. Aucune régression visible sur le périmètre exécutable.
- `npx vitest` / `npx tsc --noEmit` : sans objet. Le diff ne touche que du Python, et aucun fichier TS ou JS n'est modifié.
- Les dépendances Python complètes (`requirements.txt` : torch 2.8 CPU, mediapipe…) n'ont pas été installées. Les tests qui les exigent sont ceux qui sont ignorés.

## Ce qui est prouvé

- `images_par_sec()` : champ absent → 25, bornes 12 et 60 acceptées, valeurs 11, 61, 0, −1, booléens, `"30"` et `12.0` refusées avec `refuse` non réessayable. Tests nommés : `test_absente_garde_la_ligne_de_commande_d_origine`, `test_bornes_12_et_60_acceptees`, `test_valeur_invalide_refusee`.
- `commande_encodeur()` sans option : ligne de commande identique, argument par argument, à celle d'avant. Avec 30 : `-r 30` et `-g 30`.
- `filtre_preparation()` : `fps=25` par défaut, `fps=N` quand l'option est donnée.
- `faut_normaliser()` : champ absent → vrai, booléens respectés, `"non"`, 0, 1, `[]` et `{}` refusés.
- `commande_chaine_pro()` et `commande_mesure_loudnorm()` sans option : identiques à l'ancienne commande. Avec `normaliser=False`, aucun `loudnorm` dans la passe finale, et la chaîne voix ainsi que `aresample=48000` restent.
- Mon contrôle manuel (aucun test) : sans option, `executer_passe` et `executer_son` gardent bien le comportement d'origine (cadence 25, deux passes loudnorm).

## Ce qui n'est PAS prouvé : mutations (toutes SURVIVENT à la suite complète)

| #   | Mutation                                                                       | Résultat                                                                            |
| --- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| M1  | `executer_passe` : `filtre_preparation(sonde)` sans `images_par_sec=cadence`   | SURVIT                                                                              |
| M2  | `executer_passe` : `encodeur(...)` sans `cadence`                              | SURVIT                                                                              |
| M3  | `executer_passe` : `cadence = 25` (option ignorée)                             | SURVIT                                                                              |
| M4  | `chaine_pro` : `mesurer_loudnorm` toujours lancé, même avec `normaliser=False` | SURVIT                                                                              |
| M5  | `executer_son` : `normaliser` non transmis à `chaine_pro`                      | SURVIT                                                                              |
| M6  | `executer_son` : `normaliser = True` (option ignorée)                          | SURVIT                                                                              |
| M7  | `images_par_sec` : garde `isinstance(valeur, bool)` retirée                    | survit, mutant ÉQUIVALENT (True/False valent 1/0, déjà hors bornes) : pas un défaut |

Conséquences :

1. **La promesse (c) du test, « normaliser=false retire TOUT loudnorm (mesure ET passe finale) », n'est pas prouvée pour la mesure.** `test_faux_retire_tout_loudnorm` n'éprouve que `commande_chaine_pro`. Rien ne vérifie que `chaine_pro` évite `mesurer_loudnorm` (M4), ni que `executer_son` transmet l'option (M5, M6). À corriger : un test de `chaine_pro(..., normaliser=False)` avec `subprocess.run` et `executer` simulés, qui affirme qu'aucune commande lancée ne contient `loudnorm`. Ajouter aussi un test de `executer_son` avec `{"parametres": {"normaliser": False}}` (sonder, lire_son, deposer_fichier et chaine_pro simulés) qui affirme que `chaine_pro` reçoit `normaliser=False`.
2. **La promesse (b), « 30 règle la préparation ET l'encodeur », n'est prouvée que sur les briques, pas dans `executer_passe`** (M1, M2, M3). À corriger : un test de `executer_passe` avec `imagesParSec=30`, où `sonder`, `lire_images`, `encodeur` et `executer` sont simulés. Il affirme que le filtre passé à `lire_images` contient `fps=30` et que `encodeur` reçoit 30. Dans le même test, vérifier le pas temporel `t = debut − preroll + n/30`.

## Cas limite fonctionnel (régression latente en aval)

- `executer_cadrage` (`image.py:715-737`) consomme l'intermédiaire `image-10bits.mp4` produit par la passe. Il calcule `debut`, `fin_montage`, `depart = f0 / IMAGES_PAR_SEC` et `-frames:v (f1 − f0)` avec **25 i/s figé**, et encode avec `-g 25`.
- Si la passe tourne à `imagesParSec=30`, chaque plan lit `f1 − f0` images à 30 i/s. Chaque plan est donc **≈ 17 % plus court** que prévu, et le montage se désynchronise du son monté (`-shortest` masque l'écart en tronquant).
- Le résultat de `executer_passe` ne rend même pas la cadence utilisée : `visages` rend bien `"imagesParSec"`, la passe non. Le studio n'a donc aucun moyen de la propager.
- À corriger, au choix :
  - (a) ajouter `"imagesParSec": cadence` au résultat de la passe, faire lire cette cadence par `executer_cadrage` (paramètre facultatif, 25 par défaut) et ajouter un test ;
  - (b) documenter et refuser explicitement l'enchaînement passe à N ≠ 25 suivie de cadrage.
- Même remarque, moins grave, pour `/son` : le résultat ne dit pas si le niveau a été normalisé. `niveauLufs` est rendu dans les deux cas, ce qui peut faire croire à un contrôle −14 LUFS passé. Ajouter `"normalise": normaliser` serait cohérent.

## Remarques mineures (non bloquantes)

- `filtre_chaine_pro(normaliser=True, mesure=None)` lève `ErreurTravail("inconnu", …)`. Ce chemin n'a pas de test, et il est inatteignable depuis `chaine_pro`.
- Les tranches gardées sur disque pour la reprise (`if os.path.exists(chemin): continue`) ne tiennent pas compte de la cadence. Un même dossier relancé avec une autre cadence mélangerait les tranches. Probablement sans effet, si le dossier est propre à chaque travail.
