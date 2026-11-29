VERDICT OK sha=4dd6362c (R1) — 2 fichiers (+696, ajouts seuls : enveloppe-video.ts + son test), vitest 63/63, 3 mutations tuées (écart de fusion < → <=, seuil 60 % > → >=, fin de pose ceil-1 → floor), aucune erreur tsc dans les fichiers touchés.

Tête vérifiée : 4dd6362c73e8df387bc54a4f7139c536597ea4db (pas de « TÊTE CHANGÉE »).

Périmètre : seuls `src/briques/rythme-video/enveloppe-video.ts` et `tests/briques/rythme-video/enveloppe-video.test.ts`, deux fichiers nouveaux. Rien dans .github/**, deploiement/**, outils/gardes/**, scripts/echecs-connus.json, aucun secret. Cohérent avec le nom de la branche. Aucun fichier existant modifié.

Lecture du code : fonction pure et totale (entrées non tableaux, descripteurs illisibles, durée ou cadence invalides gérés). Fusion avant bornage, rognage 0,8 s / 1 s (constantes réimportées du zoom gratuit), seuil 60 % jugé après rognage. Tri déterministe. Les poses reçues ne sont pas modifiées (`fusion.push({ ...plage })`).

Tests : chaque règle a un test nommé (portées, images exactes 100–149, fusion à 0/1/2 vs 3 images, zones interdites, bornage vidéo, 60 % exact vs +1 image, 9:16 / 16:9, totalité, pureté).

tsc : `tsc --noEmit` (6 Go de tas) rend des erreurs déjà présentes dans d'autres fichiers (docs/, studio-rendu/, tests/ divers) ; aucune ne mentionne enveloppe-video. Je n'ai pas lancé tsc sur origin/master pour comparer : « aucune erreur neuve » repose sur l'absence d'erreur dans les fichiers touchés.

REMARQUES NON BLOQUANTES :

- Aucune fiche fournie : impossible de vérifier que « les tests de master que la fiche dit figer » sont élargis. Le diff ne touche aucun test existant.
- Mutation sur `ips` (cadence valide différente de 25) non essayée ; le test « cadence illisible : retour à 25 i/s » couvre le repli seulement.
- Égalité de début entre deux poses : départage par fin puis id, à figer par un test dédié si la fiche l'exige.
