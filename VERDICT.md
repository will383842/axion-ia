# relecture #4100 (gestes de la carte appel réel)

Tête relue : f956161629eb4980eada4b3c0e2cc6d397856d47 (branche claude/appel-reel-actions). Parties relues : les 4 derniers commits (60a6e56122, d783ec73b7, acc574e449, f956161629), soit ce qui s'ajoute à #4094.

## Verdict : BON AVEC RÉSERVES

Une réserve de gravité moyenne sur la règle « suiteAt jamais avant faitAt » ; le reste est conforme.

## Contrôles

- `tsc --noEmit` : propre.
- Vitest, dossier `demandes/appel` : 6 fichiers, 180 tests verts.
- `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts` : non joué (exclu de la config unitaire, demande une base).

## Points vérifiés

- Dates impossibles (30/02, 31/04, 24:00, heure sautée), futur, vide, forme illisible : refusées avec le code `saisie` (appel-actions.ts:80-92, aller-retour via `lireHeureParis`).
- Souhait à trois morceaux (`rien:budget:x`) : refusé, pas tronqué (appel-actions.ts:188).
- Chaque geste passe par `executer` (appel-actions.ts:102-135) : lien relu par `lireDossierParLien`, statut « signé », dossier non restreint, puis `refusActeEnEmprunt(..., "geste_appel")` → code `emprunt`.
- Un apporteur n'agit pas sur la demande d'un autre : `findFirst({ id, apporteurId: dossier.id })`, identité jamais prise du formulaire.
- Rien n'est branché : aucun import hors du dossier `appel/` ; le moteur par défaut (`gestes.ts`) répond toujours « indisponible » et n'écrit rien. Aucun poids client ajouté (l'îlot `use client` n'est importé nulle part).
- Message après clic : tout refus connu se voit (`bandeauResultat`, repli sur le texte de l'état fermé ou « pas enregistré »).

## Réserves

1. **Moyenne : `suiteAt` peut précéder `faitAt`.** appel-actions.ts:177 et 190-193 : `suiteAt` = jour prévu à 12:00 (Paris) et le refus ne compare que les jours (`jour < jour du fait`). Essai réel : fait le 15/01 à 15:00, date prévue le 15/01 → accepté, `faitAt` 14:00Z, `suiteAt` 11:00Z (avant le fait). Un test (`appel-actions.spec.ts`, « date prévue le jour même du fait : acceptée ») l'entérine avec un fait à 16:00. Correction : refuser `suiteAt < faitAt`, ou placer `suiteAt` à max(12:00, faitAt), ou faire contrôler cela par le moteur et l'écrire dans le contrat.
2. **Faible : le test de propriété de la demande ne prouve rien.** Le mock de `prisma.teamMemberDemande.findFirst` ignore `where` ; retirer `apporteurId: dossier.id` laisse 49 tests sur 49 verts (mutation survivante). Le code est juste, mais seul le test d'intégration (non joué ici) le protège. Ajouter une assertion sur l'argument `where`.
3. **Faible : pas de message visible** quand le débit est dépassé, que le lien est invalide, que le dossier est restreint ou non signé : `lancer` ne redirige pas (aucune adresse sûre). Voulu et documenté, mais le clic ne montre alors rien.

## Mutations (appel-actions.ts, arbre remis propre)

| Mutation                            | Résultat               |
| ----------------------------------- | ---------------------- |
| futur autorisé                      | tuée (2 tests)         |
| aller-retour de la date retiré      | tuée (9 tests)         |
| trois morceaux autorisés            | tuée (2 tests)         |
| contrôle d'emprunt ignoré           | tuée (2 tests)         |
| date prévue avant le fait autorisée | tuée (1 test)          |
| `apporteurId` retiré du `where`     | **survit** (réserve 2) |
