# ADR 0051 — Apporteurs d'affaires : où s'arrête la console, où commence Axion Partners

- **Statut** : **ACCEPTÉ** — décision B1 de Will, 2026-09-19 (« fais tout selon tes recommandations »).
  **RÉVISÉ le 2026-12-28** — décision de Will : le CRM Pro reçoit tous les apporteurs, y compris
  ceux qui n'ont pas encore signé, avec leur prénom, leur nom et leur étape, bien distingués
  entre eux (§ m). La décision B2 du 2026-09-19 (« le CRM ne le voit pas ») est remplacée.
- **Date** : 2026-09-19, révisé le 2026-12-28
- **Auteur** : Claude, unité P2 du plan « tunnel apporteurs » du 2026-09-19
- **Référence** : `src/features/commercial-application/`, `src/lib/commercial-application/est-apporteur.ts`, `src/server/crm-sync/reconcile.ts`, ADR 0047, `axion-apporteurs/docs/DECISIONS.md` (HYP-E1-7), `axion-apporteurs/docs/REQUIREMENTS.md`

## Pourquoi cet ADR existe

Trois systèmes voient un candidat apporteur, et aucun document ne disait lequel fait foi
à quel moment :

- la **console** du site, où arrivent le premier contact, le dossier et l'échange ;
- le **CRM Pro**, qui recevait le dossier complet jusqu'au 2026-09-19, alors que la règle
  du 2026-09-04 est que rien n'y part sans la validation de Will ;
- **Axion Partners** (`axion-apporteurs`), l'application qui portera l'apporteur sous
  contrat, et qui n'a aucune production aujourd'hui (ni application, ni DNS).

La décision B2 du même jour a coupé l'envoi au CRM ; la révision du 2026-12-28 le rouvre par un
seul chemin, fermé et minimal (§ m). Il restait à écrire ce qui le remplaçait.
C'est l'objet de cet ADR. Il s'aligne sur HYP-E1-7 côté Partners (le tunnel reste dans
axionia en V1) ; Partners s'y aligne par sa propre gouvernance, et rien n'est écrit dans
son dépôt depuis celui-ci.

## La décision

> **La console porte le candidat apporteur jusqu'à l'échange. Axion Partners le porte à
> partir du contrat. Le CRM Pro reçoit une fiche de suivi minimale : qui, et à quelle étape. Il ne
> décide de rien.**

**Mise à jour (2026-12-28).** Tant qu'Axion Partners n'est pas en production, la console porte
aussi l'apporteur sous contrat. Elle fait foi à toutes les étapes ; le CRM suit.

### a) Qui fait foi, et jusqu'où

La console fait foi de « Nouveau contact » jusqu'à **« Échange fait »** ou **« Sans
suite »**. Axion Partners fait foi à partir du **contrat** : signature, vérifications
d'identité, commissions, espace apporteur. Rien de ce qui suit le contrat n'est construit
dans la console.

### b) Les tâches Partners EXT-T03, EXT-T04 et EXT-T05 sont assurées par la console en V1

| Tâche Partners | Intitulé                                                          | En V1, dans la console                                  |
| -------------- | ----------------------------------------------------------------- | ------------------------------------------------------- |
| EXT-T03        | Candidatures multi-canal : origine, canal, campagne, anti-doublon | origine et provenance portées par la `Submission`       |
| EXT-T04        | Saisie manuelle en console + pièce jointe CV                      | saisie manuelle **unitaire** (`saisie-manuelle.ts`)     |
| EXT-T05        | Import CSV de jobboard                                            | **pas d'import** : saisie unitaire, une ligne à la fois |

Les seuils qui rouvriraient la question, mesurés et non supposés (mesure R1) :

- **import** seulement si le volume entrant dépasse **10 candidatures par mois** — au
  19/09, août comptait 4 dossiers et septembre 3 dossiers et 5 écrans 1 ;
- **table dédiée** (au lieu de `Submission` + `details` JSON) seulement au-delà
  d'environ **500 lignes** apporteurs.

En deçà, un import ou une table coûtent plus qu'ils ne rapportent, et chacun ajoute un
chemin d'écriture de données personnelles à garder.

### c) L'envoi vers Partners part au clic « prêt à signer »

Jamais à la réception d'un dossier. Un candidat que personne n'a encore eu au téléphone
n'a rien à faire dans l'outil du contrat : l'envoyer à la réception reconstruirait, vers
Partners, exactement le défaut que B2 vient de corriger vers le CRM.

### d) L'adresse du candidat voyage par exception nommée ou par lecture authentifiée

Jamais par le SIREN : le SIREN désigne une entreprise, pas une personne, et ne peut pas
servir de clé pour transmettre les coordonnées d'un candidat. L'adresse passe soit dans
un envoi explicitement nommé (l'exception « prêt à signer » du point c), soit par une
lecture authentifiée côté Partners.

### e) La note est facultative

La note libre qui accompagne un candidat est facultative : son absence ne bloque ni
l'envoi ni aucune étape, et aucun classement n'est construit à partir d'elle.

### f) « Sans suite », pas « retenu / refusé »

La seule décision humaine côté console est « Sans suite ». Elle est écrite au journal et
annule les relances. On ne « refuse » pas un apporteur : il n'y a ni poste, ni
subordination, et le vocabulaire d'un recrutement salarié serait lui-même un indice de
requalification.

### g) L'échange de 15 min remplace le webinaire

Sur invitation manuelle seulement, par un événement Calendly dont le nom contient
« apporteur ». Le webinaire collectif n'est plus l'étape suivante du dossier.

### h) L'opposition suit la personne

Une opposition posée sur une ligne vaut pour **toutes** les lignes de la même personne
(même `contactEmailHash`) : premier contact, écran 1, dossier complet, saisie manuelle.
Elle l'accompagne aussi si la personne est un jour transmise à Partners.

### i) `details.candidatureRef` à la racine de `details`

La clé qui désigne la ligne de référence d'une personne vit à la **racine** de
`Submission.details`, **pas** sous `details.candidature` — ce bloc-là est la forme du
dossier, que Partners reprendra à son compte. Elle prépare la bascule sans rien fusionner
en base : la vue « une ligne par personne » est un regroupement à la lecture.

### j) Le module Partners « Support & messagerie » n'est pas reconstruit dans la console

`axion-apporteurs/docs/REQUIREMENTS.md:51` (module 20, 3 exigences) reste chez Partners.
La console envoie par ZeptoMail ; les réponses arrivent dans la boîte `contact@`, que la
console ne lit pas. **L'option D** — une adresse de réponse dédiée, lue par la console —
n'est envisagée qu'au-delà d'environ **10 réponses par jour**.

### k) Pas d'étape « Transmis pour contrat » avant la mise en production de Partners

Une étape qui dirait « transmis » vers une application qui n'existe pas mentirait à chaque
lecture de la fiche. Elle sera ajoutée le jour où Partners reçoit réellement quelque chose.

### l) Le `/contact` de type « recrutement » n'est PAS un dossier apporteur

Le formulaire de contact garde un type « recrutement » (`unified-contact/actions.ts`,
appel à `syncFormSubmissionToCrm`). Ce message produit une `Submission` avec
`details.unifiedType: "recrutement"` mais **sans** `subType: "candidature-commerciale"`.
Il est classé dans l'univers vivier par `crm-sync/enqueue.ts` (`universeOf`) et **reste
soumis aux drapeaux du vivier CRM** (ADR 0047). Décision consignée : il n'est pas concerné
par B2, et le prédicat `estApporteur` l'exclut explicitement — le rapprochement quotidien
continue donc de le réclamer s'il n'a pas été émis.

> **Mise à jour (2026-09-24, ADR 0047 § 4 ter).** Ce message ne part plus au CRM :
> `syncFormSubmissionToCrm` écarte le type « recrutement » au point d'entrée, et le
> rapprochement quotidien ne le réclame plus. Il reste distinct d'un dossier
> apporteur (`estApporteur` inchangé) ; seule son émission a changé.

### m) Le CRM Pro reçoit une fiche de suivi, par étape (révision du 2026-12-28)

**Une seule route** : la synchro signée du réseau d'apporteurs, rangée au CRM dans l'espace
réservé au réseau, jamais parmi les prospects clients. Émetteur : le worker, par relecture
périodique. Jamais un formulaire, une action de la console ni la file `crm_sync_outbox`.

**Huit étapes**, calculées par `etapeDuSuivi` et traduites en un seul endroit
(`src/lib/commercial-application/etapes-crm.ts`), avec les mêmes mots dans la console et au CRM :
Prospect, Rendez-vous pris, Contrat envoyé, Contrat signé (à contresigner), Actif, Suspendu
(effacement demandé), Terminé, Sans suite.

**Ce qui part, et rien d'autre** : référence, type, statut, dates du contrat, étape et sa date,
prénom, nom, empreinte de l'adresse. Le prénom et le nom ont leur réglage ; l'empreinte a le
sien. Jamais : adresse e-mail ou postale, téléphone, SIREN, IBAN, montant, commission, réponse au
dossier, note, pièce.

**Une personne = une ligne.** Avant le contrat, la référence est tirée au hasard
(`site:candidat:<id>`) : elle ne se calcule pas à partir de la personne. Au contrat, la même ligne
prend la référence de l'apporteur.

**L'opposition et l'effacement passent d'abord.** Ils sont relus juste avant chaque envoi. Une
personne opposée ou effacée qui n'a jamais été envoyée ne part pas. Si elle l'a déjà été, sa fiche
passe « Sans suite » (ou « Suspendu », « Terminé » sous contrat) et, en cas d'effacement ou
d'opposition avant contrat, son nom est vidé. Lecture en échec : rien ne part. Seule exception :
sous **contrat en cours**, la fiche d'une personne opposée part (le contrat continue), sans son nom.

**L'information d'abord.** Une personne qui n'est pas encore sous contrat ne part que si elle a pu
lire la mention publiée dans la politique de confidentialité. Même règle pour le nom et
l'empreinte de tous. Les autres restent dans la console, comptées.

**La mention commande les noms et les candidats.** Tant que la mention publiée ne cite pas le
prénom et le nom, le réglage des noms ne fait rien partir de nominatif ; tant qu'elle ne parle que
d'un contrat envoyé, le réglage des candidats (avant tout contrat) ne fait rien partir
(`MENTION_PUBLIEE`, `config.ts`).

**Qui est réputé informé** (à partir de `CRM_RESEAU_INFORMES_DEPUIS`) : la personne qui a signé son
contrat, rempli un formulaire du réseau, ou **vu au moins deux pages de son espace dans une même
visite** (un filtre de messagerie qui ouvre le lien reçu n'en ouvre qu'une ; qui n'en a vu qu'une
sera pris à sa visite suivante). Une ligne
d'information est posée sur toute page de l'espace dont l'ouverture est notée au journal des visites
(`apporteur_connexions`), et « Mon compte » la reprend. Le journal ne dit pas quelle page a été
vue : retirer la ligne d'une page retirerait la preuve. La ligne est un titre toujours visible, le
détail dans un dépliant fermé. La lecture du journal sert seulement à savoir qui est informé : elle
n'ajoute rien à ce qui est envoyé. Ne comptent jamais : la vue « en tant que »
(rien n'est écrit), une ouverture qui semble automatique, un appareil non reconnu (dont le détail
retiré après 12 mois), une tentative refusée, une demande de lien, une déconnexion. Journal
illisible : rien ne part. Limites : le journal ne distingue pas qui tient le lien, et un robot qui se
présente comme un navigateur n'est pas reconnu. La date doit être **postérieure à la mise en ligne
de la ligne d'information** : une visite plus ancienne ne l'a pas montrée. Un plancher dans le code
(`PLANCHER_INFORMES`, 3 janvier 2027, 00:00, heure de Paris) le tient : une date réglée avant lui
vaut absente. Si la mise en ligne de l'information est retardée, reculer le plancher.

**Jamais de première photo sans empreinte.** La photo à six clés (le CRM suspendrait toute la
prospection d'un apporteur arrivé sans empreinte) ne part que pour une fiche que le CRM a **accusée**
(`acquitte_le`, écrit sur la seule réponse « créé » ou « mis à jour »). Un envoi seulement tenté
(503, 404, délai, 422, « ignoré ») ne prouve rien, quel que soit le réglage changé ensuite : les
autres attendent les étapes, comptés `sans_empreinte`. De même, une clôture par étapes d'une fiche
jamais accusée ne part qu'en remplaçant la fiche candidat que le CRM tient déjà. **Contrepartie** :
après une réponse perdue, une clôture ne part plus d'elle-même. Une alerte sans donnée personnelle
la confie à un traitement à la main, une seule fois par fiche ; les fiches concernées sont les lignes
de `crm_reseau_synchro` marquées `empreinte_refusee = cloture_a_la_main`. Les envois réservés aux
apporteurs connus actifs attendent eux aussi l'accusé.

**Les candidatures à un emploi ne sont pas concernées** : l'ADR 0047 est inchangé. Une fiche
apporteur créée par nous depuis une candidature à une offre d'emploi ne part pas tant que la
personne n'a pas elle-même réservé un échange ou ouvert un dossier.

**Les dossiers d'essai ne partent pas.**

**L'empreinte commande** (accord du 28/12/2026 avec le CRM, qui suspend toute prospection pour un
apporteur sans empreinte) : son réglage éteint, ni étape, ni nom, ni contrat non contresigné ne
partent ; une personne sans adresse connue ne part pas. Une clôture ne part que pour une personne
dont le CRM a déjà accusé une empreinte (le cas d'une réponse perdue est traité plus haut), et sans
la clé des empreintes.

**Tout est éteint par défaut**, réglage par réglage. Cet ADR autorise le code, pas l'allumage :
chaque allumage demande une décision de Will.

**Le CRM ne modifie rien ici.** Aucun champ ne revient, sauf les oppositions et les effacements.

## Ce qui porte la décision dans le code

- **Aucun import de `@/server/crm-sync`** dans `src/features/commercial-application/` ni
  dans `src/components/forms/commercial-application/` — gardé par
  `tests/unit/ci/le-dossier-apporteur-ne-part-pas-au-crm.spec.ts`. Cette garde reste vraie après
  la révision : le tunnel n'émet rien lui-même, c'est le worker qui lit.
- **Une liste fermée d'émetteurs** vers la route du réseau, et deux fichiers du canal autorisés à
  lire les étapes (contrats ; prospects et rendez-vous) : `tests/unit/ci/seul-l-apporteur-contresigne-part-au-crm.spec.ts` (nom gardé
  pour l'historique).
- **Déclarations, indicateurs, démentis, historique, compléments** : toujours réservés aux
  apporteurs contresignés que le CRM connaît comme actifs.
- **Un seul critère « apporteur »** : `src/lib/commercial-application/est-apporteur.ts`
  (`estApporteur` en mémoire, `FILTRE_APPORTEUR_PRISMA` pour sélectionner). Jamais de
  `NOT` Prisma sur un chemin JSON pour exclure : un chemin absent rend NULL, et la ligne
  disparaît avec lui.
- **Le rapprochement CRM** (`crm-sync/reconcile.ts`, famille `submission`) écarte les
  dossiers apporteurs en mémoire : ils ne passent pas par la file d'envoi, et ne sont donc pas
  des « manquants ». Leur arrivée se lit dans « Synchro CRM », par étape.
- **Le consentement** : `memo-v4-2026-11-25`, l'étude de la demande d'apport d'affaires seule,
  enregistré dès l'écran 1 avec le texte affiché (`CONSENT_FORM_REFS.commercialApplication`).
  La finalité ne change pas avec la révision ; c'est la politique de confidentialité qui nomme le
  CRM.

## Ce que cette décision coûte

- **Les fiches déjà transmises au CRM y restent** tant que Will n'en a pas décidé
  (geste W4, hors de ce dépôt). Ce dépôt ne les touche pas, et aucune session ne les
  touche côté CRM. Le détail de ce qui reste à vérifier au moment de W4 est tenu hors
  du dépôt.
- **La console porte seule la charge jusqu'au contrat**, sans import. Si le volume dépasse
  les seuils du point b, c'est cet ADR qu'il faut rouvrir, pas un import qu'il faut
  ajouter en silence.

- **Une fiche reçue par le CRM ne s'y supprime pas** : elle se clôt, et son nom se vide. D'où les
  réglages éteints et le comptage à blanc avant tout allumage.
- **Le CRM détient un nom de plus à protéger** : une demande d'effacement se joue des deux côtés.

## Comment revenir sur cette décision

Élargir encore ce qui part (une clé, une étape, une population) exige une décision explicite de
Will (ordre du 2026-09-04), puis de changer les gardes statiques **dans la même PR** que le
code — une garde qu'on contourne sans la changer n'est plus qu'un fichier vert.

Refermer l'envoi : éteindre les réglages. Les noms déjà transmis se retirent d'abord, par le
réglage prévu pour cela : l'éteindre seul ne les vide pas.

**Une fois des fiches parties, on n'éteint plus étapes ni empreintes** (ni prospects, s'ils ont été
allumés). C'est une règle d'exploitation : « éteint = rien ne part » reste vrai, donc un effacement
ou une opposition reçus après l'extinction ne suivraient plus au CRM. Si l'extinction est forcée,
reporter à la main au CRM chaque effacement et chaque opposition tant qu'elle dure.
