VERDICT : À CORRIGER

# Relecture finale du socle de la fiche locale (PR #4382), branche `claude/local-socle` @ f776be4530

Lancé : `pnpm vitest run src/server/equipe/fiche-departement` → 6 fichiers, 174 tests verts. `pnpm exec tsc --noEmit` → 0 erreur.
Tests existants touchés par le diff (interrupteurs, commande `interrupteur`, registre de la console, page Interrupteurs) : 4 fichiers, 73 tests verts. Aucun de ces tests ne devrait échouer en CI.
Vérifié et tenu : rotation commune utilisée sans être modifiée (`anthropic-rotation-partagee.ts`, `anthropic-keys.ts` hors diff), clé figée après la première réponse réussie, trois clés indisponibles = `cles_indisponibles` non facturable ; réservation sous verrou consultatif ; écriture sous verrou par slug, `published`/`archived`/`deletedAt` jamais réécrits, `expiresAt` jamais posé ; https seul, sous-domaines imitateurs refusés (`insee.fr.x.com`, `xgouv.fr`) ; aucune surface publique ne lit la fiche (sitemap, RSS, `/connaissances`, entrées liées et `kb-client` filtrent tous `audience`/`confidentiality` = `public`) ; aucun secret ni texte de réponse dans les erreurs.

## Bloquants

1. **Une fiche publiée peut être illisible pour toujours.** `controle.ts:447-473` (et 388, 407, 477) : aucun plafond de nombre ; `schema.ts:205-208` en impose un (8 secteurs, 12 métiers, 12 villes, 10 chiffres) et `stockage.ts:123-183` écrit sans valider. Cas mesuré : 15 villes du référentiel → `controlerFiche` les garde toutes, `lireFicheJson` rend `null`. Les villes n'exigent aucune preuve et il y a 17 secteurs connus : le cas est probable. Avec les seuils atteints, la fiche part en `published`, `lireFichePubliee` rend `null` et la règle « publiée jamais remplacée » bloque le département sans signal.
   Correction : couper chaque liste au maximum du schéma dans `controlerFiche`. Puis, dans `enregistrerFiche`, refuser (`raison: "forme_invalide"`) toute fiche que `FicheDepartementSchema` rejette. Borner aussi `essais` (`.max(100)`, idem). Ajouter un test « 13 villes ».

2. **Un secteur peut être publié sur une source qui n'en parle pas.** `controle.ts:389-404` : seul `verifierPreuve` est appelé. Rien ne relie l'extrait au secteur choisi, alors que métiers (`metierDansTexte`) et chiffres (mot-clé) le sont. Le test `controle.spec.ts:642` publie trois secteurs différents sur le même extrait de métier. N'importe quel passage qui nomme le département suffit donc à afficher « Santé & Biotech » comme secteur du département.
   Correction : une table fermée de mots-clés par secteur (comme `REGLES_CHIFFRES.mots`), dont un au moins doit figurer dans l'extrait. Un test : secteur refusé si l'extrait ne cite pas le secteur.

3. **Le plafond par appel n'est pas une borne, et une coupure à la reprise compte trop peu.** `appel-recherche.ts:466-471` compare le coût DÉJÀ atteint au plafond avant une reprise, jamais le coût du tour suivant. Ce tour renvoie toute la suite (jusqu'à 6 lectures de 15 000 jetons) et peut ajouter beaucoup. Cas : trois tours à 90 % du plafond, la quatrième demande part puis est coupée (délai, 5xx). `coupure` = vrai et la ligne reste au plafond par appel (`plafonds.ts:173-192`) alors que la dépense réelle le dépasse. Le compteur jour/mois sous-compte, contraire à « on compte trop, jamais trop peu ». Sans coupure, le solde réel dépasse le réservé : jour et mois peuvent être franchis d'un tour.
   Correction : avant chaque reprise, exiger `cout(usage) + coutMaxTour ≤ plafondParAppelUsd`, où `coutMaxTour` est le pire cas du tour : entrée estimée de la suite + lectures restantes × `JETONS_PAR_LECTURE`, `MAX_TOKENS` en sortie, recherches restantes × prix. Sur coupure, écrire `max(réservé, cout(usage) + coutMaxTour)` au lieu de laisser la réservation.

## Petits

- `controle.ts:302-313` : valeur entière et extrait « 7,0 % » (chômage) → refusé, car seul `toFixed(1)` des non-entiers est essayé. Essayer aussi `toFixed(1)` quand `regle.entier` est faux.
- `controle.ts:218` : `MOTIF_SIREN` prend tout nombre de 9 chiffres groupés par 3 (« 12 345 678 901 »). Un extrait officiel avec un grand montant est refusé. C'est rare sur les indicateurs retenus, à garder en tête.
- `appel-recherche.ts:404` : un crédit épuisé APRÈS la première réponse (clé figée) n'est pas marqué dans l'état partagé. L'appel suivant retente cette clé (refus 4xx, sans coût). Appeler `etat.marquer` dans ce cas.
- Pour l'orchestrateur (lot suivant) : `lireEtatFiche` rend `null` sur panne de base, à ne pas lire comme « pas de fiche » (sinon recherche payante). Rien n'empêche deux recherches simultanées sur le même département (double dépense, bornée par les plafonds) : prévoir un `jobId` unique par code.
- Non vérifiable dans le code : l'adresse rendue par `web_fetch` après une redirection est-elle l'adresse finale ? Le contrôle se fie à `c.url`. À vérifier sur un appel réel avant l'allumage.
