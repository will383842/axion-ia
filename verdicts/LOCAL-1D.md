# LOCAL-1D : corrections de la relecture Opus (PR #4382)

**Le code est corrigé et commité en local, mais PAS poussé** : le commit `453b02156d` (sur `claude/local-socle`, local seulement) attend un push.

## Fait (dossier `src/server/equipe/fiche-departement/` et ses tests)

1. Listes plafonnées : `controlerFiche` coupe chaque liste à `MAX_LISTES` (nouveau, dans `schema.ts`, repris par `FicheDepartementSchema`) ; `essais` borné à 0-100 ; `enregistrerFiche` refuse `raison: "forme_invalide"` toute fiche rejetée par le schéma. Tests : 13 villes coupées à 12 et relisibles ; écriture refusée.
2. Secteur prouvé : table fermée `MOTS_SECTEURS` (schema.ts, 16 secteurs) ; motif `secteur_absent_de_l_extrait`. Fixtures corrigées : un extrait propre à chaque secteur.
3. Plafond par appel : avant chaque reprise, pire total (coût atteint + entrée estimée du corps à 3 car./jeton + lectures restantes × 15 000 + sortie max + recherches restantes) doit tenir sous le plafond. `ErreurRecherche.coutAuMoinsUsd` = max(pire total, coût atteint) sur coupure : l'appelant doit écrire `max(réservé, coutAuMoinsUsd)` (lot orchestrateur, hors dossier de ce lot).
4. « 7,0 % » accepté pour une valeur entière ; crédit épuisé après la première réponse : clé figée marquée « épuisée » dans l'état partagé (index retrouvé par `listerCles`).

## Résultats réels

- `pnpm vitest run src/server/equipe/fiche-departement` : 5 fichiers, 181 tests verts.
- `tsc --noEmit` : 0 erreur. Prettier propre. Pre-commit : passé.

## BLOQUÉ : push refusé par le hook pre-push (jamais contourné)

`git push origin claude/local-socle` échoue (code 1) : `affiche-journee-ia.spec.tsx` (zone de sécurité) lève « pdftotext (poppler-utils) absent ». Cause : outil absent du runner, sans lien avec ce lot ; pas de sudo. Commande refusée, mot pour mot :
`git push origin claude/local-socle` (hook husky pre-push, « husky - pre-push script failed (code 1) »).
Il faut installer poppler-utils ou pousser depuis un poste qui l'a. `--no-verify` / `HUSKY=0` non utilisés.

## Incertains

- Le pire coût d'entrée est une estimation par excès (3 car./jeton), pas une mesure.
- Mots-clés de secteurs : à relire par un humain (peuvent refuser un extrait légitime).
- Notes seulement : `MOTIF_SIREN` refuse un grand montant groupé par 3 ; `lireEtatFiche` null sur panne ; deux recherches simultanées possibles (prévoir un `jobId` par code) ; adresse après redirection `web_fetch` à vérifier sur appel réel.
- `schema.ts` : le diff paraît plus gros que prévu (table de mots + reformatage Prettier).
