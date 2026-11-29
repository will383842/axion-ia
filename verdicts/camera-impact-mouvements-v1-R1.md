VERDICT OK sha=927df008 (R1) — 3 fichiers neufs (zooms-impact.ts, mouvements-continus.ts, camera-rythme.test.ts), 13/13 tests verts (vitest), tsc sans erreur sur les fichiers touchés, aucune mutation lancée

Tête vérifiée : 927df008f3d5 (conforme). Diff : +449 lignes, 3 fichiers neufs, rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json ; aucun secret ; aucun fichier existant de master modifié (donc aucun test de master à élargir).

Environnement : `pnpm install` impossible (magasin pnpm en lecture seule, EROFS). Dépendances du Studio non installées ; vitest et tsc lancés avec les binaires et le `node_modules` du dépôt axion-ia (lien symbolique). `tsc --noEmit -p .` : filtré sur les 3 fichiers touchés, zéro erreur. Le décompte global des erreurs du projet n'a pas été mesuré (lancement interrompu), donc « aucune erreur neuve » n'est prouvé que pour ces fichiers.

Lecture du code :

- Pièces pures, éteintes (`*_ACTIF = false`), non branchées. Aucun réseau, horloge ni aléa.
- zoomsImpact : durée ≥ 2 s, début qui recule près de la fin, plan large ≥ 1,5 s entre deux zooms, densité par niveau, entrées invalides (NaN, undefined, inversés, hors vidéo), clés héritées (`constructor`) gérées par `Object.hasOwn`. Sorties triées, sans chevauchement, dans [0, durée].
- mouvementsContinus : plan large (100) seulement, plan ≥ 1,5 s, densité 4 s / 8 s, sobre et aucun vides, mouvement borné à son plan, +3 %/s donc conforme à `verifierGrammaire`.
- Pas de défaut réel trouvé.

Tests nommés qui prouvent les promesses : éteint par défaut ; bornes littérales ; durée/dans la vidéo/plan large/densité (5 s et 180 s) ; cas du zoom long ; densité dynamique > standard > sobre ; appliquerZooms ≤ 115 % dans les deux ratios ; totalité sur entrées invalides ; déterminisme ; mouvements (1 s, +3 %, pas sur plan serré ni < 1,5 s) ; densité des mouvements par niveau ; montage réel deux ratios ; grammaire sans écart.

REMARQUES NON BLOQUANTES :

- Aucune mutation lancée : trous probables à vérifier en suivi (tolérances 1e-9 ; `p.taille !== 100` ; ordre du tri interne de `mouvementsContinus`).
- Le test « grammaire » nomme « chaque niveau » mais n'applique les zooms qu'au niveau dynamique ; varier le niveau des zooms dans une PR de suivi.
- Mouvements : pas de test d'un plan à cheval sur deux zooms d'impact ni de plans non contigus avec trou ; non nécessaire tant que la pièce n'est pas branchée.
- tsc global du Studio à relancer en CI avec les vraies dépendances.
