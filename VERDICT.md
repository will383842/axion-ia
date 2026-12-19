BON AVEC RÉSERVES

# Relecture PR 4109 — relances suspendues pendant l'offre appel

**Tête relue :** `701536d0093b96f839ab8381dc439410b9c705cb` (branche `claude/relances-suspendues-appel`).
**Base réelle :** `claude/lecteurs-regime-appel` (`888ac5c6c9`), pas `main` (PR empilée sur #4093). Delta propre : `relances.ts` (+42/−2) et `relances.spec.ts` (+86).

## Contrôles joués
- `tsc --noEmit` : vert. `vitest related` sur `relances.ts` : 6 fichiers, 107 tests verts.
- Interrupteur `equipe.relances_entreprise` : non touché, lu comme avant ; éteint, le passage sort avant toute lecture de la base. Régime autre que `appel_v4` : inchangé (`offreOuOptionOuverte` et `repriseTropRecente` rendent `false`).

## Exactitude
- Aucune relance ne part pour une demande suspendue : dans la boucle, une ligne suspendue ne peut atteindre l'envoi (`relances.ts:224` saute, ou arrête puis `continue`). Vérifié.
- Aucune relance légitime perdue : une ligne sautée n'a posé aucun marqueur ni arrêt, elle est revue au passage suivant. Offre échue : reprise le premier jour ouvré (Paris) après la fin (`relances.ts:91-110`), week-end et fériés passés par `ajouterJoursOuvres`. Fin à l'heure pile = échue. Colonne absente : sortie silencieuse.

## Mutations (3 + 1)
| Mutation | Résultat |
|---|---|
| retirer `repriseTropRecente` (l. 238) | rougit (2 tests) |
| comparer au jour de fin au lieu du jour ouvré suivant (l. 110) | rougit (2 tests) |
| retirer le saut pendant l'offre (l. 224) | rougit (3 tests) |
| **laisser tous les arrêts passer pendant l'offre** (l. 224 : liste `visio/joint/rappele/opposition` remplacée) | **ne rougit PAS** |

## Constats
1. **`relances.spec.ts` (bloc l. 461-545) : la règle « clôture, archivage, réponse hors circuit n'arrêtent pas pendant l'offre » n'est gardée par aucun test.** Une régression qui poserait ces arrêts pendant l'offre passerait au vert. Correctif : trois tests (demande clôturée, archivée, `reponduHorsCircuitAt` pendant l'offre : `update` et `enqueue` jamais appelés ; puis, offre échue, arrêt posé).
2. `relances.ts:224` : `"joint"` est dans la liste mais inatteignable pendant la suspension, car `offreOuOptionOuverte` rend déjà `false` dès qu'une issue d'appel existe (l. 70). Sans effet faux, mais le test « client joint par Axion-IA.com » manque aussi. Correctif : ajouter ce test (l'arrêt `joint` est posé) ou retirer `"joint"` de la liste.
3. Point à confirmer avec le responsable : toute issue d'appel (y compris « pas joint ») ferme la suspension (l. 70, héritage de #4093). Une relance peut donc partir pendant une option encore ouverte si l'équipe a noté « pas joint ». À valider comme voulu ; sinon restreindre à `joint`.
4. Nit `relances.ts:91-110` : `repriseTropRecente` ignore `repriseAt` ; une levée anticipée suivie d'une fin d'offre le jour même retient une relance jusqu'au jour ouvré suivant. Sans gravité.

Textes : aucune chaîne visible ajoutée (modification de logique). Pas de mot technique à signaler.
