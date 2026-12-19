# Plan : les échanges avec une personne, dans la console (2026-12-11)

> **Statut : conception seulement.** Aucun fichier de code, aucun schéma, aucune migration
> n'est modifié par ce document. Chaque lot ci-dessous est une PR à part.
> Les numéros de ligne sont ceux de `main` au commit `bd41aa96a`.

> Par minimisation, la personne de l'exemple est désignée par ses initiales « A. C. R. » dans ce
> fichier versionné ; la session pilote la retrouve dans la console (message du 11/12).

## La demande de Will, en une phrase

Une personne écrit via le site. Will lui répond **depuis la console**, avec un e-mail propre
aux couleurs d'Axion-IA.com. Quand elle répond, sa réponse **revient dans la console**, Will
reçoit un **message Telegram** (sans donnée personnelle), et tout le fil (envoyés et reçus,
dans l'ordre) se lit sur la fiche du message **et** sur la fiche de la personne. Le
composeur doit être simple (boutons, pas de « markdown »). Le bouton « Convertir en client »
disparaît au profit d'un statut **Prospect / Client** calculé.

---

## A. Ce qui existe déjà sur `main`

### A1. Les tables

| Table (modèle Prisma)                                   | Ce qu'elle garde                                                                                                                                                                                                                                 | Preuve                             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `submissions` (`Submission`)                            | Le message reçu par le site. Adresse **chiffrée** (`contactEmail`) et **empreinte** `contactEmailHash` (HMAC, seule clé de recherche). Compteurs `replyCount`, `lastRepliedAt`, `needsAttention`. Lien `ficheClientId`.                          | `prisma/schema.prisma:493-608`     |
| `submission_replies` (`SubmissionReply`)                | **Chaque réponse envoyée depuis la console** : objet, corps HTML **et** texte **complets**, statut d'envoi (`pending → sent → delivered / bounced / failed`), `providerMessageId`.                                                               | `prisma/schema.prisma:618-663`     |
| `submission_inbound_replies` (`SubmissionInboundReply`) | **Les réponses reçues par e-mail**, relevées dans Zoho : date, empreinte de l'expéditeur, objet, **extrait ≤ 300 caractères chiffré**, `zohoMessageId` **unique** (idempotence), `internetMessageId`, `auto`.                                    | `prisma/schema.prisma:716-740`     |
| `emails_zoho_envoyes` (`EmailZohoEnvoye`)               | Les e-mails écrits **à la main dans Zoho** (dossier « Envoyés ») à une personne connue : objet + extrait chiffré.                                                                                                                                | `prisma/schema.prisma:671-698`     |
| `emails_manuels` (`EmailManuel`)                        | Table prévue pour les e-mails écrits depuis une fiche client (lot I4). Elle porte déjà `messageId`, `inReplyTo`, `referencesEntete`. **Aucun composeur ni envoi ne l'utilise encore** (seul `src/server/email-manuel/pieces-jointes.ts` existe). | `prisma/schema.prisma:19416-19472` |

⚠️ Le commentaire de `SubmissionInboundReply` (`schema.prisma:713-715`) dit « purgée 24 mois
après classement par `retention-purge-worker.ts` ». **C'est périmé** : la purge des
`submissions` a été retirée (décision de Will du 03/10, `retention-purge-worker.ts:45-58` et
`:175-185`). La rétention réelle est : **gardé, effacé seulement sur demande** (art. 17,
`eraseReponsesEntrantesForEmail`, `src/lib/rgpd-erase.ts:143-152`). À corriger au lot 2.

### A2. L'envoi d'une réponse

- `replyToSubmissionAction` (`src/features/admin-submissions/reply-actions.ts:65-246`) :
  pré-vol de l'adresse (`:91-93`), rendu du gabarit **dans l'app** (`:96-118`), création de la
  `SubmissionReply` + mise à jour de la fiche en transaction (`:121-151`), mise en file
  (`:159-170`), état `failed` honnête si la file est indisponible (`:180-192`).
- Le gabarit : `src/lib/email/templates/submission-reply.tsx`. Châssis de marque
  `EmailLayout famille="B"`, sur-titre « Un mot de Williams », bouton « Réserver un appel »,
  signature. **Il est déjà propre et à la charte** (§ 13.2) ; il ne manque que les listes et
  la citation du message précédent (le champ `originalSubmissionExcerpt` existe, `:24`,
  mais n'est jamais rempli).
- Le worker envoie le HTML **déjà rendu** (`email-worker.ts:1217-1224`), avec
  `replyTo = ADMIN_REPLY_FROM ?? "contact@axion-ia.com"` (`:1169`). Le « Répondre à » pointe
  donc **vers la boîte Zoho relevée** (`src/lib/email/enveloppe.ts:12-13`, `:49`).
- `sendEmail` (`src/lib/email/client.ts:201-275`) ne sait poser **ni `Message-ID` choisi, ni
  `In-Reply-To`, ni `References`** : nodemailer tire son propre identifiant.

### A3. Les relevés Zoho qui existent (toutes les 15 minutes)

| Relevé                                                                                                                                                              | Qui il reconnaît                                                                                                                                 | Où il écrit                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `src/features/commercial-application/reponses-entrantes-apporteur.ts` (file `apporteur-crons`, `*/15`, `queues.ts:293`, worker `apporteur-crons-worker.ts:414-430`) | Expéditeur = empreinte d'une `Submission` **apporteur** (`estApporteur`), **et** message arrivé **après une invitation** apporteur (`:189-244`). | `submission_inbound_replies`      |
| même passage → `src/features/apporteurs-reseau/messages-recus.ts:43`                                                                                                | Expéditeur = un `ApporteurReseau`                                                                                                                | `apporteur_messages_recus`        |
| `src/features/admin-job-applications/reponses-entrantes-candidature.ts` (interrupteur `CANDIDATS_REPONSES_RECUES_ENABLED`, `:93-95`)                                | Expéditeur = une candidature emploi, après un envoi de notre part (`:198-262`)                                                                   | `job_application_inbound_replies` |
| `src/server/qualiopi/formateurs-independants/reponses-entrantes.ts`                                                                                                 | Formateurs                                                                                                                                       | table des formateurs              |
| `src/features/admin-emails/zoho-envoyes/passage.ts` (interrupteur `ZOHO_ENVOYES_SYNC`)                                                                              | Dossier **Envoyés** seulement                                                                                                                    | `emails_zoho_envoyes`             |

Le client Zoho (`src/server/zoho-mail/client.ts`) ne lit que la **liste** (avec le **résumé**
`summary` calculé par Zoho, quelques phrases) et les **en-têtes** (`:320-323`). Son en-tête le
dit : « Jamais le corps complet » (`:12-13`). Les règles pures (réponse automatique, extrait,
adresse) sont dans `src/lib/commercial-application/reponse-entrante.ts`.

### A4. L'affichage

- Fiche d'un message : `src/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/SubmissionDetailContent.tsx`.
  - Réponses **envoyées** : `ReplyHistory` (`:443`, `:449`), corps complet visible
    (`src/components/admin/contacts/ReplyHistory.tsx:41-58`, `:125-142`).
  - Réponses **reçues** : `ReponsesRecuesApporteur` (`:283`) — **seulement pour un apporteur**,
    extrait seul, lien « Ouvrir dans Zoho » (`ReponsesRecuesApporteur.tsx:29-63`).
  - Envoyés et reçus sont dans **deux blocs séparés**, jamais dans un fil.
- Fiche personne : `src/app/[locale]/(admin)/[adminPrefix]/contacts/personne/[empreinte]/page.tsx`,
  chargée par `lireFichePersonne` (`src/features/personne/fiche-personne.ts:127-277`).
  Elle montre une liste de **traces** (`page.tsx:105-149`, un lien par trace, sans contenu) et
  un tableau **« E-mails envoyés »** (`page.tsx:156-165`, journal + Zoho envoyés). Elle ne lit
  **ni** `SubmissionReply`, **ni** `SubmissionInboundReply`.
- Il existe un fil pour la **fiche client** (pas la personne) :
  `src/features/dossier-client/fil-des-echanges.ts` (+ `demandes-de-la-fiche.ts:343`, `:362`),
  « objet seulement : jamais le corps » (`:18`).

### A5. Ce qui manque pour un message de contact ordinaire

1. **Aucun relevé ne regarde un contact ordinaire.** Les trois relevés exigent un apporteur
   invité, un candidat emploi ou un formateur.
2. **Le corps complet** d'une réponse reçue n'est jamais lu (seul le résumé Zoho, coupé à 300
   caractères).
3. **Aucun fil** qui mélange envoyés et reçus dans l'ordre.
4. **Aucune alerte Telegram** pour un contact ordinaire.
5. Aucun **identifiant de fil** dans nos e-mails (`Message-ID` maîtrisé, `In-Reply-To`).

---

## B. Pourquoi la réponse d'une personne (exemple : la personne « A. C. R. », message reçu le 11/12) n'apparaît pas

La chaîne, maillon par maillon :

1. Will répond depuis la console → `SubmissionReply` créée, e-mail parti par le relais
   (`email-worker.ts:1217`). **« Répondre à » = `contact@axion-ia.com`** (`:1169`). ✅
2. La personne clique « Répondre » dans sa messagerie → sa réponse arrive dans la **boîte de
   réception Zoho** de `contact@axion-ia.com`. ✅ (C'est la boîte que les relevés lisent.)
3. Le relevé apporteur lit la boîte (`reponses-entrantes-apporteur.ts:325`), calcule
   l'**empreinte de l'expéditeur** (`:182-183`) et cherche une `Submission` de même
   `contactEmailHash` (`:189-198`). Il la trouve.
4. **Rupture ici.** Il ne garde que les fiches **apporteur** (`estApporteur(f.details)`,
   `:218`, `:225`) et seulement un message arrivé **après une invitation apporteur**
   (`GABARIT_INVITATION`, `:202-210`, `:232`). Un message de contact ordinaire n'est ni
   l'un ni l'autre : **le message est ignoré, rien n'est écrit**, le curseur avance et il ne
   sera **jamais relu**.
5. Les autres relevés ne la reconnaissent pas non plus (ce n'est ni une candidature emploi, ni
   un formateur, ni un `ApporteurReseau`).
6. Même si la ligne existait, la fiche ne l'afficherait pas : `ReponsesRecuesApporteur` n'est
   monté que pour un apporteur (`SubmissionDetailContent.tsx:272-283`).

**« Apparaît mal » :** les seuls cas où quelque chose se voit sont trompeurs :

- si Will a répondu **depuis Zoho** et non depuis la console, sa réponse apparaît dans
  « E-mails envoyés » comme ligne « zoho-manuel », avec un extrait seulement (si
  `ZOHO_ENVOYES_SYNC=true`), mais **la réponse de la personne, elle, n'apparaît nulle part** ;
- si la personne est aussi apporteur, sa réponse apparaît **coupée à 300 caractères**, sans la
  citation, dans un bloc à part de l'historique des envois.

**Fil par en-têtes :** aujourd'hui le rattachement se fait **uniquement par l'empreinte de
l'expéditeur et la date**. Les en-têtes `In-Reply-To` / `References` ne sont pas lus pour
rattacher (seul `Message-ID` est gardé, `:372`), et nos e-mails ne portent pas de `Message-ID`
que nous maîtrisons (A2). Conséquence : une personne qui répond **depuis une autre adresse**
(adresse perso au lieu de l'adresse pro) n'est jamais reconnue.

**Vérification à faire par la session pilote (lecture seule, sans rien écrire) :** sur la
base de production, pour la fiche de « A. C. R. » (recherche par son empreinte dans la
console, fiche personne) : nombre de `submission_replies` et leur `delivery_status`, nombre de
`submission_inbound_replies` (attendu : 0) ; dans Zoho, présence de sa réponse dans la boîte
de réception (et pas dans un autre dossier : le relevé ne lit que la boîte de réception).

---

## C. Le fil de conversation unifié

### C1. Ce que Will verra

Sur la fiche du message, un bloc **« Échanges avec la personne »** remplace les blocs séparés
« Historique des réponses envoyées » et « Réponses reçues » :

```
┌─ Échanges avec la personne ─────────────────────────────── 4 messages ─┐
│ ◀ Reçu   · 9 déc. 14:02  Message envoyé par le site (« Audit IA »)      │
│ ▶ Envoyé · 10 déc. 09:15 Williams · « Re: votre demande Audit »  Parti  │
│ ◀ Reçu   · 11 déc. 08:47 « RE: Re: votre demande Audit »                │
│           Bonjour, merci pour votre retour. Nous sommes 12 salariés…    │
│           [Voir le message cité ▾]  [Ouvrir dans Zoho ↗]                │
│ ▶ Envoyé · 11 déc. 10:30 Williams · « Re: votre demande Audit » En file │
│                                                        [Répondre]       │
└──────────────────────────────────────────────────────────────────────────┘
```

- Ordre **chronologique** (le plus ancien en haut, comme une conversation), le dernier message
  visible sans défiler (ancre sur le bas).
- **Reçu** : fond blanc, filet gauche sable. **Envoyé** : fond ivoire, filet gauche orange
  brique (seule couleur d'action, charte § 13.8). États écrits en toutes lettres : « En file »,
  « Parti », « Remis », « Refusé par la messagerie », « Échec ».
- Corps **complet** des deux côtés. La partie citée (« Le 10 déc. à 09:15, Axion-IA.com a
  écrit : … ») est repliée.
- Une réponse automatique (« je suis absent ») est montrée en petit, grisée, marquée
  « Réponse automatique ».

### C2. D'où vient chaque ligne (une seule fonction de lecture)

Nouveau module `src/features/echanges/fil-conversation.ts` :

- `lireFilConversation({ submissionIds, empreinte })` lit, pour une personne :
  - le message d'origine de chaque `Submission` (`details.message`) → « Reçu (site) » ;
  - les `SubmissionReply` → « Envoyé (console) », corps texte complet ;
  - les `SubmissionInboundReply` par `submissionId` **ou** `fromEmailHash` → « Reçu (e-mail) »,
    corps déchiffré (repli : l'extrait pour les lignes anciennes) ;
  - les `EmailZohoEnvoye` par `destinataireHash` → « Envoyé (depuis Zoho) », extrait.
- `fusionnerFil(...)` : fonction **pure** qui trie et dédoublonne (testée seule).
- Une source en panne rend sa part vide et le bloc le dit (« une partie du fil n'a pas pu être
  lue »), comme `fil-des-echanges.ts:160-166`.
- La même fonction sert à la fiche du message (lot 2) et à la fiche personne (lot 4). Plus tard,
  `demandes-de-la-fiche.ts` pourra ajouter le genre « réponse reçue » au fil de la fiche client.

### C3. Relever les réponses des contacts ordinaires (étendre, pas réinventer)

Nouveau module **à côté** du relevé apporteur, sur le même modèle :
`src/features/admin-submissions/reponses-entrantes-contact.ts`.

Pourquoi un module à part plutôt qu'une branche de plus dans le relevé apporteur :

- il faut son **propre curseur** (`contacts.reponses-entrantes.curseur`) avec un **rattrapage
  initial de 30 jours** : sinon, à l'allumage, la réponse de « A. C. R. » du 11/12
  serait déjà derrière le curseur apporteur (recouvrement de 2 h seulement, `:81`) et ne
  serait jamais relue ;
- il faut son **interrupteur** (`CONTACTS_REPONSES_RECUES_ENABLED`, éteint par défaut, même
  convention que `reponses-entrantes-candidature.ts:92-95`) ;
- le relevé apporteur garde son comportement exact (rappels, invitation), qui est verrouillé
  par ses tests.

Il **réutilise** : `creerClientZohoMail`, `adresseExpediteur`, `estReponseAutomatique`,
`objetEnregistre`, `estTableAbsente`, la table `submission_inbound_replies` et son
`zohoMessageId` unique. Il tourne dans le worker existant, file `apporteur-crons`, à des
minutes décalées (`11,26,41,56 * * * *`) pour ne pas lire Zoho en même temps que l'autre.

**Règle de rattachement**, dans cet ordre (fonction pure `rattacherReponseContact`, testée) :

1. **Par en-tête (certain)** : si `In-Reply-To` ou `References` contient un identifiant de
   la forme `<reponse-<replyId>@axion-ia.com>` (posé par nous, voir C5), la réponse va à la
   `Submission` de cette `SubmissionReply`, **même si la personne écrit depuis une autre
   adresse**.
2. **Par empreinte (comme aujourd'hui)** : expéditeur = `contactEmailHash` d'une `Submission`
   non supprimée, **non apporteur** (les apporteurs restent au relevé apporteur), avec au moins
   une `SubmissionReply` `sent`/`delivered` **partie avant** le message. Rattachée à la fiche de
   la **dernière** réponse partie avant lui.
3. Sinon : **rien n'est écrit** (le message reste dans Zoho). Le compte rendu du passage dit
   combien de messages de personnes connues ont été laissés de côté.

Ce que fait une réponse humaine reconnue : ligne écrite (une seule par message Zoho, grâce à
l'unicité), fiche remise « à traiter » (`needsAttention = true`, `processed → in_progress`,
comme `reponses-entrantes-apporteur.ts:407-411`), alerte Telegram (D). Une réponse
automatique : ligne écrite, marquée `auto`, **sans** effet ni alerte.

Garde-fous repris tels quels de l'existant : rien au build (`stub.invalid`), rien sans
variables Zoho, rien si la table ou une **colonne** manque (`P2021` **et** `P2022`, fenêtre
app/worker), curseur qui n'avance que sur un passage sans erreur.

### C4. Le corps complet, et le RGPD

**Lecture.** L'API Zoho Mail donne le contenu d'un message par
`GET /api/accounts/{compte}/folders/{dossier}/messages/{id}/content`, avec la portée déjà
accordée `ZohoMail.messages.READ` (en-tête du client, `client.ts:16-18`). Nouvelle méthode
`lireContenu(folderId, messageId)` dans le client, appelée **seulement** pour un message déjà
rattaché à une fiche. Le HTML reçu est converti en **texte** (jamais de HTML étranger affiché
dans la console). **Les pièces jointes ne sont pas téléchargées** : le fil affiche
« Pièce jointe : à ouvrir dans Zoho » avec le lien existant (`lienZoho`, `reponse-entrante.ts`).

**Rétention la plus simple et conforme :**

- le corps est gardé **chiffré** par `encryptPii` (comme l'extrait aujourd'hui), coupé à
  **20 000 caractères** (un e-mail normal en fait 2 000) ;
- il vit **dans la même ligne** que l'extrait : il suit donc **exactement** la règle déjà en
  place — gardé tant que la fiche existe, supprimé avec elle (cascade), **effacé par l'art. 17**
  (`eraseReponsesEntrantesForEmail`, qui supprime la ligne entière) ;
- l'export art. 15 (`src/app/api/gdpr-export/route.ts:629-641`) ajoute le corps déchiffré ;
- la règle « jamais le corps complet » écrite le 27/09 (`schema.prisma:711-712`,
  `client.ts:12-13`) **change** : c'est la demande de Will du 11/12. Le changement est écrit
  dans le commentaire du modèle, dans l'en-tête du client Zoho et dans le registre des
  traitements (finalité : suivi de la relation avec la personne qui nous a écrit ; base :
  mesures précontractuelles / intérêt légitime ; durée : celle de la fiche).

**Migration nécessaire (à faire relire par Opus + l'auditeur, NE PAS la créer ici).**
Additive, rétrocompatible, **aucun DROP**, aucune valeur par défaut imposée :

```sql
-- prisma/migrations/2026121X_reponses_entrantes_contact/migration.sql (À CRÉER AU LOT 2a)
ALTER TABLE "submission_inbound_replies"
  ADD COLUMN IF NOT EXISTS "corps_chiffre" TEXT,          -- encryptPii(texte), ≤ 20 000 car. avant chiffrement
  ADD COLUMN IF NOT EXISTS "origine"       VARCHAR(12),   -- 'apporteur' | 'contact' ; NULL = ligne ancienne (apporteur)
  ADD COLUMN IF NOT EXISTS "reponse_a_id"  TEXT,          -- SubmissionReply.id reconnue par In-Reply-To ; sans clé étrangère
  ADD COLUMN IF NOT EXISTS "in_reply_to"   VARCHAR(500),  -- en-tête brut, pour la preuve du rattachement
  ADD COLUMN IF NOT EXISTS "notifie_le"    TIMESTAMPTZ(3);-- alerte Telegram partie (idempotence, D)
```

Pourquoi ces choix : toutes les colonnes sont **nullables** (un ancien worker n'écrit rien et
ne casse rien) ; `reponse_a_id` **sans clé étrangère** (une réponse supprimée ne doit pas
bloquer la ligne reçue) ; aucune énumération Postgres (texte), donc aucune valeur à retirer un
jour. Le modèle Prisma reçoit les cinq champs optionnels.

### C5. Un vrai fil dans la boîte de la personne (en-têtes)

Petit changement **du worker seul**, sans migration :

- `sendEmail` accepte trois options facultatives `messageId`, `inReplyTo`, `references`
  (nodemailer les connaît) ;
- pour le gabarit `submission-reply`, le worker pose `Message-ID: <reponse-<replyId>@axion-ia.com>`
  (calculé à partir de l'identifiant, donc rien à stocker) ;
- si la fiche a une réponse reçue **avant** cette réponse, il pose `In-Reply-To` = son
  `internetMessageId` (déjà gardé) et `References` = la chaîne.

Effet : chez la personne, la conversation se range en un seul fil ; chez nous, le
rattachement 1 (C3) devient certain. ⚠️ **À vérifier par un envoi d'essai** : le relais
(ZeptoMail) garde-t-il notre `Message-ID` ? Si non, le rattachement par empreinte (règle 2)
continue de marcher ; seul le cas « autre adresse » reste non reconnu.

---

## D. Telegram à chaque réponse reçue

- **Nouvelle catégorie** `CONTACT_REPLIED` dans le hub (`src/server/notifications/types.ts`,
  `format.ts`, `routing.ts`). Canal : Telegram, sévérité `warn`, **salon « Clients »** (celui du
  formulaire de contact depuis le 15/10, `routing.ts:251`, `:314`). La catégorie s'ajoute aussi à `CategorieClient` et à sa route de repli `REPLI_CLIENTS` (`routing.ts:369-392`, `Record` exhaustif : sans elle, le code ne compile pas). L'alerte apporteur
  (`APPORTEUR_REPLIED`, salon « 💬 Message apporteur ») ne change pas.
- **Charge sans donnée personnelle** : `{ submissionId, typeDemande, demandeLe, receivedAt }`.
  Ni nom, ni adresse, ni objet, ni texte. Message :

  ```
  💬 Nouvelle réponse d'une personne
  Demande : Audit IA, reçue le 09/12
  Réponse reçue le 11/12 à 08:47
  Ouvrir la fiche : https://axion-ia.com/fr/<console>/contacts/messages/<id>#echanges
  ```

  (le lien se construit par `lienConsole`, `src/server/notifications/personne.ts:127-129`).
  Note : l'alerte apporteur actuelle affiche prénom + initiale (`format.ts:748`,
  règle du 11/10/2026). Pour les contacts on fait **plus strict**, comme le demande la consigne.

- **Idempotence, trois verrous :**
  1. l'alerte ne part **qu'après** l'écriture réussie de la ligne (unicité `zohoMessageId`) :
     un second passage qui relit le même message tombe sur « déjà connu » et se tait ;
  2. `dedupKey: "contact-replied:<zohoMessageId>"` dans `notify` (verrou Redis du hub,
     `src/server/notifications/dedup.ts:15-30`) ;
  3. colonne `notifie_le` : posée après un envoi réussi. Au passage suivant, une ligne humaine
     de moins de 24 h **sans** `notifie_le` est ré-alertée (aujourd'hui, une alerte ratée est
     perdue pour de bon : `reponses-entrantes-apporteur.ts:287-292`).
- Pas d'alerte pour une réponse automatique, ni pour un message de plus de 24 h (rattrapage à
  l'allumage), comme `reponses-entrantes-candidature.ts:36-41`.

---

## E. Le nouveau composeur

Maquette statique : [`docs/plans/maquettes/composeur-reponse.html`](maquettes/composeur-reponse.html).

### E1. Ce qui ne va pas aujourd'hui

- L'étiquette dit « markdown léger : \*\*gras\*\*, \*italique\*, [lien](url) »
  (`ReplyComposer.tsx:316-317`) ; le champ est en police à chasse fixe (`:327`).
- L'aperçu n'est **pas** l'e-mail : c'est un rendu maison (`:43-102`), **une seconde copie** de
  la grammaire alors que `src/lib/email/markdown-leger.ts` existe pour ça (son en-tête le dit,
  `:6-10`) — et sans le contrôle des liens `hrefEstSur`.
- Deux modèles vides (« Réponse par défaut », « Personnalisée ») ; choisir un modèle **écrase**
  le texte tapé sans demander (`:180-184`).
- Fermer **efface** le brouillon (`:236-247`) ; un rechargement de page le perd.

### E2. La solution choisie : l'éditeur déjà présent (Tiptap), réduit à quatre boutons

- **Aucune dépendance nouvelle** : `@tiptap/react` et `@tiptap/starter-kit` 3.30.2 sont déjà
  dans `package.json:166-168` et servent six formulaires de la console
  (`src/components/admin/TiptapEditor.tsx`). Les extensions gras, italique, lien et liste sont
  installées.
- Chargé **à l'ouverture** du composeur (`next/dynamic`) : la page de la fiche ne s'alourdit pas.
  À mesurer au lot 1 par `pnpm bundle:check` (cliquet console admin 470 KB).
- Barre d'outils : **Gras · Italique · Lien · Liste à puces · Annuler**. Le lien s'ajoute par une
  petite case « Adresse du lien » sous la barre (pas de fenêtre du navigateur). Raccourcis
  clavier habituels (Ctrl+B, Ctrl+I). Aucune syntaxe visible, le mot « markdown » disparaît.

**Ce qui part au serveur : un document structuré, pas du HTML et pas de markdown.** Le
composeur envoie le document de l'éditeur (JSON). Le serveur le **valide** par un schéma Zod
strict (paragraphes, listes à puces, texte avec gras/italique/lien ; lien accepté seulement
s'il passe `hrefEstSur` ; taille bornée) puis le rend lui-même dans le gabarit. Avantages :

- aucun HTML venu du navigateur n'est jamais fait confiance ;
- un « \*\* » tapé par Will reste deux astérisques (avec un format markdown il faudrait un
  échappement que la grammaire n'a pas) ;
- **le worker ne change pas** : il envoie toujours le `bodyHtml` / `bodyText` rendu par l'app
  et stocké dans `SubmissionReply`. Aucun contrat app ↔ worker ne bouge.

Le gabarit `submission-reply.tsx` accepte, **en plus** de `bodyMarkdown` (gardé pour
l'existant), un champ `corps` (le document validé). Les listes deviennent de vraies listes
dans l'e-mail.

### E3. Aperçu fidèle

Deux onglets : **« Écrire »** et **« Voir l'e-mail tel qu'il partira »**. Le second appelle une
action serveur `apercuReponseAction` qui passe par **la même fonction de rendu** que l'envoi
(`rendreReponse(submission, objet, corps)`, extraite de `reply-actions.ts:96-118`), et affiche
le HTML dans le lecteur sûr déjà existant `src/components/admin/ui/LecteurEmail.tsx` (cadre
isolé, politique de sécurité de lecture des e-mails). Ce qu'on voit est donc l'e-mail réel :
logo, couleurs, bouton, signature.

### E4. Brouillon conservé

- Enregistré dans le navigateur (`localStorage`, clé `axion:brouillon-reponse:<submissionId>`)
  à chaque frappe (au plus une fois par seconde) : objet, document, note interne, heure.
- À la réouverture : bandeau « Brouillon du 11/12 à 14 h 05 repris » + bouton « Effacer le
  brouillon ».
- « Fermer » **garde** le brouillon (plus de confirmation « sera perdu »). Le brouillon est
  supprimé **seulement** quand le serveur a accepté la réponse (`ok: true`).
- Expire après 30 jours. Rien n'est envoyé au serveur avant « Envoyer ».

### E5. États d'envoi honnêtes (la machine existante est bonne, seuls les mots changent)

| État          | Texte affiché                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------- |
| `sending`     | « Enregistrement de la réponse… » (bouton désactivé)                                           |
| `queued`      | « Réponse enregistrée. Envoi en cours… »                                                       |
| `queued` long | « Réponse enregistrée. L'envoi continue tout seul : son état s'affichera dans les échanges. »  |
| `sent`        | « Partie : la messagerie d'envoi l'a acceptée. » (et non « reçue » : on ne le sait pas encore) |
| `failed`      | La raison en clair + « Réessayer » (rejoue la même réponse, jamais un doublon)                 |

Les modèles deviennent : « Message vide », « Suivi audit », « Suivi intervention ». Choisir un
modèle alors que du texte est déjà tapé demande « Remplacer votre texte par ce modèle ? ».

---

## F. Prospect ou client : ce qui est automatique, ce qui ne l'est pas

### F1. Ce que fait le code aujourd'hui

**Message → fiche prospect (automatique, sous conditions).**
`src/features/dossier-client/fiche-demande.ts` crée une fiche `Client` en
`statut = "prospect"` (porte unique `creerOuRetrouverClient`,
`src/server/qualiopi/crm/porte-client.ts:470`, `:540`) et la relie par `Submission.ficheClientId`
(`fiche-demande.ts:447`). Elle tourne toutes les 5 minutes dans le balayage
(`src/server/visio/balayage.ts:426-432`). Conditions :

- **trois** interrupteurs allumés : `DOSSIER_FICHE_DEMANDE=true` (`:97-102`), date
  `DOSSIER_FICHE_DEMANDE_DEPUIS` valide (`:113-120`), et `DOSSIER_BALAYAGE_ENABLED=true`
  (`visio-balayage-worker.ts:36`) ;
- type de demande commercial (`journee_ia`, `audit`, `implementation`, `formation`, `un_a_un`,
  `devis`, `simulateur_roi`, `:134-142`). **Pas** pour « autre » ni le chatbot (`:145`, `:176-181`) ;
- ni apporteur, ni corbeille, ni archivée, ni effacée, ni opposée, ni adresse illisible
  (`:162-164`, `:326-350`) ; un nom exploitable (`:391-397`) ;
- si **une** fiche a déjà la même adresse, elle est seulement reliée (`:365-387`) ; si
  **plusieurs**, rien (`:367`).

**Prospect → client : automatique seulement quand un devis est ACCEPTÉ.**
`faireMonterLesFichesDesDevisSignes` (`src/features/dossier-client/devis-signe-fait-client.ts:66`)
passe `prospect` / `devis_envoye` à `client_actif` (`facture-hors-console.ts:17-19`) quand le
devis est au statut `accepte`. C'est le cas :

| Déclencheur                                                                               | Où                                                                       | Automatique ?                     |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| Will clique « Accepter » sur le devis dans la console                                     | `src/server/actions/qualiopi/devis.ts:1013`, `:1061-1068`                | ✅ oui                            |
| Devis signé **par les deux parties** (signature en ligne, scan papier, lettre de mission) | `src/server/qualiopi/documents/signature/apres-signature.ts:439`, `:452` | ✅ oui                            |
| Devis à plusieurs formules, signé, formule choisie                                        | `apres-signature.ts:188-210`, `acceptation-formules.ts:93`               | ✅ oui                            |
| Devis envoyé / remis en main propre                                                       | `marquer-devis-envoye.ts:73-76`, `devis-remis-main-propre.ts:232-235`    | → `devis_envoye` (reste prospect) |
| Signature DocuSeal seule (webhook)                                                        | `src/app/api/docuseal/webhook/route.ts:176-211`                          | ❌ alerte Telegram seulement      |
| Signature du client sans contre-signature                                                 | refus de `acceptDevisAction`                                             | ❌ non                            |
| Facture créée ou payée dans la console                                                    | aucun chemin                                                             | ❌ non                            |
| Case « facture établie hors console »                                                     | `actions-facture-hors-console.ts:37-96`                                  | ✋ manuel                         |
| Formulaire « Éditer » de la fiche client                                                  | `src/server/actions/qualiopi/clients.ts:340`, `:787`                     | ✋ manuel                         |

(Le nom « devis-accepte-fait-client » n'existe que comme test :
`src/server/actions/qualiopi/devis-accepte-fait-client.spec.ts`.)

### F2. Pourquoi « Convertir en client » trompe

- Le bouton (`SubmissionDetailContent.tsx:252-258`) ne s'affiche que si
  `findClientByEmail` ne trouve rien (`:111-114`). La page ne lit **jamais** `ficheClientId` :
  si la fiche prospect existe mais que son adresse a changé, le bouton propose de « convertir »
  une seconde fois.
- Il **ne convertit rien** : il pré-remplit un formulaire
  (`qualiopi/clients/new/page.tsx:40-60`, `submission-to-client.ts:13-16` : « Le lead ne devient
  PAS automatiquement un client ») qui crée… un **prospect** (`clients.ts:383`).
- La fiche créée ainsi n'est **pas reliée** au message (`ficheClientId` jamais écrit par
  `createClientAction`).

### F3. Le correctif proposé (lot 1)

1. **Supprimer** le bouton « Convertir en client ».
2. Afficher à sa place une **pastille de statut** calculée par une fonction pure partagée
   `statutCommercial(statut)` (nouveau `src/features/dossier-client/statut-commercial.ts`, qui
   reprend les regroupements de `filtre-statut-liste.ts:11-26`) :
   - **Prospect** (`prospect`), **Prospect · devis envoyé** (`devis_envoye`),
     **Client** (`client_actif`, `client_inactif`), **Perdu** (`perdu`) ;
   - la fiche est trouvée d'abord par `ficheClientId` (en suivant une fusion `ClientFusion`),
     puis par l'adresse (`findClientByEmail`) ;
   - à côté : « Ouvrir la fiche » et « Créer le devis » (le geste qui mène à « Client »).
3. Une ligne d'explication sous la pastille : « Devient client automatiquement quand un devis
   est accepté (signé par les deux parties, ou accepté dans la console). »
4. Si **aucune** fiche n'existe (demande « autre », chatbot, interrupteur éteint, homonymes) :
   « Pas encore de fiche » + bouton honnête **« Créer la fiche prospect »**, qui passe par la
   porte unique et **écrit `ficheClientId`** (corrige F2, dernier point).
5. Hors de ce plan (signalé, non traité) : la signature DocuSeal seule et la facture payée ne
   font pas passer client (voir H).

---

## G. Découpage en lots

Chaque lot est une PR **en brouillon**, passée « prête » une seule fois (règle `AGENTS.md`).
`pnpm pre-pr` avant `gh pr ready`.

### Lot 1 — Composeur sans markdown + statut Prospect / Client (app seule, sans migration)

**Fichiers**

- `src/components/admin/contacts/ReplyComposer.tsx` (réécrit : barre d'outils, onglets, brouillon)
- `src/components/admin/contacts/EditeurReponse.tsx` (nouveau, Tiptap réduit, chargé à l'ouverture)
- `src/lib/email/corps-reponse.ts` (nouveau, pur : schéma Zod du document + rendu texte)
- `src/lib/email/templates/submission-reply.tsx` (+ champ `corps`, listes)
- `src/features/admin-submissions/reply-actions.ts` (+ `rendreReponse` partagé, + `apercuReponseAction`, accepte `corps` en plus de `bodyMarkdown`)
- `src/features/dossier-client/statut-commercial.ts` (nouveau, pur)
- `src/components/admin/contacts/StatutCommercialDemande.tsx` (nouveau)
- `src/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/SubmissionDetailContent.tsx` (bouton → pastille)
- action « Créer la fiche prospect » (dans `reply-actions.ts` ou `src/features/dossier-client/`), qui écrit `ficheClientId`

**Tests à écrire**

- `corps-reponse.spec.ts` : refuse un nœud inconnu, un lien `javascript:`, un document trop
  gros ; rend gras, italique, lien, liste ; « \*\* » tapé reste littéral.
- `apercu-egale-envoi.spec.ts` : l'aperçu et l'envoi produisent **le même HTML** pour la même
  saisie (une seule fonction de rendu).
- `ReplyComposer.*.spec.tsx` mis à jour : aucun texte « markdown » dans le DOM ; boutons
  nommés (Gras, Italique, Lien, Liste) ; brouillon repris après fermeture et remontage ;
  brouillon effacé seulement après `ok: true` ; modèle qui demande avant d'écraser.
- `statut-commercial.spec.ts` : cinq statuts → quatre libellés ; fusion suivie.
- `le-bouton-convertir-en-client-a-disparu.spec.tsx` sur `SubmissionDetailContent`.

**Risques** : poids de Tiptap dans le cliquet admin (mesurer, charger à l'ouverture) ; tests
existants qui citent le markdown ; le composeur des **candidatures** (`candidature-reponse`)
garde l'ancien format pour l'instant (hors lot). **Interrupteur** : aucun (console seule,
réversible par retour arrière).

### Lot 2 — Relevé des réponses des contacts + fil sur la fiche du message

Découpé en trois PR, **dans cet ordre**, à cause des deux conteneurs (section « DEUX
conteneurs » et D8b d'`AGENTS.md`) :

- **2a — Migration seule** (relue par Opus + l'auditeur) : la migration de C4, les cinq champs
  optionnels dans `schema.prisma`, le commentaire de rétention corrigé. Rien ne lit ni n'écrit
  les colonnes. Elle doit être **en ligne avant 2b**.
- **2b — Relevé + fil** :
  - `src/server/zoho-mail/client.ts` (+ `lireContenu`, + en-tête mis à jour) ;
  - `src/lib/commercial-application/reponse-entrante.ts` (+ `texteDepuisHtml`, + `separerCitation`, + `idReponseDepuisEntetes`) ;
  - `src/features/admin-submissions/reponses-entrantes-contact.ts` (nouveau) ;
  - `src/server/queue/queues.ts` + `apporteur-crons-worker.ts` (nouveau job) ;
  - `src/features/echanges/fil-conversation.ts` (nouveau) + `src/components/admin/contacts/FilConversation.tsx` (nouveau) ;
  - `SubmissionDetailContent.tsx` (le fil remplace les deux blocs pour un contact ordinaire ; les
    fiches apporteur gardent leurs blocs) ;
  - `src/app/api/gdpr-export/route.ts` (corps déchiffré).
- **2c — En-têtes de fil** (worker seul) : `src/lib/email/client.ts` (+ `messageId`,
  `inReplyTo`, `references`), `email-worker.ts` (gabarit `submission-reply`). Rétrocompatible
  dans les deux sens.

**Tests à écrire**

- `rattacher-reponse-contact.spec.ts` (pur) : par en-tête d'abord ; par empreinte ensuite ;
  message **avant** toute réponse partie ignoré ; fiche apporteur laissée au relevé apporteur ;
  fiche supprimée ignorée.
- `reponses-entrantes-contact.spec.ts` : interrupteur éteint = aucun appel ; table **ou colonne**
  absente = curseur intact ; doublon `P2002` = silence ; corps chiffré, ≤ 20 000 caractères ;
  réponse automatique sans effet ; curseur avancé seulement sans erreur ; rattrapage 30 jours.
- `le-releve-apporteur-ne-change-pas.spec.ts` : les tests existants du relevé apporteur passent
  sans modification.
- `fil-conversation.spec.ts` (pur) : ordre chronologique, dédoublonnage, source en panne.
- `effacement-emporte-le-corps.spec.ts` : art. 17 supprime la ligne et son corps ; art. 15 le rend.
- `message-id-reponse.spec.ts` (2c) : `Message-ID` posé, `In-Reply-To` = dernière réponse reçue.

**Risques** : quota d'appels Zoho (une lecture de contenu par réponse reconnue seulement) ;
fenêtre app/worker (couverte par 2a avant 2b, et par la tolérance `P2022`) ; personne présente
dans deux mondes (l'unicité `zohoMessageId` garantit une seule ligne ; le premier relevé qui
la voit l'écrit). **Interrupteur** : `CONTACTS_REPONSES_RECUES_ENABLED` (worker), éteint par
défaut.

### Lot 3 — Telegram sur chaque réponse reçue

**Fichiers** : `src/server/notifications/types.ts`, `format.ts`, `routing.ts` (catégorie
`CONTACT_REPLIED`, salon « Clients », `CategorieClient` + `REPLI_CLIENTS` vers « messages ») ; `reponses-entrantes-contact.ts` (appel après écriture,
`dedupKey`, `notifie_le`, rattrapage des alertes manquées < 24 h).

**Tests** : `contact-replied-sans-donnee-personnelle.spec.ts` (le texte ne contient ni nom, ni
adresse, ni objet ; il contient le lien de la fiche) ; une seule alerte pour deux passages ;
alerte manquée reprise au passage suivant ; aucune alerte pour une réponse automatique ou de
plus de 24 h. Le test qui vérifie que **toute** catégorie a un salon (`Record<…>`) passe.

**Risques** : bruit (une réponse = une alerte, c'est voulu). **Interrupteur** : le même que le
lot 2 (sans relevé, pas d'alerte) ; la catégorie peut aussi être coupée par
`CATEGORIES_SANS_ALERTE` (`routing.ts:166-181`).

### Lot 4 — Les échanges sur la fiche personne

**Fichiers** : `src/app/[locale]/(admin)/[adminPrefix]/contacts/personne/[empreinte]/page.tsx`
(nouveau bloc « Échanges », au-dessus des traces) ; réutilise `lireFilConversation` avec les
`submissionIds` déjà lus par `lireFichePersonne` (`fiche-personne.ts:139`) et l'empreinte ;
bouton « Répondre » qui ouvre la fiche du **dernier** message reçu, ancre `#echanges`.

**Tests** : la fiche personne montre envoyés et reçus de **toutes** ses demandes, dans l'ordre ;
le corps n'est montré qu'aux rôles qui voient déjà les e-mails (`peutVoirEmailsDesFiches`,
`page.tsx:75`) ; une personne sans échange n'affiche pas un bloc vide trompeur.

**Risques** : faibles (lecture seule). **Interrupteur** : aucun.

Ordre conseillé : **1** (tout de suite, indépendant) → **2a** → **2b** → **3** → **4** ;
**2c** quand on veut, après 2b.

---

## H. Ce qu'on attend de Will (le moins possible)

1. **Garder le texte entier des réponses reçues ?** La règle du 27/09 disait « jamais le corps
   complet ». Ta demande du 11/12 dit l'inverse. Proposition : **oui**, chiffré, gardé tant que
   la fiche existe, effacé si la personne le demande. Réponds « oui » ou « non ».
2. **Le nom dans Telegram ?** Proposition : **aucun nom** (« Nouvelle réponse d'une personne,
   demande Audit du 09/12 », avec le lien). Si tu préfères « Marie D. » comme pour les
   apporteurs, dis-le.
3. **Allumer le relevé** quand les lots 2 et 3 sont en ligne : `CONTACTS_REPONSES_RECUES_ENABLED=true`
   sur le worker (la session pilote peut le faire avec ton accord).
4. **(Facultatif) Une facture payée fait-elle passer « Client » ?** Aujourd'hui, seul un
   **devis accepté** le fait. Si tu veux que la facture payée compte aussi, dis-le : ce sera un
   petit lot à part.

Rien d'autre : pas de nouvelle autorisation Zoho (la portée de lecture existe déjà), pas de
nouveau salon Telegram (salon « Clients »), pas de nouvelle dépendance.

## À vérifier par la session pilote (sans Will)

- Les interrupteurs de la fiche prospect automatique sont-ils allumés en production
  (`DOSSIER_FICHE_DEMANDE`, `DOSSIER_FICHE_DEMANDE_DEPUIS`, `DOSSIER_BALAYAGE_ENABLED`) ? Sinon
  aucune fiche prospect n'est créée seule, et la pastille dira « Pas encore de fiche ».
- Le cas « A. C. R. » (fin de la partie B), en lecture seule.
- Au lot 2c : un envoi d'essai pour voir si le relais garde notre `Message-ID`.
