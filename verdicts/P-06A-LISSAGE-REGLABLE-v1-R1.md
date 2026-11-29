VERDICT OK sha=61f12a0a (R1) — 2 fichiers (studio-aligneur/aligneur/image.py, tests/test_p06a_lissage.py), 16 tests P-06a verts + suite aligneur 138 OK (23 skipped), 3 mutations tuées (défaut 0,5→0,4 ; retrait du clip à 1,0 ; borne haute 1→2)

Tête vérifiée : 61f12a0aed823b91d2719a82db2b964dc49c0dd2 (conforme).

- Périmètre : +300/−4, seulement `image.py` et le nouveau test ; rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret. Cohérent avec le nom de branche.
- Défaut inchangé : `k = clip(peau*0.5*min(mine,1.2), 0, 1)` ; avec 0,5 le maximum est 0,6, donc le clip n'altère pas le comportement d'origine (test `test_0_5_est_identique_a_l_absent`, égalité exacte).
- Validation : absent/None → None ; bool, chaîne, NaN, ±inf, hors 0–1, liste/dict → `ErreurTravail("refuse", non réessayable)`, avant tout travail.
- Résultat : `lissagePeau` rendu seulement si fourni.
- Tests lancés avec numpy + opencv-headless installés dans un venv (sinon 23 tests sautent) via `python -m unittest` (le Studio est en Python : vitest/tsc sans objet pour ce diff).

REMARQUES NON BLOQUANTES :

- Aucun test ne compare `Passe.visage` à une sortie de référence de master (golden) : l'identité du défaut repose sur 0,5 ≡ absent et sur le calcul de `k`.
- La reprise `if os.path.exists(chemin): continue` ne tient pas compte de la valeur de lissage (même limite déjà présente pour la cadence) ; à voir en PR de suivi.
- Le test de valeur invalide dans `executer_passe` n'a pas de cas `inf`/liste (couvert au niveau de `lissage_peau`).
