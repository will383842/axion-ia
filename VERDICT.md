# Verdict : retouches finales du lot « appel réel »

- **Tête relue** : `bfafd48e0a2f17c8d9ed93416422ed31ca71da09` (branche `claude/appel-retouches-finales`, partie de `claude/appel-assemblage`).
- **État des branches** : cette tête a été reprise dans `claude/appel-assemblage` (commit « réunit les retouches finales », `60b4a0c8`) pendant la rédaction de ce verdict. Aucune PR n'a donc été ouverte : elle n'aurait plus rien à montrer face à sa base.
- **Verdict** : **BON AVEC RÉSERVES**. Les sept points sont faits, chacun avec un test qui rougit sans le correctif (vérifié en retirant le correctif puis en le remettant). Réserves : parcours Playwright non joués (section C) et deux choix à confirmer (points 1 et 3).
- Point 7 du verdict précédent (date de validation) : **rien changé**, la règle suit le texte de l'avenant.

## A. Ce qui a été fait

1. **Point 5 bis, demande attribuée.** `etat-rappel.ts` : une demande `appel_v4` à l'état « attribuée » ou « forcée » est TERMINÉE pour l'équipe (jamais « à appeler », jamais en alerte, absente de la file d'appels, du compteur du menu, des alertes de reprise et du résumé du jour). La file de rappel dit « Attribuée à un apporteur », et « Attribuée à un apporteur · Appel du client non noté » quand aucun échange n'est noté (contact de la personne ou client joint), sans alerte. Le formulaire d'attribution dit : « Assurez-vous que le client a été appelé, ou qu'il le sera. »
   Lecteurs vérifiés : file d'appels, file de rappel, compteur du menu, alertes de reprise, résumé du jour (requête corrigée) ; alertes d'option, échéance et rattrapage ne lisent que les états option/essai/échue/vide, donc n'agissent pas.
   Test : `demande-attribuee-terminee.spec.ts` (5 sur 5 rouges sans le correctif).
2. **Console, confirmations.** Procédé de #4199 repris et complété : la confirmation part dans la zone de la page (qui survit au rafraîchissement), reçoit le focus à chaque geste, et la carte n'affiche plus de doublon. Appliqué à `ConfirmerAttribution`, `EtendreALEntreprise`, `PriseEnChargeSociete`, `AnnulationRendezVous` (deux formulaires) et `ActionsPresentation` ; la zone est ajoutée aux pages « file d'attente » et « annulations ». Hors zone de page, le message reste à l'endroit du clic (comportement d'avant).
   Test : `confirmation-des-gestes.spec.tsx` (rouge sans le correctif). L'instantané de l'ancien HTML change d'un seul attribut (`tabindex="-1"` de la zone).
3. **Point 9, numéro dans « Ma page » et l'export.** Régime appel : le numéro n'est montré que si le client a accepté d'être rappelé (même règle que la carte d'appel). **Choix à confirmer** : les anciennes demandes (sans régime, `garde_v3`) gardent leur comportement, parce que l'accord n'y est pas une condition de leur écran ; seul le régime appel applique la règle. Test : `acces-collaborateur-telephone-accord.spec.ts`.
4. **Point 10.** Heure du jugement prise DANS la transaction relancée (`jugeAt`, après le verrou) ; une écriture de clôture qui ne prend pas rend un message clair, sans rien écrire ; une option posée sur un SIRET sans SIREN est close aussi (SIREN = 9 premiers chiffres d'un SIRET valide ; un SIRET invalide sans SIREN ne place rien dans le périmètre). Tests Postgres dans `declaration-autre-postgres.spec.ts` (2 rouges sans le correctif) ; l'heure est gardée par un test de structure (`heure-du-jugement-dans-la-transaction.spec.ts`) car un rejeu de transaction ne se simule pas sans plomberie lourde.
5. **Point 11.** Le courrier « attribuée » et le rattrapage des courriers suivent l'interrupteur de réception du régime appel (en plus de leur condition d'avant) ; « demander le message » disparaît quand la réception est éteinte (valeur lue par la page et passée aux deux vues). Test : `envois-appel-suivent-la-reception.spec.ts` et `carte-appel-espace.spec.tsx` (3 rouges sans le correctif).
6. **Point 12.** Une panne de lecture de l'examen n'arrête plus l'étape des commissions : seules les présentations nées d'un appel attendent (rien n'est créé ni versé par défaut pour elles), une alerte interne part (une par jour), les autres suivent leur cours ; la panne sous verrou est traitée de la même façon par présentation. Fonction en double supprimée (`debutDePrise`, remplacée par `debutDeLIntervalle`). Test Postgres : `examen-panne-commissions-postgres.spec.ts` (2 sur 3 rouges sans le correctif, le troisième sert de comparaison).
7. **Point 13.** `examen-appel-simultane.spec.ts` remis à niveau (colonnes, deux petites tables et fiche du membre que l'examen assemblé relit ; faits fournis pour « ne pas retenir ») : 5 sur 5 verts.

## B. Constats restants (classés)

1. _À trancher, non bloquant_ — relances du client : une demande attribuée n'est pas exclue des relances automatiques J+2 / J+7 (elles ne partent que si l'équipe a tenté d'appeler, règle d'avant, et sont toujours coupées par l'interrupteur des relances). Non touché : la liste des motifs d'arrêt est figée par un test d'alignement.
2. _Mineur_ — l'heure du jugement est maintenant celle du rejeu, tandis que la date de réception de la déclaration reste celle de la première tentative (voulu : horodatage serveur de la déclaration).
3. _Mineur_ — la lecture des libérations de virement en examen reste sans filtre (non demandé ici).
4. _Rappel (point 8 du verdict précédent)_ — aucune étape de la CI ne lance les tests Postgres de ce lot ; `ci.yml` non modifié.

## C. Tests joués (bac à sable : Postgres 16 + pgvector migré, Redis local)

| Contrôle                                                                                                                  | Résultat                                              |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Nouveaux tests ciblés (5 fichiers)                                                                                        | 19 passés ; rouges sans les correctifs, remis ensuite |
| Tests Postgres : `declaration-autre-postgres` (16), `examen-panne-commissions-postgres` (3), `examen-appel-simultane` (5) | tous verts                                            |
| `vitest related` sur les 34 fichiers touchés                                                                              | 1 666 fichiers, 26 589 tests passés, 58 sautés        |
| `src/features/apporteurs-reseau` en entier                                                                                | 541 fichiers, 7 035 tests passés                      |
| `tests/unit/ci` en entier, a11y structure, limites de connexion, délai e2e                                                | 252 fichiers passés (1 sauté), 2 300 tests passés     |
| tsc (crochet de commit, puis après reprise de la base)                                                                    | vert                                                  |
| ESLint `--max-warnings=0`, Prettier (fichiers touchés)                                                                    | verts                                                 |

**Parcours Playwright : NON JOUÉS.** Le bac à sable a été monté (base migrée et semée, serveur de développement) mais le parcours 28 s'est arrêté sur un 404 de l'accueil de l'espace dès la première page, avant tout geste ; le serveur n'a pas été réglé davantage (faux services de stockage et interrupteurs du serveur non reproduits). Les parcours 27, 28, 29 et un parcours « attribution par l'équipe » (à ajouter) restent donc à jouer ; ce dernier n'a pas été écrit, faute de pouvoir le vérifier.
