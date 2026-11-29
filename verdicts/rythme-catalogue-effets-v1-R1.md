VERDICT OK sha=159eadbb (R1) — 5 fichiers (+1048/-0, tous sous src/briques/rythme-video et tests/briques/rythme-video), vitest 2 fichiers/58 tests verts, tsc sans erreur neuve sur les fichiers touchés, aucune mutation lancée.

Tête vérifiée : 159eadbbade68b0cd1bd89d179743a2b3c2f75b6 (conforme).

Périmètre : correspondances.ts, effets/catalogue.ts, effets/contrat.ts + 2 fichiers de test. Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret. Aucune ligne supprimée : aucun test existant de master n'est modifié ni élargi par ce diff.

Contrôles :

- vitest run tests/briques/rythme-video/ : 58/58 verts.
- tsc --noEmit (avec --max-old-space-size=6000, le défaut plante en mémoire) : seules erreurs = « Cannot find module 'remotion' » dans docs/ (préexistantes, hors diff) ; aucune dans les fichiers du diff.
- Code lu en entier : fonctions pures et totales (Object.hasOwn contre les clés héritées, défauts invalides → « standard », repli « sobre » pour les deux autres échelles), catalogue gelé en profondeur, 23 effets, 2 « pret » (coupe-franche, etape-fond-flou).
- Chaque comportement a un test nommé : table 4×3 crans, inconnu/undefined/null, clés héritées, défaut valide/invalide, totalité, 23 ids exacts et uniques, états, ratios 9:16 et 16:9 courte/longue, effetParId (inconnu, vide, hérité, non-chaîne), gel, forme exacte du contrat.

REMARQUES NON BLOQUANTES :

- Pas de fiche fournie : la liste exacte des 23 ids et des durées/motsMax n'a pas été comparée à la fiche ; les « tests de master à figer/élargir » n'ont pas pu être vérifiés (le diff n'en touche aucun).
- Les tests de correspondances sont dans contrat-effets.test.ts, pas dans un fichier nommé d'après correspondances.ts ; à renommer/séparer en suivi.
- Le test « ratios 9:16/16:9 courte/longue » vérifie surtout que le catalogue déclare ces ratios ; les durées 2000/2001 ne sont pas confrontées aux bornes dureeMs de chaque effet (aucune fonction de validation n'existe encore).
- Le paramètre `generateur` de niveauDepuisDosage est ignoré (documenté et testé) ; à reprendre si une fiche ultérieure lui donne un rôle.
- Aucune mutation lancée : à faire en suivi (ex. inverser equilibre→standard, retirer Object.hasOwn).
