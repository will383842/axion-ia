# Verdict de relecture E (une passe, 16/12)

## seo/p-autonomie-3 — A REPRENDRE
Agent sans jeton (`contents: read`, `persist-credentials: false`), poussée par un job séparé qui vérifie noms, nombre, liens et chemins : conforme. Défaut corrigé (cae13498c3) : l'agent pouvait écrire dans GITHUB_ENV/GITHUB_PATH de son étape et piéger l'étape « Poster le rapport », qui tient le jeton ; ces fichiers sont vidés à la sortie de l'agent, test ajouté. **Reste (sécurité, avant tout allumage)** : Edit/Write peuvent modifier le code des actions déjà téléchargées (`_actions`, fin de setup-node, sauvegarde du cache) qui tourne ensuite avec le jeton du runtime (empoisonnement de cache). Pistes : `_actions` en lecture seule avant l'agent, ou étapes d'après dans un autre job. À confirmer au passage à blanc : écriture de `$RAPPORT_FICHIER` hors du dossier de travail. Non joué : passage à blanc, actionlint, shellcheck.

## seo/r8 — CORRIGEE
Sonde des redirections déclarées : 1 saut, bon statut, cible 200 indexable, 5xx = « non lu », plafond de sources. Défauts corrigés (9b8ba01ed6) : `max-image-preview:none` pris pour un noindex, meta robots mal lue (ordre des attributs, `none`, `googlebot`) — reprise des fonctions de `coherence-plan` ; `Location` vers un autre hôte acceptée. 2 tests, 68 verts. Non joué : relevé réel (à regarder si les `Location` sortent en http).

## seo/p-gsc-11 — CORRIGEE
Deux lignes de fiche en fin de liste, formulaire à jour. Défaut corrigé (ded2c5972d) : le test « fiche ancienne à 14 lignes » passait toujours ; lien du rapport Pages ajouté à `motifsAValider`. Reste : la liste « à valider » n'est branchée sur aucun écran (critère de fin non atteint).

## seo/p-images-4 — CORRIGEE
Défauts corrigés (400f303992), chacun testé : attributs HTML non décodés (images `/_next/image` jamais pesées), faux « srcset absent » dans `<picture>`, faux « LCP sans fetchpriority » avec `preload` de Next 16. Non joué : Playwright, réponse HEAD de `/_next/image` en prod.

## seo/p-images-5 — BONNE
Nouvel `.avif` identique à l'ancien (toujours servi), plans d'images migrés, 269 tests verts. Reste : `presse/page.tsx` (JSON-LD) et la route OG lisent encore l'ancien `.jpg` ; le détecteur de doublons n'est appelé par aucune tâche.

## seo/g2-2 — CORRIGEE
G2-1 conforme (éteint sauf `"true"` exact, URL fixe, délai, libellé borné). Défauts G2-2 corrigés (31a191a55e) : tout l'historique traité au lieu du mois (tickets en masse au premier passage, réapparition au-delà de la mémoire) ; page au format changé = « 0 entrée » muet, désormais motif `format_inconnu`. 3 tests. Reste : nom d'interrupteur posé avant G2-6, tickets non affichés, alerte hors `CONTENT_PILOTAGE_ALERTES`. Non joué : pages réelles de Google (proxy).

## seo/p-sitemap-2 — CORRIGEE
Corrigé (29cc2009a7) : erreurs de types (état JSON Prisma, mocks) qui auraient rougi Gate A ; lecture HTTP non bornée (nouveau `plans-du-site/lecture.ts`, arrêt à 64 Mo) ; « plan orphelin » qui ne pouvait jamais alerter ; SHA servi dans l'alerte « plan perdu ». Écarts de P-sitemap-1 signalés, non corrigés : plafonds internes inventés au lieu d'être lus dans le code, alerte « troncature probable » absente.

## seo/p-sitemap-3 — CORRIGEE
Corrigé (9eb4308842) : un plan illisible un jour perdait sa mémoire de dates ; type `lastmods`. Reste : correction de `sitemap-index.xml` (date = max du contenu) et dates ISO de `sitemap-blog.xml`.

## seo/p-sitemap-7 — CORRIGEE
Corrigé (516a0f34c0) : images Unsplash comptées à part sans alerte quotidienne ; plan d'images reconnu par son chemin (doublon carrières vu) ; balises ignorées par Google et `loc` en majuscules ou > 2 048 caractères ajoutées. Reste : hreflang qui ne se liste pas lui-même, recette « réactivation EN », corrections de code des plans.

Non joué partout : `tsc` complet et suite entière (mémoire), build, `pre-pr`. Tests ciblés, Prettier et ESLint verts sur chaque branche.
