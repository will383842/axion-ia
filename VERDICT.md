# Contrôle final du lot « appel » (PR #4186)

- **Tête relue** : `0702600e3f` (`claude/appel-assemblage`), comparée à `origin/main` (base commune `10992ad78b`).
- **État des interrupteurs supposé à la fusion** : allumés `equipe.affectation_forcee`, `equipe.contact_page`, `equipe.fenetre_rappel`, `equipe.relances_entreprise` ; éteints `equipe.console_appels`, `equipe.acces_demandes_contact`, `equipe.appel_reception`, `equipe.garde_demandes`, `equipe.avenant_appel`.
- **Aucune migration** dans le diff. Aucun changement de code poussé par ce contrôle.

## Conclusion

**BON AVEC RÉSERVES pour la fusion**, dans l'état d'interrupteurs ci-dessus. Aucun constat bloquant : avec cet état, la fusion ne change aucun e-mail, aucune attribution, aucune commission et aucun résultat de tâche de fond (point 2). Build et poids : sous tous les plafonds (point 5).

Réserves, dans l'ordre :

1. **Parcours 30 rouge tel quel, à cause du test** (point 4) : la fiche d'essai n'a pas d'empreinte de contrat archivée, donc la proposition est refusée (refus n° 7, ajouté après l'écriture du parcours). Correctif exact donné plus bas, vérifié : 4/4 verts avec lui. **La tranche 3 de Gate B joue ce parcours** (`scripts/ci/gate-b-matrice.json`, filtre `apporteurs-ui/(?!(12|15|16|17|18)-)`, bac à sable armé en CI) : sans ce correctif, « Gate B · per-PR » rougira au passage en « prête ». À corriger avant la fusion (une ligne de test, aucun code de production).
2. **Refus muets dans la console de l'avenant d'appel** (`console-actions-appel.ts:76-94`) : le message de refus (dossier incomplet, avenant précédent accepté, déjà actif…) est jeté, la fiche reste « non proposé » sans explication. Vu à l'écran pendant le parcours 30. Sans effet tant que `equipe.avenant_appel` est éteint ; à corriger avant allumage (afficher le message rendu par le service).
3. Défauts **à régler avant d'allumer** `equipe.appel_reception`, `equipe.avenant_appel` ou `equipe.console_appels` (point 3) : préavis et e-mails d'appel retenus, dépendance à `equipe.garde_demandes`, fin d'avenant impossible interrupteur éteint, charge nouvelle sur un gabarit existant, retour arrière à interdire, alertes u2 (plausible).
4. Réunir `claude/appel-retouches-finales` (point 6) : elle ferme les réserves 5 bis, 9, 10, 11 et 13 de la recette, et la panne de lecture de l'examen qui arrêtait toute l'étape des commissions.

## 1. Les six points importants de `verdict/relecture-4203`

| N° | État sur la tête | Preuve par lecture | Preuve par test (joué ici) |
| --- | --- | --- | --- |
| 1. Fin « Société » pour un seul apporteur | **Corrigé.** Seule la fin demandée par l'apporteur existe, effet immédiat ; toute autre initiative est refusée côté serveur. Le geste global « la Société met fin pour tous » n'existe pas (hors lot). | `avenant-page/proposition-appel.ts:456-501`, `BlocAvenantAppel.tsx:135-160` | `option-appel-parcours.spec.ts`, `BlocAvenantAppel.spec.tsx`, Postgres `avenant-appel-postgres.spec.ts` |
| 2. Préavis d'une fin : ligne non comptée active | **Corrigé.** Une ligne `retire` à fin future compte comme active ; les deux chemins de proposition passent par une transaction Serializable relancée, verrou de la fiche en première requête. Remarque : la fin étant devenue immédiate, aucun code n'écrit plus de fin future ; la garde attend le futur geste global. | `depot.ts:103-144`, `proposition-appel.ts:231-257`, `proposition.ts:118-140` | `option-appel-parcours.spec.ts`, `avenant-page.spec.ts`, Postgres |
| 3. Art. 15.2 sans chemin | **Refus maintenu, message clair** (choix annoncé). Reste ouvert : un signataire de `demandes-page-v1` ne peut toujours pas recevoir l'option d'appel. **Décision de Will.** | `proposition-appel.ts:63-64, 235-243`, `BlocAvenantAppel.tsx:86, 107-109` | parcours, fiche, Postgres |
| 4. Version du contrat non recontrôlée | **Corrigé** : version et empreinte rangées dans la preuve, relues à l'acceptation. Restes mineurs : contrôle hors de la transaction d'écriture (fenêtre de quelques millisecondes) ; le message « nous vous envoyons une nouvelle proposition » n'est tenu par rien d'automatique. | `proposition-appel.ts:251`, `acceptation-appel.ts:182-234` | parcours (3 tests n°4), Postgres |
| 5. Preuve de notification | **Corrigé.** Gabarit propre `apporteur-avenant-appel-enregistre`, sans repli ; seul un envoi `sent` avec `sent_at` à ce nom compte (corbeille comprise). | `notification-appel.ts:24, 79-110` | `apporteur-avenant-appel.spec.tsx`, `avenant-appel-en-vigueur.spec.ts`, Postgres |
| 6. Propositions non prises après la fin | **Corrigé côté prise** : fin d'avenant et fin de contrat relues sous verrou, refus `non_prenable`. Restes mineurs : l'offre éteinte reste affichée « à prendre » jusqu'à son heure limite (le clic est refusé) ; aucun test unitaire de `avenantAppelFini`, seulement Postgres. | `avenant-appel-fini.ts:17-49`, `appel-gestes.ts:344-353` | Postgres `appel-gestes-postgres.spec.ts`, `avenant-appel-postgres.spec.ts` |

Les tests Postgres cités sont joués ici et verts (voir « Tests joués »). Les gardes ont été retirées une à une par la routine de correction (`verdict/appel-avenant-corrections`) ; non refait ici.

## 2. Différences avec `main` en production (état d'interrupteurs ci-dessus)

**Pourquoi presque tout le nouveau code reste inerte.** Sur `main`, `avenantAppelEnVigueur` rend toujours `false` (`git show origin/main:src/server/equipe/demandes/garde.ts`, l. 142-148) : aucune demande au régime `appel_v4` n'a pu naître en production. Sur la tête, `regimeDemande` exige `equipe.appel_reception` allumé **et** un avenant `option-appel-v1` accepté et notifié (`garde.ts:228-256`), et cet avenant ne peut naître que derrière `equipe.avenant_appel`. Les lignes d'appel de l'équipe ne s'écrivent que sous `appel_v4` ou derrière `equipe.console_appels` (auparavant câblé éteint en dur). Limite : vérifié dans le code, pas dans la base de production (aucune ligne écrite à la main n'est supposée).

### Ce qui change (visible ou mécanique)

| Fichier:ligne | Atteint quand | Effet | Gravité |
| --- | --- | --- | --- |
| `affectation-forcee.ts:382` → `attribution-appel.ts:294-368` | chaque affectation forcée (interrupteur allumé) | trois lectures de plus dans la transaction Serializable existante ; sans ligne `appel_v4`, même chemin qu'avant (mêmes refus, même annonce, même trace) | mineur, invisible (un peu plus de conflits de sérialisation possibles, relancés) |
| `affectation-forcee.ts:301` | chaque affectation | l'heure est lue dans la fonction relancée | aucun effet |
| `affectation-forcee.ts:604` | conflit de sérialisation | code de refus `conflit`, même message | aucun effet visible |
| `AffecterDeForce.tsx:63-65, 182-186` | formulaire « Attribuer l'entreprise » | le focus va sur le résultat après l'envoi | voulu, inoffensif |
| `passage-quotidien.ts:2177-2296` | **chaque création de commission** (part du parrain comprise) | écriture désormais en transaction, verrou SIREN, demandes liées relues en partage, examen relu (vide), présentation relue : rien n'est écrit si elle a été démentie entre-temps | voulu ; résultat identique hors course |
| `passage-quotidien.ts:625` | chaque passage | nouvelle étape « appels non retenus » : quelques lectures, rien à faire | aucun effet |
| `passage-quotidien.ts:1539` | chaque passage | la disponibilité de l'examen est sondée avant l'étape « commissions » ; une panne de lecture (autre que table absente) fait échouer toute l'étape, rejouée au passage suivant avec alerte | mineur (seulement en panne) |
| `manquement.ts:521` | avoir de manquement à régénérer | une lecture de plus ; en panne de cette lecture, l'avoir attend le passage suivant | mineur (seulement en panne) |
| `apporteur-crons-worker.ts:525, 541` | chaque passage de reprise | deux étapes ajoutées dans la tâche existante ; sans ligne concernée, elles sortent tout de suite ; aucun e-mail, aucune écriture | aucun effet |
| `file-rappel.ts:279`, `FileRappel.tsx` | écran des demandes (`equipe.fenetre_rappel` allumé) | un téléphone illisible affiche « Téléphone illisible » au lieu de faire tomber toute la file | voulu, inoffensif |
| `interrupteurs.ts:401` | écran des interrupteurs | une ligne de plus, « Avenant option d'appel », éteinte | voulu, inoffensif |
| `catalogue.ts:1029`, `payloads-exemple.ts` | aperçu des e-mails de la console | un gabarit de plus dans la liste | voulu, inoffensif |
| `entreprises/page.tsx:168`, `contact-auto.ts:250`, `regle-attribution.ts`, `regles.ts`, `presentations.ts:569, 618-645` | présentations, déclarations, contacts | une lecture de plus ; bornes et refus inchangés sans réception `appel_v4` | aucun effet |
| `enregistrer.ts:65`, `depot.ts` (filtre de version) | avenant `demandes-page-v1` | équivalent : seule cette version existe en base | aucun effet |
| `proposition.ts:122` | proposition de l'avenant de page (sous son propre interrupteur) | transaction Serializable avec verrou de la fiche ; résultat identique | inoffensif |

### Ce qui ne change pas

- **E-mails** : aucun envoi neuf, modifié ou supprimé. Le gabarit `apporteur-avenant-appel-enregistre` n'a aucun émetteur atteignable ; la nouvelle branche de `apporteur-presentation-non-retenue` ne vaut que pour le motif « appel non retenu », émis seulement par l'examen (derrière `equipe.console_appels`).
- **Attribution forcée** (allumée) : mêmes refus, même annonce, même trace qu'aujourd'hui ; seules des lectures s'ajoutent.
- **Relances** (allumées) : la page « À relancer » rend 404 tant que `equipe.console_appels` est éteint ; rappels sans suite, état de rappel, résumé du jour et compteur du menu ne changent que pour des lignes `appel_v4`.
- **Espace apporteur** : l'encart de l'avenant ne s'affiche pas (interrupteur éteint), la page `/avenant-appel` rend 404, les cartes d'appel ne se construisent que pour `appel_v4`. Accès collaborateur : derrière `equipe.acces_demandes_contact`.
- **Commissions** : examen jamais ouvert en production, donc ni annulation, ni reprise, ni borne de virement.

## 3. Combinaisons

### Deux personnes en même temps : conforme

Prise d'une offre (verrous SIREN puis demande en première requête, Serializable relancé, heure lue après le verrou, écriture conditionnée et index unique), avenant (proposition sous verrou ; acceptation, refus, retrait, fin conditionnés par statut et version), affectation forcée et gestes de l'équipe : même schéma. Tests Postgres de course joués ici, verts (prise/attribution, deux acceptations, acceptation/retrait, déclaration/contact, naissance/clôture de commission). Mineur : la note d'appel de l'équipe (`appel-equipe.ts:440-452`) n'est pas Serializable et lit l'heure avant la transaction ; le verrou de ligne en première requête suffit à sérialiser.

### Contrat ou avenant qui finit pendant une offre

Prise refusée après la fin, option déjà prise conservée (voir n° 6). **Important avant allumage** — préavis de résiliation : `regimeDemande` pose une offre pendant un préavis (l'avenant vaut encore, art. 15.5), mais le contrôle au départ des e-mails retient tous les e-mails d'appel à un apporteur en préavis (`src/server/email/relecture-au-depart.ts:765-773`). L'apporteur reçoit une offre dont il n'est jamais averti ; elle expire et revient à l'équipe à l'échéance. Correctif : exempter les e-mails d'appel du motif « préavis », ou ne pas poser d'offre pendant un préavis (à trancher avec Will au regard du texte).

### Interrupteur éteint en cours de route

- `equipe.appel_reception` éteint : plus d'offre nouvelle ; les offres posées restent prenables jusqu'à leur heure limite ; l'échéance continue. Correct.
- **Important avant allumage** — dépendance entre interrupteurs : le contrôle au départ des e-mails d'appel exige `equipe.garde_demandes` (`relecture-au-depart.ts:750-756`). Allumer `equipe.appel_reception` sans `equipe.garde_demandes` pose des offres dont l'apporteur n'est pas averti. Correctif : règle de dépendance dans le code, ou au minimum dans la consigne d'allumage.
- **Important avant allumage** — `equipe.avenant_appel` éteint après des acceptations : l'avenant accepté continue de produire des offres (voulu), mais la fin demandée par l'apporteur ne peut plus être enregistrée (`proposition-appel.ts:461`, et la fiche masque le bloc). Un droit de fin « à tout moment » devient inexécutable. Correctif : garder la fin et le renvoi permis interrupteur éteint ; ne garder l'interrupteur que pour proposer et accepter.
- `equipe.console_appels` éteint : plus d'examen ni de note d'appel ; les virements en examen sont libérés à leur borne. Acceptable.

### Alertes (constat nouveau, plausible, à confirmer par un test)

`alertes-appel.ts:184-191` (étape u2, heure promise au client dépassée) ne filtre que l'issue « en cours », la reprise et la promesse ; elle n'écarte pas explicitement les demandes closes parce qu'un autre apporteur a réservé l'entreprise, ni celles attribuées par la console. Si ces lignes restent « en cours » avec une promesse passée, l'équipe reçoit une alerte l'invitant à rappeler un client désormais suivi par un autre. Même famille que le point 1 de la recette ; la branche de retouches ne couvre pas cette étape. Correctif : écarter ces états des étapes u1 à u3, avec un test. Sans effet tant que `equipe.appel_reception` est éteint.

### Deux conteneurs (app et worker à des versions différentes)

| Élément | Sûr avec cet état ? |
| --- | --- |
| Gabarit `apporteur-avenant-appel-enregistre`, sans repli (voulu) | Oui : aucun émetteur tant que `equipe.avenant_appel` est éteint ; un worker qui ne le connaît pas échoue sans rien marquer envoyé. N'allumer qu'une fois les deux conteneurs à cette version. |
| Nouvelle charge sur un nom existant : `apporteur-presentation-non-retenue` avec motif « appel non retenu » et faits (`courrier-examen-defavorable.ts:62-74`) | Oui tant que `equipe.console_appels` est éteint. **Important avant allumage** : un worker plus ancien rend le texte générique sans les faits ni le droit de contester, marque la ligne envoyée, et rien ne rejoue. Correctif : nom de gabarit propre avec `gabaritRepli`, ou marque de variante exigée pour retenir l'envoi. |
| Nouveaux noms de tâche BullMQ | Aucun (deux étapes dans une tâche existante, sans nouvelle charge). |
| Nouvelles valeurs d'état et de motif de reprise | Oui : elles n'existent que sur des lignes `appel_v4`. |
| Version `option-appel-v1` dans la table des avenants de page | Oui tant que `equipe.avenant_appel` est éteint. **Important avant allumage** : sur `main`, les lectures de l'avenant de page ne filtrent pas la version ; un code plus ancien que cette PR lirait une option d'appel acceptée comme l'avenant de page. Une fois l'interrupteur allumé, tout retour arrière sous cette PR doit être interdit et écrit (même principe que #2057). |

## 6. Branche `claude/appel-retouches-finales`

**Non réunie** dans la tête relue (vérifié après `git fetch`). Diff propre relu depuis sa branche (4 commits) ; fusion sans conflit textuel (`git merge-tree`).

- Réserve 5 (carte « attribuée ») : déjà réglée sur la tête (`construire-appel.ts:146-148`).
- 5 bis (demande attribuée « à appeler ») : réglée (`etat-rappel.ts`, file de rappel, résumé du jour) — sauf l'étape u2 des alertes (ci-dessus).
- 9 (numéro de « Ma page » et de l'export selon l'accord) : réglée, pour `appel_v4` seulement.
- 10 (clôture par un autre apporteur) : réglée (heure dans la transaction, échec traduit en message, SIRET sans SIREN clos). Mineurs : la date de réception reste lue hors transaction alors que les autres jugements utilisent l'heure prise dans la transaction (deux heures dans une même décision, à quelques millisecondes près) ; un SIREN « chaîne vide » n'est pas traité comme absent.
- 11 (envois du régime appel et bouton « demander le message ») : réglée.
- Tests ajoutés : `carte-appel-espace.spec.tsx`, `confirmation-des-gestes.spec.tsx`, `affecter-de-force.spec.tsx`, `heure-du-jugement-dans-la-transaction.spec.ts`, `acces-collaborateur-telephone-accord.spec.ts`, `demande-attribuee-terminee.spec.ts`, `envois-appel-suivent-la-reception.spec.ts`, deux tests Postgres dans `declaration-autre-postgres.spec.ts`.
- Recommandation : la réunir avant la fusion (elle ne change rien avec cet état d'interrupteurs, mais ferme 5 bis, 9, 10, 11).

## Tests joués (bac à sable : Postgres 16 + pgvector migré, Redis local)

| Contrôle | Résultat |
| --- | --- |
| Tests Postgres du lot (`tests/integration/apporteurs/*` du diff, 13 fichiers) | **268 verts** |
| `isolation-entre-apporteurs.spec.ts` | **407 verts** |
| `tests/integration/equipe/appel-equipe-simultane.spec.ts` (opt-in) | 7 verts |
| `tests/integration/equipe/examen-appel-simultane.spec.ts` (opt-in, hors CI) | **4 rouges sur 5** : son mini-schéma ne porte pas les colonnes que l'examen assemblé lit (défaut 13 de la recette, toujours présent). Défaut du test, pas du code ; correctif : ajouter au mini-schéma du test les colonnes lues par `examen-appel.ts`. |
| Tests unitaires des six points (`avenant-page`, fiche, gabarit, `avenant-appel-en-vigueur`, page de l'espace ; 9 fichiers) | **117 verts** |
| `tests/unit/ci` en entier + `a11y/structure-document`, `rate-limit`, `limites-connexion-admin`, `delai-interne-sous-le-budget` | **252 fichiers verts (1 sauté), 2 301 tests verts** |
| Version remise à niveau de `examen-appel-simultane.spec.ts` (branche de retouches), jouée sur le code de la tête | **5 verts** |

## 4. Parcours e2e joués pour de vrai

Serveur `next start` sur le build ci-dessous, base Postgres locale migrée et semée (`db:seed`), Redis local, aucun worker (rien n'est envoyé), bac à sable armé, mêmes variables que Gate B.

| Parcours | Résultat |
| --- | --- |
| 27 `demandes-depuis-page` + 28 `gestes-appel-espace` + 29 `parcours-appel-complets` | **38 verts, 1 sauté** (29 « (0b) », sauté par le test lui-même), 13 min |
| 30 `avenant-option-appel`, tel quel | **Rouge à (a)** : après le clic sur « Proposer l'option d'appel », l'état reste « non proposé » ; (b) à (d) non joués (série). |
| 30 avec le correctif ci-dessous (local, non poussé) | **4 verts sur 4** : (a) proposition, (b) 360 px, deux cases non cochées, pas de défilement horizontal, (c) « pas encore en vigueur » tant que l'e-mail n'est pas parti, (d) interrupteur éteint : page introuvable, fiche inchangée. |

**Cause (vient du test)** : la fiche semée par `tests/e2e/apporteurs-ui/outillage/monde-demandes.ts` (`collab`, l. 59-77) n'a pas de `contratSigneSha256`. Depuis la correction n° 7, `proposerAvenantAppel` refuse alors la proposition (« empreinte du contrat non archivée », `proposition-appel.ts:209`), ce qui est le comportement voulu. Le parcours a été écrit avant cette correction.

**Correctif exact** — dans `monde-demandes.ts`, fonction `collab`, après la ligne `signatureApporteur: { version: "2.8", nom: \`Test ${court}\` },` ajouter :

```ts
      contratSigneSha256: "0".repeat(64),
```

(empreinte fictive de 64 caractères hexadécimaux, comme la colonne `CHAR(64)` ; les parcours 27 à 29 utilisent le même semis et ne lisent pas cette colonne.)

**Constat de code relevé pendant ce parcours (important avant allumage)** : `console-actions-appel.ts:76-94` (`geste`) jette le résultat d'un refus (`r.ok === false`) : ni message, ni trace. La fiche reste « non proposé » sans dire pourquoi, alors que le service rend un message clair (dossier incomplet, empreinte absente, avenant précédent accepté, déjà actif). Les corrections n° 3 et n° 7 annonçaient « un message clair à l'équipe » : il n'arrive pas à l'écran. Correctif : faire rendre le message par l'action (`useActionState` ou paramètre de recherche après redirection) et l'afficher dans `BlocAvenantAppel.tsx`, avec un test du refus affiché.

## 5. `next build` et poids des pages

Build de production (`next build --webpack`, variables factices de build, `BUILD_SSG_VILLES_INDEXABLE_ONLY=true`, comme Gate B) : **réussi**.

| Cliquet (`pnpm bundle:check`, partition des `page-*.js` exacte et exhaustive) | Mesure | Plafond |
| --- | --- | --- |
| Shell partagé | 129,42 kB | 139 kB |
| `/appel` (deux buckets) | 14,07 kB / 106,75 kB | 110 kB |
| Somme des pages publiques | 259,6 kB | 302 kB |
| Somme de la console admin | **678,38 kB** | 683 kB (marge 4,6 kB) |
| `/tour-france-ia`, `/galerie`, `/implantations`, widget | 3,65 / 2,35 / 0,9 / 4,37 kB | 75 / 75 / 72 / 30 kB |

`pnpm bundle:apporteur` : toutes les pages de l'espace et des pages publiques d'équipe sous leur plafond ; `/avenant-appel` et `/demandes` à 135,1 Ko pour 137,7 Ko. Remarque : la branche de retouches ajoute un peu de console (confirmations avec focus) ; la marge admin de 4,6 kB est à surveiller à sa réunion.

## 6 bis. Commits de la branche de retouches arrivés pendant ce contrôle

Après `git fetch` en fin de contrôle : `claude/appel-assemblage` est inchangée (`0702600e3f`), `claude/appel-retouches-finales` **n'est toujours pas réunie** et a reçu deux commits (tête `bfafd48e0a`), relus ici :

- `acdb4e6c01` — une panne de lecture de l'examen n'arrête plus toute l'étape des commissions : seules les présentations nées d'un appel attendent (rien de créé ni versé pour elles), une alerte par jour, les autres suivent leur cours. Règle la remarque « mineur, seulement en panne » du point 2 (`passage-quotidien.ts:1539`). `debutDePrise` est remplacé par `debutDeLIntervalle`, identique ligne à ligne (`regles.ts:347-351`). Correct à la lecture ; test Postgres ajouté (`examen-panne-commissions-postgres.spec.ts`) non joué ici.
- `bfafd48e0a` — mini-schéma de `examen-appel-simultane.spec.ts` remis à niveau : joué ici sur le code de la tête, **5 verts** (ferme le défaut 13 de la recette).

## Ce qui n'a pas été fait

- Gardes non retirées une à une dans ce contrôle (déjà fait par les routines de correction, voir leurs verdicts) ; ce contrôle s'appuie sur leurs tests, rejoués verts.
- `tsc`, ESLint, Prettier : sans objet (aucun code modifié).
- `examen-panne-commissions-postgres.spec.ts` et les tests unitaires de la branche de retouches : non joués (branche non réunie).
