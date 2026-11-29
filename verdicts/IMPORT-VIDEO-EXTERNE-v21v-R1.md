VERDICT OK sha=e00c5d16 (R1) — 13 fichiers (591+/7-), aucun fichier interdit ; tests/import-video-externe.test.ts 25/25 + 43 fichiers voisins verts ; tsc sans erreur neuve ; aucune mutation lancée

Tête vérifiée : e00c5d1688c0b232dd24c02b6c314453e9039e9c (pas de « TÊTE CHANGÉE »).

## Périmètre

- 13 fichiers, tous sous `src/` et `tests/` (1 test neuf). Rien dans `.github/**`, `deploiement/**`, `outils/gardes/**`, `scripts/echecs-connus.json`, aucun secret. Cohérent avec le nom de la branche. Aucun test de master n'est modifié (`tests/` : un seul fichier neuf).
- Diff lu en entier : `domaine/import-video-externe.ts` (règles pures), `services/import-video-externe.ts` (création vidéo/version/sortie), garde `estVideoImportee` ajoutée dans `lancerSousVerrou`, `estimerRetoucheVideo`, `retoucheSousVerrou`, `estimerReexport`, `reexportSousVerrou`, `exemplesModification`, `proposerModification`, `videoEnEssai`, `commandeEnEssai`, et l'interface (bouton, action serveur, masquage de « Demander une modification »).

## Exécutions (Studio cloné dans un répertoire temporaire ; installation avec un magasin pnpm local, le magasin par défaut étant en lecture seule)

- `npx vitest run tests/import-video-externe.test.ts` : 25 passés / 25.
- 44 fichiers voisins (fabrication, argent, retouche, sous-titres, réseaux, boucle, pause…) : 516 passés, 1 échec : `tests/reseaux/instantane-tables-formats.test.ts` (BUF-02, `publicationEditorialeAutorisee` introuvable). **Même échec sur `origin/master`** : préexistant, sans lien avec cette branche.
- `npx tsc --noEmit -p .` (tas relevé à 12 Go, la valeur par défaut dépasse la mémoire) : 158 erreurs sur la branche, 162 sur master, toutes dans `tests/**` ; aucune dans les fichiers touchés.

## Promesse → test nommé

- format refusé / accepté mp4-mov-webm / MIME vide et x-m4v : « refuse un format inconnu », « accepte mp4, mov et webm », « tolère un type MIME vide… ».
- bornes taille / durée (incluses) : « refuse un fichier trop lourd… », « bornes exactes (incluses) ».
- case « Je valide » exigée avant tout, fichier non lu : « sans case cochée rien n'est créé », « sans case cochée, le fichier n'est même pas lu ».
- session exigée ; fichier réellement arrivé / bonne destination / bonne entité : « l'import exige une session », « refuse un fichier envoyé pour une autre vidéo… ».
- vidéo créée prête/validée, sans mention IA, une sortie ; une ligne « À publier » par réseau ; réseaux inconnus ignorés ; titre coupé à 120 ; ratio déduit : tests dédiés.
- jamais un essai (commande et vidéo), aucun blocage sur la ligne, aucun fournisseur payant appelé : trois tests du bloc « la vidéo importée n'est pas un essai » + « aucun fournisseur payant n'est appelé ».
- refus de retouche, modification, réexport, nouvelle fabrication, estimations, exemples, sans version ni travail ni fournisseur créé : « une vidéo importée ne peut être ni retouchée ni refabriquée ».

## Cas limites examinés, sans défaut réel

- Une vidéo de simulation reste un essai (`commandeEnEssai` vérifié par le test).
- `exemplesModification` : le refus « importée » passe après `preparerReglagesMoteur` (lecture de réglage, sans effet) — correct.
- Le refus est placé avant tout paiement/création dans chaque chemin de refabrication.

REMARQUES NON BLOQUANTES :

- La durée vient du navigateur (`dureeSec`) et n'est pas recontrôlée côté serveur sur le fichier : un client malveillant peut annoncer 30 s pour une vidéo de 20 min. La taille (1 Go) est bien bornée côté serveur ; prévoir une lecture réelle de la durée (ffprobe) en PR de suivi.
- Le même `fichierId` peut être importé deux fois (deux vidéos pour un fichier) : pas de garde anti-doublon ni de test.
- Pas de test du composant `ImporterVideo.tsx` ni de l'action `importerVideoAction`.
- Pas de test du masquage de « Demander une modification » dans `videos/[id]/page.tsx` (la garde de service, testée, protège de toute façon).
- Mutations non lancées (le test « l'origine importée suffit à écarter l'essai, même si la commande est illisible » couvre néanmoins la branche ajoutée à `videoEnEssai`).
