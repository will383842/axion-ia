# Verdict : audit avant code de P4, P5 et P6 (règle `appel_v4`)

Audit en lecture seule, fait le 19/12/2026. Angle : intégrité des données, réservation (qui ouvre une rémunération), messages perdus ou envoyés deux fois.

Ce qui a été lu :

| Source | Commit |
| --- | --- |
| `main` | `02e54d9662` |
| `claude/lecteurs-regime-appel` (#4093) | `888ac5c6c9` |
| `claude/alerte-telegram-fiable` (#4097) | `6630b3ecd5` |
| `claude/gabarits-appel` (#4103) | `3cbbdc55a8` |
| `claude/appel-fondations` | **n'existe pas** sur le dépôt |
| `claude/appel-reel-actions` (lue en plus : les gestes de la carte) | `e702ffad89` |

Les numéros de ligne renvoient à `main`, sauf quand une branche est nommée.

---

## 1. Verdict en une phrase

**On peut coder P4, P5 et P6, à condition d'appliquer d'abord les 12 corrections bloquantes ci-dessous.** Sans elles : une place d'établissement peut rester bloquée pour toujours, une alerte peut partir trois fois, une réservation peut naître après l'heure, et le collaborateur peut voir les coordonnées du client après que la demande est passée à Axion-IA.com.

---

## 2. Les 12 corrections bloquantes

1. **Une seule transaction pour l'échéance (P4).** Aujourd'hui, `passerEcheances` écrit la reprise (`garde.ts:561`), puis ouvre une **seconde** transaction pour la prise en charge (`garde.ts:576`, puis `prise-en-charge-societe.ts:121-139`), puis défait la reprise si celle-ci échoue (`garde.ts:595`). Il existe donc une fenêtre où la reprise est écrite sans prise en charge, et un arrêt du worker à cet endroit laisse une ligne incomplète. Pour `appel_v4` : **reprise, `appel_etat='echue'` et prise en charge dans UNE transaction Serializable**. Il faut sortir de `prendreEnCharge` une fonction `prendreEnChargeDansTx(tx, …)` qui n'ouvre pas sa propre transaction. `prendreEnCharge` l'appelle, et les autres appelants restent inchangés.
2. **Le verrou SIREN en PREMIÈRE requête, chez TOUS les écrivains d'une ligne `appel_v4`.** C'est le cas de l'échéance, de « Je prends », de l'essai, du contact, de l'attribution forcée et de la réparation. Le clic actuel de `garde_v3` lit puis écrit la ligne (`garde-clic.ts:121` et `:146`) **avant** de prendre le verrou (`garde-clic.ts:202`). Si l'échéance prend le verrou puis écrit la même ligne, les deux s'attendent mutuellement : c'est un interblocage. Le moteur des gestes `appel_v4` n'est pas encore écrit : il doit prendre le verrou d'abord. Sans SIREN, prendre un verrou `apporteurs-demande:<id>`.
3. **Relancer aussi sur interblocage.** `estConflitSerialisation` (`serialisation.ts:22-27`) ne reconnaît que `P2034` et `P2010/40001`. Il faut y ajouter `P2010` avec le code `40P01`. Le `P2034` de Prisma couvre déjà l'interblocage dans une transaction interactive, mais pas une requête brute (le verrou en est une).
4. **Relire l'heure à chaque essai.** Dans la fonction passée à `avecRelanceSerialisation`, écrire `const maintenant = new Date()` **à l'intérieur** de la fonction, jamais au-dessus. Après une relance, l'heure a changé : un clic peut être devenu tardif, une échéance peut être devenue due.
5. **Contrôler l'occupation à l'heure RELUE, mais dater la prise en charge de l'heure limite.** `prendreEnCharge(siren, siret, …, limite)` (`garde.ts:381-382`) utilise la même date pour contrôler l'occupation et pour l'enregistrement. Si le worker est resté arrêté plusieurs heures, une occupation née entre l'heure limite et le passage n'est pas vue, et on obtient deux occupants. Il faut deux paramètres : `controleAt = maintenant relu` et `enregistreeAt = limite`.
6. **Tout écrivain qui pose `repriseAt` sur une ligne `appel_v4` sort aussi `appel_etat` de `option` ou `essai`.** Sinon l'index unique partiel `team_member_demandes_une_option_par_siret` garde la place de l'établissement **pour toujours** : plus aucune option n'est possible sur ce SIRET. Les écrivains concernés sur `main` ne connaissent pas `appel_etat` : `reprendreSansFenetre` (`fenetre.ts:81-84`), `reprise.ts:37`, la reprise manuelle de la console, et le filet des régimes inconnus (branche #4093, `garde.ts`). Deux actions : (a) ces écrivains excluent `regime='appel_v4'` de leur `where` ; (b) la réparation de P4 rattrape ce qui serait passé quand même.
7. **Un seul émetteur par alerte.** Pour une ligne `appel_v4`, l'échéance de P4 **n'appelle pas** `alerterDemandeNonRappelee`, contrairement à `garde.ts:617` pour `garde_v3`. U1 appartient à P5. Le motif de reprise `appel_v4` est **nouveau**, par exemple `appel_echu` (20 caractères au plus), et il n'entre **pas** dans `MOTIFS_ALERTES` de `alertes-reprise.ts`. Sinon trois sources préviennent pour la même demande.
8. **Le contact « à temps » écrit `rappelPersonneAt`.** Les lecteurs de la branche #4093 (`etat-rappel.ts`, `relances.ts`) ne savent qu'une demande est rappelée **que** par `rappelPersonneAt`. Un contact qui n'écrirait qu'`appel_contact_id` serait affiché « à appeler par Axion-IA.com », relancé, et alerté par P5. Il écrit aussi `affectation='gardee'` : le lecteur au départ de `demande-appel-reservee` l'exige (branche #4103, `reglesReservee`).
9. **Le masque des coordonnées dépend de l'heure** (point d'écran (a), section 8).
10. **Une option ouverte doit compter comme occupation.** `perimetreOccupe` (`occupation.ts:110-121`) ne lit que les présentations et les prises en charge, jamais `team_member_demandes`. Pendant une option, un AUTRE apporteur peut déclarer la même entreprise par la déclaration ordinaire et obtenir une réservation. Le titulaire de l'option peut aussi contourner la règle en déclarant lui-même l'entreprise de sa demande (`declaration-entreprise.ts:253`). C'est un prérequis de P6 : soit `perimetreOccupe` voit une offre ou une option `appel_v4` encore ouverte (ou échue et pas encore traitée) sur le périmètre, soit la déclaration ordinaire refuse sur ce périmètre. Le dirigeant tranche ; à défaut, appliquer la première option.
11. **Fusionner #4103 et attendre sa mise en ligne sur le worker avant P6.** Les gabarits `demande-appel-*` n'ont **aucun gabarit de repli** (charge `v: 1` exigée, branche #4103 `types.ts`). Un worker plus ancien qui reçoit un de ces noms échoue franchement après les reports. Vérifier sur le worker que le code de #4103 est présent avant de fusionner le premier émetteur.
12. **« Une fois par demande » ne repose jamais sur le seul `jobId`.** `removeOnComplete` efface les anciens identifiants. Chaque envoi « unique » **réserve d'abord une colonne** par une écriture conditionnelle, puis met en file après la transaction. C'est ce que fait déjà `passerRappels` (`garde.ts:447-459`).

---

## 3. P4 : échéance, réparation, rattrapage des e-mails

### 3.1 Où brancher

- Dans `passerGardes` (`garde.ts:694-718`), ajouter `passerEcheancesAppel` puis `reparerAppelsIncomplets`, **dans les deux branches** (interrupteur allumé et éteint). Interrupteur éteint : `envoyer` est muet, la reprise reste écrite.
- `rattrapage-emails-appel.ts` (nouveau) est appelé par `passerReprise` (`apporteur-crons-worker.ts:471-502`) dans son propre `try`. Une panne du rattrapage ne doit ni bloquer les alertes ni empêcher `noterReussite("demandes-reprise")` (ligne 501).
- Ordre dans le passage : **P4 échéance → réparation → P5 alertes → rattrapage des e-mails → reste existant.** U1 part ainsi dans le même passage que la reprise, et un rattrapage lent ne retarde pas une alerte.
- Aucune nouvelle tâche BullMQ et aucune nouvelle forme de charge : on reste dans `demandes-reprise` (concurrence 1, `apporteur-crons-worker.ts:547`).

### 3.2 La transaction d'échéance

Sélection, hors transaction (lot de 200, tri par heure limite) : `regime='appel_v4'`, `repriseAt IS NULL`, `rappelPersonneAt IS NULL`, `appelContactId IS NULL`, et l'une des deux conditions suivantes :

- offre non prise : `appelEtat IS NULL`, `appelPrisAt IS NULL`, `gardeJusquAt <= maintenant` ;
- option ou essai : `appelEtat IN ('option','essai')`, `appelJusquAt <= maintenant`.

Pour chaque ligne, `avecRelanceSerialisation(() => prisma.$transaction(async tx => { … }, OPTIONS_SERIALIZABLE))` :

1. `maintenant = new Date()` (correction 4) ;
2. `pg_advisory_xact_lock(hashtext('apporteurs-siren:' || siren))`, en **première** requête. Le SIREN est lu dans la sélection ; s'il a changé à la relecture (étape 3), on abandonne et le passage suivant reprend ;
3. relire la ligne dans `tx` ;
4. écriture **conditionnelle** de la reprise : `updateMany where { id, regime:'appel_v4', repriseAt:null, rappelPersonneAt:null, appelContactId:null, <la même branche que la sélection, avec maintenant relu> }`, `data { repriseAt: limite, repriseMotif:'appel_echu', reprisePar:'systeme', appelEtat:'echue' }`. Si `count !== 1`, on sort sans rien écrire : un clic, un contact ou un autre passage a gagné ;
5. `prendreEnChargeDansTx(tx, siren, siret, { controleAt: maintenant, enregistreeAt: limite })` (corrections 1 et 5). Un refus `occupee` ou `fenetre_premier_rang` ne défait pas la reprise : la demande revient bien à Axion-IA.com. On garde le refus pour la trace et pour le texte de U1 (« entreprise déjà suivie : vérifier avant d'appeler ») ;
6. après la transaction : la trace `demande.reprise` et la mise en file de `demande-appel-delai-fini` (corrections 12 et 3.4). **Pas d'alerte ici** (correction 7).

`limite` vaut `appelJusquAt` pour une option ou un essai, et `gardeJusquAt` pour une offre non prise.

Le compteur d'échecs en mémoire (`garde.ts:509`) suffit : il compte des transactions entières, plus des demi-écritures.

### 3.3 Réparation des lignes échues incomplètes

Elle est idempotente, prend le même verrou et ouvre une transaction par ligne :

| Ligne trouvée | Écriture conditionnelle |
| --- | --- |
| `appel_etat IN ('option','essai')` et (`repriseAt` posé ou `rappelPersonneAt` posé) | `appel_etat` = `echue` si reprise, `contact` si contact |
| `appel_etat='echue'` et `repriseAt IS NULL` et `appelContactId IS NULL` | `repriseAt = appelJusquAt`, motif `appel_echu`, puis prise en charge dans la même transaction |
| `appel_etat='echue'`, reprise posée, aucune prise en charge sur le périmètre, SIREN connu | prise en charge (`occupee` = déjà fait, on ne fait rien de plus) |

Chaque réparation laisse une trace `demande.reparee` (identifiants seulement). Au-delà de 3 lignes réparées dans un passage : signalement Sentry, nom d'étape seulement. Une réparation fréquente révèle un écrivain fautif.

### 3.4 Rattrapage des e-mails (`rattrapage-emails-appel.ts`)

L'e-mail part **après** la transaction. Si le processus meurt entre les deux, il n'y a aucune trace : c'est la seule perte possible, et le rattrapage la couvre.

- **Signal « absent »** : aucune ligne `EmailLog` dont `jobId = jobIdSansDeuxPoints(<jobId attendu>)` et `template = <gabarit>`, ou une ligne close avec le motif `MOTIF_MISE_EN_FILE` (file injoignable : aucune tâche n'existe). Chercher toujours avec `jobIdSansDeuxPoints`, sinon on ne trouve jamais rien.
- **Délai** : 10 minutes après la date de la colonne de réservation (ex. `appelPrisAt` pour A3, `repriseAt` pour A6, `c2DemandeAt` pour C2).
- **3 fois au plus** : compter les traces `teamMemberEvent` `demande.email_rattrape` portant `{ demandeId, gabarit }`. Le compte est en base : un Redis vidé ne remet pas le compteur à zéro. Au 4e constat : signalement Sentry, sans nouvel envoi.
- **« Encore vrai »** : appeler, avant la mise en file, la même règle que le lecteur au départ (branche #4103, `relecture-au-depart.ts`). Il faut sortir des lecteurs une fonction pure `motifRetenueAppel(gabarit, ligne, maintenant)` partagée par les deux. Le worker revérifie au départ, de toute façon.
- **Garé en validation** (`garePourValidation`) : `enqueueEmail` ne pose pas de ligne `EmailLog` (`queues.ts:1464-1482`). Le rattrapage le prendrait pour « absent » et remplirait la corbeille. Les gabarits `demande-appel-*` restent **hors** corbeille (`resoudreMode`). Le rattrapage cherche aussi une ligne d'outbox portant le même `jobId`, et si elle existe, il n'agit pas.
- Interrupteur éteint : aucun rattrapage des e-mails `demande-appel-*` (ils seraient annulés au départ).

### 3.5 Pannes

| Panne | Effet attendu |
| --- | --- |
| Worker arrêté | Rien n'est écrit. Les lecteurs (#4093) affichent déjà « à appeler par Axion-IA.com » dès l'heure passée. Le masque (a) cache les coordonnées dès l'heure. Au redémarrage, la reprise est datée de l'heure limite. |
| Redis coupé | P4 n'en dépend pas. La mise en file échoue : `EmailLog` est clos `MOTIF_MISE_EN_FILE` et le rattrapage relance. |
| Colonne ou table absente | `P2021` / `P2022` : sortie silencieuse, comme `garde.ts:713-716`. La migration `20261218100000_demandes_appel_reel` est déjà sur `main`. |
| App et worker de versions différentes | Un ancien worker ne connaît pas `appel_v4` et ne touche pas ces lignes (`passerEcheances` filtre `garde_v3`). Le filet de #4093 exclut `appel_v4`. Une ancienne app ne pose pas `appel_v4`. Pas de risque tant que l'écrivain du régime (`regimeDemande` qui rend `appel_v4`) arrive **après** P4. |
| Conflit 40001 ou 40P01 | Relance bornée (4 essais) avec l'heure relue, puis passage suivant. |

### 3.6 Tests Postgres obligatoires (P4)

Dans `tests/integration/appel-v4/`, **et ajouter l'étape dans `.github/workflows/ci.yml`** : les dossiers d'intégration y sont listés un par un (vers la ligne 2832), et un dossier non listé ne tourne jamais.

1. Clic « Je prends » et échéance lancés en même temps sur une offre, à l'heure limite moins 1 ms et plus 1 ms : exactement un gagnant, jamais `appelPrisAt` et `repriseAt` à la fois.
2. Contact et échéance d'option en même temps : jamais de présentation et de prise en charge à la fois.
3. Deux passages d'échéance en même temps sur la même ligne : une seule prise en charge, une seule trace.
4. Interblocage provoqué (A prend le verrou SIREN puis la ligne, B l'inverse) : relance réussie, aucune exception remontée.
5. Option échue avec une occupation née APRÈS l'heure limite : pas de seconde occupation (correction 5).
6. Après l'échéance, une nouvelle option sur le même SIRET est acceptée par l'index unique partiel.
7. Réparation : chacun des trois cas du tableau 3.3, puis un second passage qui n'écrit plus rien.
8. Panne simulée entre la reprise et la prise en charge : rien n'est écrit (transaction annulée).

---

## 4. P5 : alertes urgentes (`alertes-appel.ts`)

### 4.1 Règles

- **U1** : `repriseMotif='appel_echu'`, `rappelAxionAt IS NULL`. Part au premier passage après la reprise. Clé `appel-u1:<demandeId>`.
- **U2** : l'heure promise au client (`promesseClientAt`) est dépassée sans rappel d'Axion-IA.com. Clé `appel-u2:<demandeId>`.
- **U3** : deux heures ouvrées après la reprise, toujours sans rappel. Clé `appel-u3:<demandeId>`. Mêmes heures ouvrées que `etat-rappel.ts` (`minutesOuvreesEntre`).
- Condition d'arrêt pour les trois : `rappelAxionAt` posé, `issue <> 'en_cours'`, rendez-vous pris, ou demande effacée.
- 15 alertes par passage au plus, les plus anciennes d'abord. Le reste passe au passage suivant.
- Message sans donnée personnelle : étape, lien de la console, et « entreprise déjà suivie » si la prise en charge a été refusée (section 3.2, étape 5).

### 4.2 Le modèle à deux clés (branche #4097) : ce qu'il garantit, ce qu'il ne garantit pas

`alerterUrgent` (#4097) ne perd rien **parce que P5 relit l'état en base à chaque passage** : la base dit ce qui est dû, Redis dit seulement ce qui est déjà parti. À garder tel quel. Trois corrections :

1. **Redis coupé = `sans_garde` = un envoi à chaque passage.** Avec une alerte due pendant des heures, cela ferait une alerte toutes les 5 minutes. Correction : en `sans_garde`, P5 n'envoie que si le moment où l'alerte devient due tombe dans la fenêtre du passage (`maintenant - 5 min < dû <= maintenant`). Une perte reste possible si Redis ET Telegram tombent ensemble : c'est accepté, et le repli e-mail ci-dessous la couvre.
2. **Repli par e-mail après 3 échecs** : compter les échecs dans la base (trace `teamMemberEvent` `demande.alerte_echec` avec `{ demandeId, etape }`), pas dans Redis. `non_configure` passe au repli **tout de suite**, sans attendre 3 échecs. L'e-mail de repli est INTERNE, n'est pas soumis à `equipe.garde_demandes`, et porte un `jobId` stable `appel-alerte-repli-<etape>-<demandeId>` vérifié dans `EmailLog` avant la mise en file (même règle qu'en 3.4).
3. **Délai Telegram borné à 10 s** par envoi. Avec 15 envois, un passage tient sous le verrou de tâche (120 s) et la clé « en cours » (120 s) ne peut pas expirer pendant un envoi en vol, ce qui ferait un doublon.

### 4.3 Doublons avec l'existant

- `alertes-reprise.ts` alerte aussi « reprise » et « non recontactée ». Son filtre `MOTIFS_ALERTES` exclut déjà `garde_echue`, et il exclura `appel_echu` (correction 7). Ajouter un test qui le verrouille.
- `passerEcheances` (`garde.ts:617`) ne voit pas `appel_v4` (filtre `regime: 'garde_v3'`). À garder ainsi.
- P5 ne dépend **pas** de l'interrupteur `fenetreRappel`, contrairement à `alertes-reprise.ts:50-58`. Les alertes internes vivent même interrupteur éteint.

### 4.4 Tests Postgres et Redis obligatoires (P5)

1. Deux passages en même temps : une seule alerte par clé.
2. Worker arrêté entre la pose de la clé « en cours » et l'envoi : l'alerte repart après 120 s.
3. Redis coupé pendant 30 minutes : une seule alerte U1 (fenêtre du passage).
4. Telegram en échec 3 fois : un seul e-mail de repli, même si le passage tourne encore 10 fois.
5. `rappelAxionAt` posé entre U1 et U3 : U3 ne part pas.
6. Une ligne `garde_v3` ou vide ne déclenche jamais U1, U2 ni U3.

---

## 5. P6 : émetteurs

Règle commune : **écriture conditionnelle de réservation dans la transaction → commit → mise en file avec `jobId` stable et charge `v: 1`, `demandeId`, `limiteAt` → relecture au départ (#4103).** Aucune coordonnée du client dans une charge, un `jobId` ou un journal.

### 5.1 `informer.ts` (offre A1)

- Pour `appel_v4` : gabarit `demande-appel-offre`, `jobId` `demande-appel-offre-<demandeId>`.
- **Ne jamais ouvrir de fenêtre de 4 heures ni appeler `reprendreSansFenetre`** pour une ligne `appel_v4`. Aujourd'hui la condition `fenetre && !ouverte && !enGarde` (`informer.ts:192`) reprendrait la ligne aussitôt, avec le motif `sans_fenetre`, si `enGarde` ne couvrait pas le nouveau régime. Il faut calculer `enGarde` à partir du **régime de la ligne**, pas seulement de l'issue de `poserGarde`.
- `transmiseAt` reste écrit après la mise en file (`informer.ts:58-71`). Le rattrapage se fonde sur `EmailLog`, pas sur `transmiseAt`.

### 5.2 `garde-clic.ts` (« Je prends » : A3, puis essai et contact par le moteur des gestes)

- **Prendre** : verrou d'abord (correction 2), puis `updateMany where { id, apporteurId, regime:'appel_v4', appelEtat:null, appelPrisAt:null, repriseAt:null, gardeJusquAt:{gt: maintenant} }`, `data { appelPrisAt, appelEtat:'option', appelJusquAt }`. Une violation de l'index unique (`P2002`) rend `deja_prise`, jamais `indisponible`. S'il existe sur le SIRET une option échue que P4 n'a pas encore traitée : refuser par `deja_prise`. À l'heure, la demande était à Axion-IA.com : c'est vrai. Puis A3 `demande-appel-coordonnees-<demandeId>` après le commit. Un second clic renvoie `deja` et ne déclenche aucun envoi.
- **Essai** : clé `cle_envoi` (index unique `(demande_id, cle_envoi)`) contre le double envoi, et `prolongationsVues` comparé dans le `where`. Au plus 2. `appelJusquAt` est reculé d'un jour ouvré, une seule fois par essai. A5 porte le numéro dans son `jobId` : `demande-appel-rappeler-<demandeId>-<n>`. Sinon le second rappel est tantôt ignoré, tantôt envoyé, selon ce que Redis a gardé.
- **Message au client (C2), une seule fois par demande** : `updateMany where { id, c2DemandeAt: null }` → `c2DemandeAt = maintenant`, dans la transaction de l'essai. Après le commit : mise en file de `demande-appel-client-essai-<demandeId>`, puis `c2EnvoyeAt`. Le lecteur au départ de C2 (#4103 `relireClientEssai`) ne vérifie pas l'unicité : c'est la colonne qui la porte.
- **Contact** : section 8 (b). À temps : présentation et réservation dans la même transaction (même chemin que `reserver`, `garde-clic.ts:188-268`), `appelContactId`, `appelEtat='contact'`, `rappelPersonneAt`, `affectation='gardee'` (correction 8). Puis A7 `demande-appel-reservee-<demandeId>`.
- À corriger au passage : `occupeeParUnAutre` lit les réservations hors de la transaction (`garde-occupation.ts:30` appelle `lireReservations` sans `db`). Passer `db`.

### 5.3 `affectation-forcee.ts` (A9)

- Dans la transaction existante, après le verrou (`affectation-forcee.ts:228`) : lire les lignes `appel_v4` du périmètre dont `appel_etat IN ('option','essai')`.
  - Option d'un AUTRE apporteur encore dans son heure : **refus** (« option en cours jusqu'à … »). L'attribution forcée ne retire pas une option avant son délai.
  - Option échue : la fermer dans la même transaction (`appel_etat='echue'`, reprise `appel_echu` si elle manque), comme la réparation de P4.
  - Option du MÊME apporteur : la fermer en `appel_etat='attribuee'` (valeur nouvelle, tenue par le code et lue par #4093 comme une fin) et lier la présentation.
- **Un seul e-mail** : pour une demande `appel_v4`, `demande-appel-attribuee-<demandeId>` **remplace** `annoncerAttribution` (`affectation-forcee.ts:397`). Pour toute autre attribution, `annoncerAttribution` reste comme aujourd'hui. Le choix se fait sur le régime de la demande liée, jamais sur l'interrupteur.
- **Correction du lecteur A9 (#4103)** : `motifCommunAppelApporteur` annule tout e-mail si `equipe.garde_demandes` est éteint. Pour A9, cela signifie une attribution forcée confirmée **et aucun e-mail du tout**, puisque l'annonce est remplacée. A9 doit être exempté du contrôle d'interrupteur : c'est l'annonce d'un fait acquis, pas un message du parcours d'appel. Les autres contrôles restent (opposition, apporteur actif).
- À corriger au passage : `lireReservations` hors transaction (`affectation-forcee.ts:252`). Passer `tx`.

### 5.4 `reponses-entrantes-contact.ts` (A8)

- Après l'écriture de la réponse (`reponses-entrantes-contact.ts:793`) : si la demande liée (`team_member_demandes.submission_id`) est `appel_v4` et que l'apporteur en est encore chargé, mettre en file `demande-appel-reponse-<idRéponse>`. Une fois par réponse, pas par demande : chaque réponse du client est un fait nouveau. Ne jamais l'envoyer pour une réponse automatique ni pour le dossier Spam.
- L'alerte interne `CONTACT_REPLIED` (`alerterReponsesRecues`, ligne 886) doit dire quand une option est en cours (« option du collaborateur jusqu'à … : ne pas rappeler »). Sinon Axion-IA.com rappelle le client pendant l'option.
- `remettreAtraiter` (ligne 1072) ne touche pas `team_member_demandes`. À garder ainsi.

### 5.5 Correction du lecteur A6 (#4103)

`reglesDelaiFini` ne vérifie pas que la demande est bien reprise. Ajouter : `repriseAt` posé **et** `appelEtat='echue'`. Sinon un A6 mis en file pendant une transaction ensuite annulée dirait « Axion-IA.com s'occupe de la demande » à tort.

### 5.6 Tests Postgres obligatoires (P6)

1. Double clic « Je prends » en parallèle : une option, un seul A3.
2. Deux demandes sur le même SIRET prises en même temps : une option, l'autre `deja_prise`.
3. Deux essais : `prolongations=2`, deux A5 de `jobId` distincts, **un seul C2**, et un troisième essai refusé.
4. Même `cle_envoi` envoyé deux fois : une seule ligne au journal.
5. Attribution forcée face à une option ouverte d'un autre apporteur : refus. Face à une option échue : option fermée et place du SIRET libérée.
6. Attribution forcée d'une demande `appel_v4` : un seul e-mail (A9), aucun `apporteur-attribution-confirmee`.
7. Option ouverte : la déclaration ordinaire d'un autre apporteur sur le même périmètre est refusée (correction 10).
8. Réponse du client pendant l'option : un A8, et l'alerte interne mentionne l'option.

---

## 6. Interrupteur éteint avec des lignes ouvertes

| Élément | Interrupteur éteint |
| --- | --- |
| Échéance (P4), réparation | **tourne** (`passerGardes`, branche éteinte) |
| Prise en charge datée de l'heure limite | **écrite** |
| Alertes U1, U2, U3 et repli e-mail interne | **partent** |
| E-mails à l'apporteur (A1 à A8) et au client (C2) | **coupés** (relus au départ) |
| A9, attribution forcée | **part** (section 5.3) |
| Rattrapage des e-mails `demande-appel-*` | **ne tourne pas** |
| « Je prends », essai et contact sur une offre déjà posée | **acceptés** jusqu'à l'heure (même décision que `garde_v3`, `garde-clic.ts:27-29`) |

Test : interrupteur éteint, une option échue → reprise et prise en charge écrites, U1 partie, aucun `EmailLog` `demande-appel-*` créé.

---

## 7. Ordre de fusion

1. **#4103** (gabarits dormants), avec les corrections 5.3 (A9) et 5.5 (A6). **Attendre sa mise en ligne sur le worker.**
2. **#4097** (alerte à deux clés).
3. **#4093** (lecteurs), avec le masque à l'heure (section 8 (a)).
4. **PR P4-socle** : `serialisation.ts` (40P01), `prendreEnChargeDansTx`, et l'exclusion d'`appel_v4` dans `fenetre.ts`, `reprise.ts` et la reprise de la console (correction 6).
5. **PR P4** : `garde.ts` (échéance et réparation), `garde-repository.ts` (motif `appel_echu`, états), `rattrapage-emails-appel.ts`, `apporteur-crons-worker.ts`.
6. **PR P5** : `alertes-appel.ts` et son branchement (une ligne dans `apporteur-crons-worker.ts`). Fusionner **après** P4 pour éviter le conflit sur le worker.
7. **PR occupation** (correction 10) : `occupation.ts`, `declaration-entreprise.ts`.
8. **PR P6** : `informer.ts`, `garde-clic.ts` et le moteur des gestes, `affectation-forcee.ts`, `reponses-entrantes-contact.ts`, `garde-occupation.ts`.
9. En dernier, et seul : l'écrivain du régime (`regimeDemande` qui rend `appel_v4`). Tant qu'il n'existe pas, aucune ligne n'entre dans le régime, et P4 à P6 restent sans effet en production.

Aucune de ces PR n'ajoute de migration : les colonnes et les index sont déjà sur `main`. On respecte donc la règle « une migration par mise en ligne ».

Fichiers disjoints : chaque fichier ci-dessus appartient à une seule PR. Seul `apporteur-crons-worker.ts` est touché deux fois (P4, puis P5), d'où l'ordre imposé. Chaque PR ajoute son propre dossier sous `tests/integration/appel-v4-*` et sa propre étape dans `ci.yml`. Les étapes sont à ajouter à des endroits différents du fichier pour éviter les conflits. À défaut, regrouper ces ajouts dans la PR P4-socle.

---

## 8. Les deux points d'écran, tranchés

### (a) Masquer les coordonnées du client dès l'heure passée, même si la demande est prise ?

**OUI.** À l'heure pile, la demande est à Axion-IA.com, que le worker l'ait écrit ou non. Montrer les coordonnées après l'heure invite un second appel au client et brouille la question de savoir qui a droit à la rémunération.

Le masque de #4093 (`masque-coordonnees.ts`) affiche les coordonnées tant que `appelPrisAt && !repriseAt`. Il dépend donc du passage du worker (5 minutes, ou des heures s'il est arrêté). Règle à coder :

```
visible = appelPrisAt posé
          ET repriseAt vide
          ET (appelContactId posé  OU  maintenant < appelJusquAt)
```

`maintenant` est passé en paramètre : la fonction reste pure. Le même masque sert à l'espace et à l'export, comme aujourd'hui. Une fois le contact déclaré à temps, les coordonnées restent visibles : l'entreprise est réservée.

### (b) Un contact envoyé après l'heure, depuis une feuille déjà ouverte, est journalisé « non_retenue » sans réserver ?

**OUI.** L'heure qui compte est **l'heure de réception par le serveur** (`declare_at`), jamais l'heure du fait saisie dans le formulaire (`fait_at`). Le formulaire accepte une heure passée (branche `appel-reel-actions`, `lireFaitAt`) : si `fait_at` décidait, une déclaration tardive pourrait réserver.

Dans la transaction du contact, verrou d'abord, si `maintenant >= appelJusquAt` ou si `repriseAt` est posé :

- écrire la ligne du journal `team_member_demande_appels` avec `controle='non_retenue'`, `controle_at = maintenant` et la clé `cle_envoi`, pour que le fait ne soit pas perdu (l'appel a peut-être eu lieu, et l'équipe doit le savoir avant d'appeler) ;
- **rien d'autre** : ni présentation, ni `appelContactId`, ni `rappelPersonneAt`, ni `affectation` ;
- rendre `trop_tard` à l'écran ;
- P5 continue : un contact tardif ne vaut pas rappel d'Axion-IA.com. Le texte de U1 ou U3 signale « un contact tardif a été déclaré ».

Test Postgres : une feuille ouverte avant l'heure et envoyée 1 ms après → une ligne `non_retenue`, aucune présentation, et la reprise est faite (ou se fait au passage suivant).

---

## 9. Hors périmètre, à trancher plus tard

- `garde-clic.ts:251` lit l'avenant hors transaction. C'est une lecture seule et le risque est faible ; à aligner quand le moteur des gestes sera écrit.
- Les heures ouvrées de l'essai (« un jour ouvré ») doivent venir de la même source que le calendrier de l'équipe (#4098, fusionnée). Ne pas en recopier une seconde.
