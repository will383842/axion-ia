# Contrôle de la PR « corrections avant allumage de la réception appel »

- **Tête relue** : `2542cc3dfb` (`claude/appel-avant-allumage`, PR #4213, brouillon), base `claude/appel-assemblage` (`0702600e3f`).
- **Nature** : vérification de l'auteur, faite avec les mêmes tests que la CI, pas une relecture indépendante.
- **Interrupteurs** : tous laissés éteints ; avec eux éteints, aucun e-mail, offre, attribution ni alerte ne change par rapport à la branche de départ. **Aucune migration.**
- **Réunion avec `claude/appel-retouches-finales`** : `git merge-tree` sans conflit.

## Conclusion

**BON AVEC RÉSERVES.** Les huit points sont traités et prouvés par un test qui rougit quand on retire la garde. Réserves : le parcours Playwright `30-avenant-option-appel` n'a pas pu être rejoué (voir plus bas), et la CI de la PR fait foi.

## Constats par point

| N°  | Point                                                                                                                                                                                                                                                                                                           | Où                                                 | Preuve                                                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | Préavis : les e-mails d'appel ne sont plus retenus pour ce seul motif ; la fin effective du contrat retient toujours. Le texte de l'avenant (article 15.5) dit que l'avenant continue pendant le préavis : le code le suit. Carte et « Je prends » : `avenantAppelFini` ne se déclenche pas pendant le préavis. | `relecture-au-depart.ts` (`motifApporteurInactif`) | `relecture-au-depart.appel.spec.ts`                                                                |
| 2   | Une seule fonction « réception en service » (deux interrupteurs), lue par la naissance de l'offre (`garde.ts`, deux endroits) et par le contrôle au départ. Phrase claire à l'écran (libellé) et dans la commande. Une offre déjà posée garde ses e-mails.                                                      | `reception-en-service.ts`                          | `reception-en-service.spec.ts`, `interrupteur-cli.spec.ts`, tests Postgres                         |
| 3   | Fin demandée et renvoi de l'exemplaire possibles interrupteur éteint, pour un avenant accepté ; « proposer » et « accepter » restent gardés.                                                                                                                                                                    | `proposition-appel.ts`, `BlocAvenantAppel.tsx`     | `option-appel-parcours.spec.ts`, `BlocAvenantAppel.spec.tsx`                                       |
| 4   | Alertes u1 à u3 : demandes closes par la déclaration d'un autre, ou attribuées par la console, écartées (requête et relecture de la ligne). Le défaut existait : sans la garde, les nouveaux tests rougissent.                                                                                                  | `alertes-appel.ts`                                 | `alertes-appel.spec.ts` (3 tests)                                                                  |
| 5   | Gabarit propre `apporteur-examen-appel-non-retenu`, sans repli (types, politique d'envoi, catalogue, registre des gabarits, famille, cliquets, test). L'ancien gabarit garde son rendu.                                                                                                                         | `courrier-examen-defavorable.ts` et registres      | `courrier-examen-defavorable.spec.ts`, `apporteur-non-retenue-appel.spec.tsx`, `catalogue.spec.ts` |
| 6   | Offre éteinte par la fin de l'avenant ou du contrat : « plus disponible », sans bouton. Une option déjà prise se poursuit.                                                                                                                                                                                      | `construire-appel.ts`, `lecture.ts`                | `construire-appel-offre-eteinte.spec.ts`                                                           |
| 7   | Version et empreinte du contrat relues dans la transaction d'écriture (Serializable relancée, verrou de la ligne en première requête, lectures avec `tx`, alerte après la transaction).                                                                                                                         | `acceptation-appel.ts`, `depot.ts`                 | test « n°4 bis » de `option-appel-parcours.spec.ts`                                                |
| 8   | Note d'exploitation : ordre d'allumage et règle de non-retour.                                                                                                                                                                                                                                                  | `docs/runbooks/allumer-la-reception-appel.md`      | relue                                                                                              |

## Garde retirée une fois, test rouge, garde remise

Préavis (58 tests rouges) · dépendance des deux interrupteurs (3) · offre déjà posée au départ (3) · fin d'avenant sans garde d'interrupteur (1) · carte « offre éteinte » (1) · contrôle du contrat dans la transaction (1) · nom de gabarit propre (1) · filtre des alertes (3 ; la requête et la relecture portant chacune la garde, il faut retirer les deux).

## Tests lancés et résultats réels

- `tsc --noEmit` : aucune erreur.
- Vitest, lot ciblé élargi (`tests/unit/ci`, `src/lib/email`, `src/server/email`, `src/server/equipe`, avenant, demandes de l'espace) : **590 fichiers passés, 1 sauté ; 12 124 tests passés, 72 sautés**.
- `tests/unit/ci` en entier, `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 252 fichiers passés, 1 sauté.
- Tests Postgres du lot (base jetable, migrations appliquées) : `avenant-appel`, `appel-reception`, `reception-appel`, `alertes-appel`, `appel-gestes`, `option-appel`, `echeance-appel`, `appel-emetteurs`, `rattrapage-emails-appel`, `commande-reception-appel`, `appel-espace-actions`, `appel-messages-gestes` : verts après mise à jour des trois fichiers qui posaient un seul interrupteur (`appel-reception`, `avenant-appel`, `appel-emetteurs`).
- Playwright `30-avenant-option-appel` : **non vert, non concluant**. Dans le bac à sable local, l'étape (a) (proposer l'avenant depuis la fiche) échoue de la même façon **sur la branche de départ** (`claude/appel-assemblage`) et sur cette tête : l'état reste « non proposé ». Cause non élucidée (environnement). L'étape (d) a été mise à jour pour la nouvelle règle (la fiche garde la fin demandée interrupteur éteint) mais n'a pas été jouée. À rejouer en CI.

## Points d'attention pour la suite

1. Le contrôle au départ lit maintenant la demande avant de conclure « interrupteur éteint » : une offre posée avant l'extinction garde ses e-mails (voulu). Une demande sans offre reste retenue.
2. Le compte de la famille « apporteurs » passe de 86 à 87 noms (nouveau gabarit) : test mis à jour.
3. Mise en ligne : le nouveau gabarit n'a pas de repli. Un worker plus ancien ne l'envoie pas ; l'app et le worker doivent être à cette version avant `equipe.console_appels` (voir la note d'exploitation).
