# LOCAL-1E : plafond par appel borné (point 3)

Branche `claude/local-socle`, commit b9eda433a3, poussé (dossier `fiche-departement` seul).

## Fait

- `appel-recherche.ts` : `pireCoutTour` = suite renvoyée (entrée + sortie du dernier tour) + lectures restantes × `JETONS_PAR_LECTURE` + `MAX_TOKENS` en sortie + recherches restantes payées. Avant chaque reprise : coût atteint + pire coût du tour ≤ plafond par appel, sinon `plafond_appel` (arrêt propre, usage rendu).
- Sur coupure, `ErreurRecherche.coutAuMoinsUsd` = coût atteint + pire coût du tour coupé.
- `plafonds.ts` : `solderCoupureFiche(id, réservé, coutAuMoins)` écrit max(réservé, coût au moins) ; ne lève pas. C'est l'appelant qui enregistre la dépense (l'orchestrateur n'existe pas encore : il devra l'appeler sur `coupure` = vrai).
- Tests ajoutés : pire coût du tour ; refus de reprise quand atteint < plafond mais pire tour > plafond ; reprise permise sous la borne ; erreur de coupure à la reprise chiffrée ; écriture jamais sous le réservé (réservé > coût) et au moins la dépense réelle (coût > réservé).

## Résultats réels

- `pnpm vitest run src/server/equipe/fiche-departement` : 5 fichiers, 179 tests verts (174 avant, +5).
- Hook pre-commit : typecheck vert. Push avec `CLAUDE_CODE_REMOTE=true` : réussi.

## Points incertains

- L'estimation d'entrée du tour suivant ignore le texte des résultats de recherche (non mesurable avant l'appel) : la borne est stricte sur le reste, pas absolue.
- Sans reprise (tour 0), la réservation couvre déjà le maximum ; `coutAuMoinsUsd` y est calculé mais le max avec le réservé s'applique.
- Le premier `git switch` a échoué (index sale) et un premier commit a été refusé par commitlint (en-tête de 106 caractères) ; repris sur la bonne branche avec un en-tête court. `.github/workflows/claude-credit-api.yml` est en lecture seule dans le bac à sable : laissé modifié et non commité.
- `pnpm-lock.yaml` : pas de différence constatée, aucune réinstallation.
- Autres points de LOCAL-1-OPUS (1, 2, petits) hors de ce lot.
