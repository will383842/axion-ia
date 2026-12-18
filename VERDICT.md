# VERDICT PR #4034, angle tests d'horloge : A CORRIGER (tests incomplets ; code juste)

## Code
`src/lib/equipe/garde-demande.ts:96-98` est juste. Un oracle indépendant (jours ouvrés recalculés, 2026 et 2027 entiers, 6 instants par jour : 00:00, 08:59, 09:00, 15:59, 16:00, 23:59, soit ~2 100 cas) donne 0 écart. Cela couvre les 11 fériés des deux années, leurs veilles et lendemains, les vendredis après 16 h, et les passages à l'heure d'été et d'hiver (29/03/2026, 25/10/2026, 28/03/2027, 31/10/2027). Les bornes UTC ms (07:59:59.999Z / 08:00Z) sont bonnes.

## Mutation (ancienne règle remise)
Retirer le bloc `if (ouvert && msDuJour < DEBUT_FENETRE…)` fait rougir plus de dix cas : 08:59, lun 08:59, mar 00:00, jeu 02:00, 26/03, 30/03, 25/10, 02/11 et le test UTC. Les mutations « sans `ouvert` » (férié, samedi et dimanche avant 9 h) et « 18 au lieu de 11 » rougissent aussi. Le test est bien lié à la nouvelle règle.

## À corriger
1. `src/lib/equipe/__tests__/garde-demande.spec.ts:~52` : le libellé « lendemain de férié ven 02/01/2027 » est faux, car le 02/01/2027 est un SAMEDI. Le cas ne teste donc pas « lendemain de férié ouvré avant 9 h ». Ajouter un vrai cas : mar 02/06/2026 ou ven 07/05/2027 (lendemain d'Ascension) à 08:30 → même jour 11:00.
2. `garde-demande.spec.ts` (CAS) : les passages 2026 ne sont pas testés (29/03/2026 et 25/10/2026). Seuls 2027 sont couverts.
3. `garde-demande.spec.ts` : fériés non testés, avant 9 h comme après 16 h : lundi de Pâques 06/04/2026 (et 29/03/2027 directement), 1er mai, 8 mai, Ascension 14/05/2026, lundi de Pentecôte 25/05/2026 et 17/05/2027, 14 juillet, 15 août (sam 2026, dim 2027), 1er novembre, 11 novembre. Seuls 25/12, 01/01 et l'Ascension 2027 (10:00) sont couverts. Un `it.each` sur `joursFeriesFrance(2026|2027)` à 08:30 → jour ouvré suivant 11:00 est la solution robuste.
4. `garde-demande.spec.ts` : aucune veille de férié ouvrée avant 9 h (ex. jeu 24/12 08:30 → 24/12 11:00 ; lun 05/04/2027, la veille ne comptant pas, etc.) ni de vendredi avant 9 h suivi d'un week-end (ven 08:30 → ven 11:00, jamais lundi). Ajouter les deux.
5. `garde-demande.spec.ts` : les 08:59 / 09:00 / 15:59 / 16:00 ne sont jamais testés en ÉTÉ (CEST) ni le jour d'un changement d'heure en semaine (impossible : toujours dimanche). Ajouter 08:59 et 09:00 CEST avec instants UTC explicites (ex. 2027-06-15T06:59:59.999Z → 08:59 CEST → 09:00Z ; 07:00Z → 18:00 CEST = 16:00Z) : seul le test UTC d'hiver existe.
6. Hors périmètre test mais incohérent avec la nouvelle règle : `src/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/avenant.ts:17-18` dit toujours « tout autre moment : 11 h le jour ouvré suivant » (donc avant 9 h → suivant) ; `src/server/equipe/demandes/console.ts:85` commente l'ancienne règle. À aligner, ou à confirmer avec Will si l'avenant signé prime.
