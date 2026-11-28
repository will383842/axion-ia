VERDICT A CORRIGER sha=4491e8db (R1) : studio-aligneur/tests/test_p03a_options.py:150 (`_lire_images_vide`) — le double ne rend AUCUNE image et SONDE_PASSE.duree=1.0 donne une seule tranche (debut=0, preroll=0) : la boucle image par image de `executer_passe` (image.py:603-628 : preroll, t = … + n / cadence, a_mesurer, total, filtre d'écriture `t >= debut`) n'est jamais exécutée à 30 i/s ; 5 mutants y survivent. Ajouter un test nommé (ex. `test_30_ecrit_chaque_tranche_a_30_sans_les_images_de_preroll`) : sonde de ~31 s (2 tranches), double de `lire_images` qui rend des images (petites, ex. 4×2), `Passe`/`mesurer_image` doublés, puis vérifier à 30 i/s que la 2e tranche écrit exactement round(longueur×30) images (les 10 images de preroll ne sont pas écrites) et que `t` transmis à `passe.traiter` vaut debut − 10/30 + n/30.

Tête vérifiée : origin/video/P-03A-ALIGNEUR-OPTIONS-v1 = 4491e8db (« correctif DeepSeek (essai 3) »), 3 commits sur origin/master.

## Périmètre du diff (jugé sans fiche : le dépôt des plans est privé)

`git diff --stat origin/master...origin/video/P-03A-ALIGNEUR-OPTIONS-v1` : 4 fichiers, +528 / −39.

- studio-aligneur/aligneur/image.py (+58/−30) : `imagesParSec` (12 à 60, absent → 25) dans la passe, rendu dans le résultat, lu par le cadrage ; `commande_encodeur` extraite (pure).
- studio-aligneur/aligneur/media.py (+5/−3) : `filtre_preparation(…, images_par_sec=None)`.
- studio-aligneur/aligneur/son.py (+41/−6) : `normaliser` (booléen, absent → vrai) ; `commande_mesure_loudnorm`, `filtre_chaine_pro`, `commande_chaine_pro` extraites (pures).
- studio-aligneur/tests/test_p03a_options.py (+424) : 20 tests.

Petit et cohérent avec le nom de la branche. Aucun fichier sous .github/**, deploiement/**, outils/gardes/**, ni scripts/echecs-connus.json. Aucun secret.

## Tests lancés

Python 3.12 + numpy 2.1.3 (version de requirements.txt). Sans numpy, 12 des 20 tests sont SAUTÉS (`skipUnless(AVEC_NUMPY)`) : le vert « sans numpy » ne prouve que les fonctions pures.

- `python -m unittest tests.test_p03a_options` : 20 tests, OK, 0 saut.
- `python -m unittest discover -s tests -t .` (studio-aligneur) : branche 120 tests OK (29 sautés : dépendances lourdes absentes) ; origin/master 100 tests OK (29 sautés, les mêmes). Aucune régression, +20 tests.
- `tsc --noEmit` : non lancé, le diff ne touche aucun fichier TypeScript (4 fichiers .py) ; aucune erreur neuve n'est possible.

## Mutations (16 ; restauration vérifiée, arbre propre après coup)

Tuées (11) :
- M1 décor ramené à la cadence (`fps={cadence},` retiré) → test_decor_a_30_est_ramene_a_30_avant_la_decoupe.
- M2 `imagesParSec` retiré du résultat de la passe → 3 erreurs.
- M3 mesure loudnorm toujours lancée → test_faux_ni_mesure_ni_normalisation, test_faux_ne_lance_aucune_passe_loudnorm.
- M4 borne 60 exclue → test_bornes_12_et_60_acceptees.
- M5 garde de type du cadrage retirée → test_cadence_invalide_retombe_sur_25.
- M6 GOP de l'encodeur remis à 25 → 2 échecs.
- M7 `pieces_du_plan` sans cadence → test_decor_a_30.
- M13 durée du cadrage `cumul / 25` → test_apres_une_passe_a_30_utilise_30.
- M14 `normaliser` non câblé dans executer_son → test_faux_ne_lance_aucune_passe_loudnorm.
- M15 secours `preparer` sans cadence → test_secours_preparer_a_30.
- M16 valeur invalide acceptée au lieu d'être refusée → test_valeur_invalide_refusee.

SURVIVANTES (5), toutes dans la boucle image par image de `executer_passe` :
- image.py:603 `preroll = min(debut, PREROLL_IMAGES / cadence)` → `/ IMAGES_PAR_SEC` : OK.
- image.py:607 `a_mesurer` calculé à 25 : OK.
- image.py:608 `total` calculé à 25 : OK.
- image.py:611 `t = debut - preroll + n / cadence` → `/ IMAGES_PAR_SEC` : OK.
- image.py:628 progression `n % IMAGES_PAR_SEC` : OK (bénin).

Pourquoi c'est bloquant : `t` décide quelles images sont ÉCRITES (`if t >= debut - 1e-6`, image.py:621). À 30 i/s avec `t` calculé à 25 (M11), les images de preroll de chaque tranche après la première passent le filtre au mauvais moment : l'intermédiaire gagne ou perd des images à chaque tranche de 30 s, et l'image se décale du son tranche après tranche. Le code actuel est JUSTE (relu ligne à ligne), mais rien ne le protège d'une régression : la promesse centrale de l'option (« la passe à 30 i/s produit un intermédiaire à 30 i/s, juste ») n'a pas de test nommé qui la prouve. Les tests `PasseExecuteeImagesParSec` ne vérifient que la commande de l'encodeur et le filtre de lecture.

## Remarques non bloquantes (à garder en tête pour le lot de câblage)

1. Aucun appelant ne transmet l'option aujourd'hui : src/moteurs/montage-facecam/chaine.ts:712 (passe) et :777 (cadrage), declinaisons.ts:236 et :266 n'envoient pas `imagesParSec`. Le défaut à 25 est donc intact en production. Mais le jour où une passe reçoit 30, le cadrage DOIT recevoir `passe.resultat.imagesParSec` (chaîne ET déclinaisons), sinon il découpe un intermédiaire à 30 i/s en comptant à 25 : vidéo désynchronisée, sans erreur.
2. Asymétrie voulue mais risquée : la passe REFUSE une valeur invalide, le cadrage RETOMBE EN SILENCE sur 25 (image.py:697-699). Une passe à 30 suivie d'un cadrage qui reçoit "30" (chaîne) ou 30.0 donnerait la même désynchronisation silencieuse. Préférer un refus, ou au moins une trace dans le résultat.
3. `controles_machine` reste à 25 : image.py:855 (`imagesIsolees`, seuil de 3 images) et image.py:975 (écart de synchro rendu en « images » de 25 i/s). À une autre cadence, ces contrôles parlent en images de 25 i/s.
4. Les morceaux de décor restent encodés à 25 i/s (decor.py:59, 92, 99) et sont ramenés à la cadence par `fps=` dans le cadrage : timing juste, mais images dupliquées à 30 i/s (cadence non native). Acceptable tant que c'est su.
5. `normaliser=false` ignore aussi `voix.volume` (CIBLES_VOLUME) sans le dire : documenter ou refuser la combinaison.
