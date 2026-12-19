# Verdict — avenant « option d'appel » signable en ligne

- Branche relue : `claude/appel-avenant`, tête `904000acb1c42d73f8d044c3e9d14284b6e43db9`, partie de `claude/appel-assemblage` (`b5e7ab988b`) ; la tête plus récente `7398c7cb56` a été fusionnée à la fin (sans conflit), puis les tests ci-dessous relancés.
- PR : brouillon vers `claude/appel-assemblage` (#4203).
- Verdict : **BON AVEC RÉSERVES** (tout est éteint par défaut ; trois points restent à décider, voir « Ce qui reste »).

## Empreinte du modèle

- Modèle non rempli (`texte-option-appel-modele.ts`) : `0793caea8fd6e737f186f817ceea9602ca240be61ea7d33591711fc2387e2a43`.
- Identique à l'empreinte du fichier de texte final reçu (31 363 octets, retours à la ligne compris). Verrouillée par `texte-option-appel.spec.ts`.
- Aucune erreur relevée dans le texte. Une remarque seulement : `{{APPORTEUR_REPRESENTANT}}` est collé à `{{APPORTEUR_ETABLISSEMENT}}` sans virgule ; le remplissage pose donc la virgule dans la valeur (« , représentée par … » ou « , agissant en son nom propre »). Le texte n'a pas été touché.

## Fichiers

Nouveaux :

- `src/features/apporteurs-reseau/avenant-page/texte-option-appel-modele.ts` : le texte figé.
- `src/features/apporteurs-reseau/avenant-page/texte-option-appel.ts` : version `option-appel-v1`, remplissage (proposition, acceptation), cases, versions admises.
- `src/features/apporteurs-reseau/avenant-page/notification-appel.ts` : ce qu'est un envoi « réussi », `notifieAt` posé une fois.
- `src/features/apporteurs-reseau/avenant-page/proposition-appel.ts` : console (état, proposer, retirer, renvoyer, fin) et mise en file de la notification.
- `src/features/apporteurs-reseau/avenant-page/acceptation-appel.ts` : décision dans l'espace.
- `src/features/apporteurs-reseau/avenant-page/console-actions-appel.ts` : actions de la console (droits, trace).
- `src/app/apporteur/dossier/[id]/[jeton]/avenant-appel/page.tsx` et `actions.ts` : page de l'espace.
- `src/components/admin/apporteurs/fiche/BlocAvenantAppel.tsx` : bloc de la fiche.

Modifiés :

- `avenant-page/depot.ts` : version en paramètre (création, lecture, changement de statut), filtre `demandes-page-v1` par défaut, `accepte → retire` pour `option-appel-v1` seulement, `lireAvenantPageActif`.
- `avenant-page/proposition.ts` : la vue de la console porte `appel` (absent si l'interrupteur est éteint).
- `BlocAvenantPage.tsx` : rend `BlocAvenantAppel` seulement si `vue.appel` existe ; « Proposer » de la v1 grisé si l'avenant d'appel est actif.
- `src/server/equipe/demandes/garde.ts` : `avenantAppelEnVigueur` réel, `DbRegime` complété (`teamPageAvenant`, `emailLog`, facultatifs : absents = faux).
- `src/server/equipe/demandes/enregistrer.ts` : lecture de l'avenant accepté filtrée sur `demandes-page-v1`.
- `src/server/equipe/interrupteurs.ts`, `console/interrupteurs-registre.ts` : `equipe.avenant_appel` (éteint par défaut, libellé, rubrique « demandes »).
- `src/lib/email/templates/apporteur-avenant.tsx` : variante « option d'appel » du gabarit existant `apporteur-avenant-enregistre`.
- `scripts/ci/plafonds-poids-apporteur.json` : une ligne pour la nouvelle page.

Aucune migration, aucune file, aucune tâche planifiée, aucune dépendance, aucun nom de gabarit nouveau. Aucun `.delete(` ajouté dans `src/`.

## Choix faits

1. **Lecteurs de « l'avenant accepté » (grep `teamPageAvenant`, `avenantPageAccepte`, `lireAvenantPage`)** : `depot.ts` (`lireAvenantPage` filtre la version, `demandes-page-v1` par défaut ; `avenantPageAccepte` filtre `demandes-page-v1`) ; `enregistrer.ts` (`avenantAccepte`, d'où `avenantPageId` sur la demande, donc la fenêtre de dix jours `fenetre-page.ts` et l'e-mail `informer.ts`) ; `information.ts` (passe par `avenantPageAccepte`) ; page, console et acceptation de la v1 (passent par `lireAvenantPage` par défaut). Dans l'autre sens, `avenantAppelEnVigueur` ne lit que `option-appel-v1`.
2. **Version du contrat** : signature, ou avenant de contrat ENREGISTRÉ et déjà en vigueur (`avenantEnVigueur` existant), la plus haute ; admises 2.8, 2.9, 2.11 seulement. `version_cible` n'est lu que comme numéro de version du contrat, jamais pour savoir si l'option d'appel est acceptée. Le contrôle de la v1 (`regleDe` = « rendez_vous ») admettait aussi 2.10 ; ici 2.11 est admis explicitement et 2.10 refusé.
3. **Empreinte du contrat** dans le texte : celle jointe à l'avenant de contrat qui porte la version retenue, sinon celle de la signature ; à défaut « empreinte non disponible » (même règle que la v1). La date « conclu le » reste la contresignature d'origine.
4. **Parties** : société → dénomination et « , représentée par Prénom NOM » ; entrepreneur individuel → « Prénom NOM » et « , agissant en son nom propre ». Lieu : « établissement SIRET …, situé … » ou « dont le siège est … ». Une valeur « [à compléter] » refuse la proposition.
5. **Effet (art. 15.1), comment « réussi » est établi** : la notification part par le gabarit existant `apporteur-avenant-enregistre` (variante `avenant: "option-appel-v1"`) et la file `emails` existante, clé d'envoi `avenant-appel-notif-<ligne>-<tentative>`. Est « réussi » un envoi dont la ligne du journal `email_logs` porte ce gabarit, une clé de cette ligne, le statut `sent` et `sent_at` : le worker n'écrit ce statut qu'après l'acceptation du message par le relais (`email-worker.ts`, après `sendEmail`). Mise en file, `pending`, `failed` ou `bounced` : pas d'effet. La date retenue est le plus ancien `sent_at` ; elle est recopiée une seule fois dans `preuve.notifieAt` (UPDATE conditionné par l'absence de la clé) quand la fiche ou la page est lue ou au renvoi. `avenantAppelEnVigueur` lit `notifieAt`, sinon le journal (même source, même valeur) : l'effet ne dépend pas d'une lecture de la console.
6. **Copie de l'avenant** : le texte rempli est dans la charge ; le gabarit le rend en entier et **échoue** s'il est absent, d'un autre texte, non rempli ou trop long : aucun `sent` n'est alors journalisé, donc aucun effet.
7. **Fin (art. 15.4)** : « l'apporteur met fin » → `retire_at` = maintenant ; « la Société met fin » → `retire_at` = maintenant + 30 jours. Le motif va dans `preuve.fin` (jamais au journal) ; la preuve est complétée, `notifieAt` reste. `avenantAppelEnVigueur` est vrai jusqu'à `retire_at` exclu.
8. **Contrat** : `resilie_at` <= date arrête l'avenant ; pendant le préavis il reste en vigueur (art. 15.5). `regimeDemande` exige toujours `statut = signe`.
9. **Droits** : proposer et finir → super administrateur ; retirer et renvoyer → droit « contresigner », comme la v1. Trace `apporteur_reseau.avenant_appel_<geste>` avec la version et l'initiative, sans nom, e-mail ni motif.
10. **Espace** : signature refusée en « Voir en tant que » (même contrôle que la v1, acte `avenant_page`) ; deux cases `required` non cochées ; « Je refuse » est un bouton-lien `formNoValidate` ; résultat affiché par redirection.

## Tests réellement lancés

- `texte-option-appel.spec.ts` (20), `option-appel-parcours.spec.ts` (18), `avenant-page.spec.ts` (27, une attente mise à jour : le filtre de version), `information-demandes.spec.ts` (4) : verts.
- `avenant-appel-en-vigueur.spec.ts` (8), `enregistrer.spec.ts` (24, dont un nouveau) : verts.
- Écrans : `avenant-appel/__tests__/page.spec.tsx`, `BlocAvenantAppel.spec.tsx`, `apporteur-avenant-appel.spec.tsx`, `apporteur-avenant.spec.tsx` : 33 verts.
- Postgres 16 local (`axion_test`, migrations appliquées) : `tests/integration/apporteurs/avenant-appel-postgres.spec.ts` 7/7 verts (course de deux acceptations, index unique entre versions, effet avant / au moment / après la notification et dans une transaction, `notifieAt` posé une fois, fin, étanchéité v1/appel, réception `appel_v4`). Après fusion de la base : `avenant-appel-postgres`, `isolation-entre-apporteurs` (avec la nouvelle page et ses deux actions, et l'interrupteur `equipe.avenant_appel` allumé dans ce test ; la fixture de l'avenant de la page porte désormais sa vraie version `demandes-page-v1` au lieu de `"1"`), `appel-reception-postgres`, `reception-appel-postgres` : 449/449 verts.
- `tests/unit/ci` EN ENTIER + `structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` : 251 fichiers verts, 1 sauté ; 2 294 tests verts, 11 sautés. Après fusion de la base, `tests/unit/ci` seul : 247 fichiers verts, 1 sauté ; 2 263 tests verts.
- `vitest related --run` sur les fichiers source touchés : il sélectionne presque toute la suite (ces modules sont importés partout) ; arrêté après 1 085 fichiers verts et 1 rouge déjà rouge sur la base (voir « Ce qui reste », point 6), pour ne pas jouer toute la suite. Remplacé par les 141 fichiers qui importent directement un module touché : 141 verts, 1 824 tests verts, 36 sautés (après fusion).
- `tsc --noEmit` : vert. ESLint et Prettier des fichiers touchés : verts.
- E2E `tests/e2e/apporteurs-ui/30-avenant-option-appel.spec.ts` : écrit sur le modèle des voisins (bac à sable, `APPORTEUR_BAC_A_SABLE=1`), **non joué ici** (pas de serveur de bac à sable dans cette session).

### Gardes retirées une fois (le test rougit, puis remise)

| Garde retirée                                                  | Tests rouges                                             |
| -------------------------------------------------------------- | -------------------------------------------------------- |
| filtre `version: option-appel-v1` dans `avenantAppelEnVigueur` | unitaire « filtre la version » ; Postgres « étanchéité » |
| contrôle de la date de notification (`return true`)            | 3 unitaires ; Postgres « effet » et « réception »        |
| `<` strict devenu `<=`                                         | 2 unitaires (« au moment exact »)                        |
| filtre `demandes-page-v1` dans `avenantPageAccepte`            | Postgres « étanchéité »                                  |
| filtre de version dans `lireAvenantPage`                       | Postgres « étanchéité »                                  |
| filtre `demandes-page-v1` dans `enregistrer.ts`                | `enregistrer.spec.ts` (nouveau test)                     |
| refus en « Voir en tant que »                                  | parcours « Voir en tant que »                            |
| deux cases exigées (une suffit)                                | parcours « une seule case »                              |
| interrupteur ignoré                                            | parcours « interrupteur éteint » (console et espace)     |

## Ce qui reste

1. **Fenêtre app/worker** : la variante passe par un gabarit EXISTANT ; un worker antérieur à cette PR rendrait le texte de l'avenant 2.8. N'allumer `equipe.avenant_appel` qu'une fois le worker à jour (écrit dans le gabarit).
2. **Point d'entrée dans l'espace** : la page `/avenant-appel` existe mais aucun lien de l'espace n'y mène encore (l'accueil et « Ma page » sont aussi touchés par d'autres lots et par les écrans V10). À brancher avant l'allumage.
3. **« Une proposition non prise s'éteint » (art. 15.4)** : la fin arrête l'avenant pour les demandes reçues après `retire_at` ; les offres d'appel déjà ouvertes pour cet apporteur ne sont pas éteintes ici (fichiers de l'appel hors périmètre de cette tâche).
4. **Fin à l'initiative de la Société** : l'article 15.4 vise un arrêt pour tous les apporteurs avec un écrit trente jours avant ; ici la console l'enregistre apporteur par apporteur, sans e-mail. L'écrit reste à envoyer à la main.
5. Un envoi parqué pour relecture (corbeille) prend une clé `outbox-…` : il ne serait pas reconnu, l'avenant resterait sans effet et la console proposerait le renvoi.
6. Tests existants déjà rouges sur la base, sans lien : `demandes/__tests__/carte-appel-espace.spec.tsx` (4 tests, mêmes échecs sur `claude/appel-assemblage`).
