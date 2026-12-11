# Plan final : les échanges avec une personne, dans la console (2026-12-11)

> **CE FICHIER FAIT FOI.** Il remplace le plan global
> `docs/plans/ECHANGES-CONSOLE-2026-12-11.md` (branche `plan/echanges-console-2026-12-11`) et
> arbitre les cinq notes d'expert (branches `notes/*-2026-12-11`, dossier
> `docs/plans/notes-echanges/`). Le plan global et les notes restent des **pièces d'enquête** :
> en cas d'écart, c'est ce fichier qui dit ce qu'on fait. Les deux maquettes
> (`docs/plans/maquettes/composeur-reponse.html`, `docs/plans/maquettes/echanges-composeur-fil-telegram.html`)
> restent des références visuelles.
>
> **Statut : conception seulement.** Aucun code, aucun schéma, aucune migration ne change ici.
> Numéros de ligne : `main` au commit `bd41aa96a`. Ce qui n'a pas pu être vu depuis le dépôt
> (production, Coolify, panneau ZeptoMail, panneau Zoho) est marqué **[à vérifier]**.
>
> La personne du cas vivant du 11/12 n'est nommée nulle part dans ce fichier (fichier versionné).
> On dit « le cas du 11/12 ».

La critique de ce plan est dans `docs/plans/ECHANGES-CONSOLE-CRITIQUE-2026-12-11.md` : ses
manques **bloquants** sont repris ici dans les lots (renvois « ⟶ critique Cn »).

---

## 0. La demande de Will, et ce qu'elle devient

| Demande de Will                                                 | Lot(s)       |
| --------------------------------------------------------------- | ------------ |
| Répondre depuis la console à une personne qui écrit par le site | existe, L2   |
| **S'assurer qu'elle reçoit bien la réponse, sans problème**     | **L4 (A–F)** |
| Historique complet, réponses reçues en fil complet              | L5, L6       |
| Modèle d'e-mail de marque                                       | L3           |
| Telegram sans donnée personnelle à chaque réponse reçue         | L5c          |
| Tout sur la fiche de la personne                                | L6           |
| Composeur sans le mot « markdown »                              | L2           |
| Prospect puis client selon nos conditions, sans bouton          | L1           |

---

## 1. Ce qui existe sur `main` (résumé, preuves)

Le détail est dans le plan global § A et les notes ; seuls les faits utiles aux arbitrages sont
repris.

- **Envoi d'une réponse.** `replyToSubmissionAction` (`src/features/admin-submissions/reply-actions.ts:65-246`)
  rend le gabarit dans l'app, crée la `SubmissionReply` (corps HTML et texte figés), met en file
  `submission-reply` avec le seul `replyId`. Le worker envoie sous verrou Redis (#2057), « un seul
  envoi » (`src/server/queue/workers/email-worker.ts:721-760`, envoi `:1219`), « Répondre à » =
  `contact@axion-ia.com` (`:1169`, `src/lib/email/enveloppe.ts:12`).
- **Transport.** ZeptoMail en SMTP (`src/lib/email/client.ts:1-15`). `sendEmail` ne sait poser ni
  `Message-ID` choisi, ni `In-Reply-To`, ni `References`, ni référence de corrélation
  (`client.ts:201-275`).
- **États d'une réponse.** Énumération `pending / sent / delivered / bounced / complained / failed`
  (`prisma/schema.prisma:654-662`). **Écrits réellement** : `pending`, `sent`, `failed` (worker),
  `bounced` (webhook). **Jamais écrits** : `delivered` et `complained` (aucun écrivain dans `src`).
- **Webhook ZeptoMail** (`src/app/api/zeptomail/webhook/route.ts`) : lit `hardbounce` /
  `softbounce` et une plainte pour spam ; rattache **par destinataire et fenêtre de 72 h**, faute de
  référence posée à l'envoi (`src/server/email/bounce-service.ts:19-27`, `:217`).
- **Réception.** Trois relevés Zoho (apporteurs invités, candidats, formateurs) ; **aucun** ne
  regarde un contact ordinaire (`src/features/commercial-application/reponses-entrantes-apporteur.ts:218-234`).
  C'est pourquoi la réponse du cas du 11/12 n'arrivera pas dans la console aujourd'hui.
- **DNS d'envoi, mesuré le 11/12 (requête DNS publique)** :
  - SPF : `v=spf1 include:zohomail.eu include:eu.zeptomail.net ~all` ;
  - DMARC : `v=DMARC1; p=reject; pct=100; rua=mailto:dmarc@axion-ia.com; adkim=r; aspf=r` ;
  - MX : `mx.zoho.eu`, `mx2.zoho.eu`, `mx3.zoho.eu` ;
  - domaine de rebond ZeptoMail : `bounce-zem.axion-ia.com` → `cluster89.zeptomail.eu` (chemin de
    retour aligné sur notre domaine) ;
  - DKIM : sélecteur `zmail` publié (Zoho Mail). **Le sélecteur DKIM de ZeptoMail n'est pas
    devinable depuis le dépôt** [à vérifier dans le panneau ZeptoMail, ou par la sonde du lot L4e].
- **RGPD depuis le 11/11.** Une demande d'effacement **met la personne à l'écart**, elle ne
  supprime plus rien (`src/server/rgpd/ecarter-au-lieu-d-effacer.ts:1-30`, appelé par
  `src/app/api/gdpr-erase/route.ts:30`). Aucune purge automatique de données de personnes
  (`src/server/queue/workers/retention-purge-worker.ts:5-9`, `:168-190`). Seule suppression réelle :
  le geste humain « Corbeille → Supprimer définitivement », qui emporte par cascade les
  `SubmissionReply` et `SubmissionInboundReply`.

---

## 2. Arbitrages entre les notes (une décision par contradiction)

| #   | Sujet                             | Positions                                                                                                                                          | **Décision**                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | Où ranger les réponses reçues     | Plan : 5 colonnes sur `submission_inbound_replies`. Note RGPD : table neuve `emails_recus`.                                                        | **Colonnes nullables sur `submission_inbound_replies`.** Chaque réponse retenue se rattache à une `Submission` (règles § L5b), donc `submission_id NOT NULL` ne gêne pas ; la cascade de « Supprimer définitivement » l'emporte déjà ; l'export art. 15 la lit déjà ; une table neuve en `RESTRICT` ne serait emportée par aucun geste existant. La « minimisation volontaire » écrite le 27/09 est **levée par la demande du 11/12**, sur décision RGPD de Will (§ 4).  |
| A2  | Où ranger les réponses envoyées   | Note RGPD : écrire désormais dans `EmailManuel`. Plan : garder `SubmissionReply`.                                                                  | **Garder `SubmissionReply`.** Le verrou d'envoi #2057, l'interdiction de retour arrière du worker et les gardes « un seul envoi » portent sur le gabarit `submission-reply` (`AGENTS.md`, section worker d'e-mails). Basculer vers `EmailManuel` = nouveau chemin d'envoi dans le worker, donc le risque le plus cher du dépôt, pour aucun gain visible par Will.                                                                                                        |
| A3  | Le relevé des contacts            | Plan : module à part, curseur propre. Note flux : branche dans le passage apporteur, même curseur. Note écrans : « se greffer, pas un cinquième ». | **Module à part, curseur propre, interrupteur propre, même file `apporteur-crons`.** Un appel de liste Zoho de plus par quart d'heure est négligeable ; en échange, une erreur du relevé contact ne retient plus le curseur des apporteurs, et le rattrapage initial (30 jours) ne touche pas aux rappels apporteurs. La règle « une seule alerte par message » du relevé candidats (`dejaVusParLAutreReleve`, `reponses-entrantes-candidature.ts:340-349`) est reprise. |
| A4  | Règle de rattachement par adresse | Plan : seulement après une `SubmissionReply` partie. Note flux : après la **demande** de la personne.                                              | **Après la demande (`submittedAt`).** Beaucoup de personnes répondent à l'**accusé de réception automatique**, avant toute réponse de Will : la règle du plan les perdrait (⟶ critique C3). Rattachement à la **dernière** demande non supprimée, non apporteur, antérieure au message.                                                                                                                                                                                  |
| A5  | Composeur                         | Plan : éditeur Tiptap (déjà en dépendance). Note écrans : `<textarea>` + boutons qui écrivent la grammaire.                                        | **Tiptap réduit à cinq boutons.** Avec la zone de texte, un clic sur « Gras » fait apparaître `**` à l'écran : c'est exactement ce que Will refuse. Tiptap est déjà chargé par six formulaires de la console ; chargé à l'ouverture (`next/dynamic`), il n'entre pas dans les `page-*.js` mesurés par le cliquet admin (ADR 0049). Le serveur valide un document structuré (Zod) et rend lui-même l'e-mail.                                                              |
| A6  | Brouillon                         | Plan : navigateur (`localStorage`). Note écrans : ligne en base.                                                                                   | **Navigateur, 7 jours, effacé à l'envoi accepté et à la déconnexion.** Une table de brouillons = migration, étiquette `rgpd:`, export, effacement, pour un seul utilisateur. Le risque (poste partagé) est borné par l'expiration et la purge à la déconnexion. Brouillon en base : « plus tard » si un second rédacteur arrive.                                                                                                                                         |
| A7  | Salon Telegram                    | Plan : « Clients ». Note écrans : « messages ».                                                                                                    | **« Clients »** (`TELEGRAM_CHAT_ID_CLIENTS`, `routing.ts:474`) : c'est là que Will reçoit déjà le message d'origine (`CONTACT_FORM_SUBMITTED: "clients"`, `routing.ts:251`). La réponse arrive au même endroit que la demande. Avec la route de repli `REPLI_CLIENTS` (`routing.ts:391`).                                                                                                                                                                                |
| A8  | Contenu Telegram                  | Plan : type + dates + lien. Note RGPD : numéro de fiche `AXI-CLI-NNN`. Note prospect : « Prospect » / « Client » permis.                           | **Type de demande, date de la demande, heure de la réponse, état commercial (Prospect / Client), lien.** Ni nom, ni initiale, ni adresse, ni objet, ni extrait, ni empreinte, ni numéro de fiche (il se recoupe avec la raison sociale dans la console, inutile dans Telegram).                                                                                                                                                                                          |
| A9  | Pastille Prospect / Client        | Plan : 4 libellés et bouton « Créer la fiche prospect ». Note prospect : 5 libellés, « en préparation », « à trancher ».                           | **Note prospect, cinq libellés** : Prospect · Devis envoyé · Client · Ancien client · Perdu. Plusieurs fiches à la même adresse → « plusieurs fiches, à trancher », aucune proposition de devis. Pas de fiche → bouton « Créer la fiche prospect » **dans un lot à part** (L1b, écriture CRM, relu par Opus).                                                                                                                                                            |
| A10 | Couleurs de l'e-mail              | Note écrans : décision de Will via § 17 avant d'y toucher. Note flux : PR dédiée.                                                                  | **PR dédiée, sans passer par § 17** : la charte a déjà décidé (§ 13.2 interdit nommément `#c24a1b`, `#cf5527`, `#d1561f`, `#f6f1e8` et les liens bleus). Mettre le code au niveau de la charte n'est pas changer la charte.                                                                                                                                                                                                                                              |
| A11 | Effacement art. 17                | Plan et note RGPD : s'appuyer sur `eraseReponsesEntrantesForEmail` / neutraliser `SubmissionReply` à l'effacement.                                 | **Ces effaceurs ne sont plus appelés depuis le 11/11** (mise à l'écart, § 1). Le plan s'aligne sur la règle de Will : rien n'est supprimé automatiquement ; le relevé **ne garde rien** d'une adresse mise à l'écart ; « Supprimer définitivement » emporte tout par cascade ; l'export art. 15 doit rendre les réponses envoyées **et** reçues (aujourd'hui `SubmissionReply` n'est pas exportée).                                                                      |

---

## 3. Le volet livraison : « s'assurer qu'elle reçoit bien la réponse »

### 3.1 La chaîne, maillon par maillon, et ce qu'on en sait

```
console ─► SubmissionReply(pending) ─► file BullMQ ─► worker ─► ZeptoMail (SMTP) ─► serveur de la personne ─► sa boîte (ou ses indésirables)
              │                                        │            │                     │
              └ état écrit par l'app                   │            │                     └ RIEN ne nous revient (ni « lu », ni « boîte de réception »)
                                                       │            └ accepte (250) → `sent`, ou refuse → `failed`
                                                       └ verrou #2057, mise à l'écart relue au départ
                                                                    webhook ◄── rebond dur / mou, plainte
```

| Maillon                                   | Ce qui nous revient aujourd'hui                                                                   | Trou                                                                                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File + worker                             | `pending` → `sent` / `failed` / issue inconnue (`reponse-manuelle-etat.ts:10-24`)                 | La **surveillance d'envoi** (`src/server/email/health.ts`) ne lit que `email_logs` : une réponse bloquée en `pending` ou en `failed` **n'alerte personne** (aucune mention de `submissionReply` dans `health.ts`).         |
| Adresse morte connue                      | `lireRebondDur` (`src/server/email/verdict-envoi.ts:282`) bloque les autres envois                | **Une réponse manuelle ne la consulte pas** : le worker ne relit que la mise à l'écart (`email-worker.ts:1184`), l'action ne vérifie que la lisibilité (`reply-actions.ts:91-93`). Will peut réécrire à une adresse morte. |
| ZeptoMail accepte                         | `sent` + `sentAt`                                                                                 | « Envoyé » (`ReplyHistory.tsx:25`) laisse croire « reçu ».                                                                                                                                                                 |
| Rebond **dur**                            | webhook → `bounced` (`route.ts:315-322`) + alerte console `email_rebond_dur` (`:381-401`)         | L'alerte est dans la cloche de la console, **pas sur Telegram** ; son texte porte l'adresse en clair (`:387`).                                                                                                             |
| Rebond **mou** (boîte pleine, serveur KO) | webhook → **aussi `bounced`**                                                                     | 🔴 **Défaut** : le bloc `updateMany` (`route.ts:315-322`) ne regarde pas le type. Une boîte pleine s'affiche « Rejeté », comme une adresse inexistante.                                                                    |
| Plusieurs réponses en 72 h                | toutes passent `bounced`                                                                          | 🔴 **Défaut** : `updateMany` marque **toutes** les réponses parties dans la fenêtre ; la version candidats ne marque que la dernière (`route.ts:468-492`).                                                                 |
| Plainte pour spam                         | opposition + alerte console (`route.ts:410-434`)                                                  | La réponse ne passe jamais `complained`.                                                                                                                                                                                   |
| Remise dans la boîte                      | **rien** : aucun écrivain de `delivered`                                                          | ZeptoMail ne semble envoyer qu'ouvertures, clics, rebonds [à vérifier : existe-t-il un événement « remis » ou une API de journal ?].                                                                                       |
| Rangée en indésirables                    | **rien, jamais**                                                                                  | Aucun fournisseur ne le dit à l'expéditeur message par message.                                                                                                                                                            |
| Le webhook lui-même                       | battement `noterAppelWebhook` / `noterAppelRecu` (`src/server/email/webhook-battement.ts:93-158`) | Si l'abonnement ZeptoMail tombe, « aucun rebond » ressemble à « tout va bien ». L'état affiché doit le savoir.                                                                                                             |

### 3.2 (a) Un état de livraison honnête, pour chaque réponse

Une **fonction pure** `etatLivraison(reponse, { dernierAppelWebhook, maintenant })` dans
`src/lib/email/etat-livraison.ts`, seule source des libellés (fil, historique, composeur).
Libellés en français simple, jamais « délivré » sans preuve :

| Situation (données)                                                                                            | Ce que Will lit                                                                                   | Pastille          |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------- |
| `pending`, pas d'erreur                                                                                        | **En attente d'envoi**                                                                            | ◌ neutre          |
| `pending` + « Essai n/5 échoué »                                                                               | **Envoi en cours, nouvel essai automatique**                                                      | ◌ neutre          |
| `sent`, moins de 72 h, aucun événement                                                                         | **Partie** — acceptée par notre service d'envoi le 11/12 à 10 h 30                                | ✓ simple          |
| `sent`, plus de 72 h, aucun refus, **webhook vivant**                                                          | **Aucun refus signalé** — elle est très probablement arrivée (boîte de réception ou indésirables) | ✓ simple          |
| `sent` + la personne a **répondu** après (ligne reçue rattachée, L5)                                           | **Reçue** — la personne a répondu le 12/12                                                        | ✓✓ double         |
| `sent`, webhook muet depuis plus de 7 jours                                                                    | **Partie** — ⚠ suivi des refus indisponible en ce moment                                          | ✓ + avertissement |
| rebond **mou**                                                                                                 | **Retardée** — boîte pleine ou serveur indisponible ; notre service réessaie                      | ⏳ ambre          |
| rebond **dur**, motif « adresse inexistante » (`motifDitAdresseInexistante`, `src/server/email/rebond-dur.ts`) | **Non remise : l'adresse n'existe pas**                                                           | ✕ rouge           |
| rebond **dur**, autre motif (souvent 5.7.x : politique, réputation)                                            | **Non remise : refusée par la messagerie de la personne**                                         | ✕ rouge           |
| plainte                                                                                                        | **Signalée comme indésirable par la personne**                                                    | ✕ rouge           |
| `failed` sans préfixe                                                                                          | **Échec : rien n'est parti** (+ raison en clair)                                                  | ✕ rouge           |
| `failed` + `[issue-inconnue]`                                                                                  | **Envoi incertain : à vérifier dans ZeptoMail avant de renvoyer**                                 | ? ambre           |

Règles : forme **et** libellé, jamais la couleur seule (charte, accessibilité) ; heure de Paris ;
« Reçue » n'est écrit **que** sur preuve (réponse de la personne). `delivered` reste dans
l'énumération mais **n'est affiché que si un vrai événement « remis » existe** [à vérifier, § 3.1].

### 3.3 (b) Une alerte Telegram, sans donnée personnelle

- Catégorie neuve **`REPONSE_NON_REMISE`**, salon « Clients » (A7), sévérité `warn`, **hors**
  `CATEGORIES_SANS_ALERTE`.
- Déclencheurs : rebond **dur**, plainte, `failed` au dernier essai, issue inconnue. **Pas** le
  rebond mou (transitoire : on l'affiche, on n'alerte pas), sauf s'il dure : un second rebond mou
  plus de 24 h après le premier sur la même réponse → alerte.
- Charge : `{ submissionId, typeDemande, nature: "adresse-inexistante" | "refusee" | "indesirable" | "echec" | "incertain", envoyeeLe }`.
  Texte :

  ```
  ⚠️ Une réponse n'est pas arrivée
  Demande : Audit IA, reçue le 09/12
  Réponse partie le 11/12 à 10:30 : l'adresse n'existe pas
  Ouvrir : https://axion-ia.com/fr/<console>/contacts/messages/<id>#echanges
  ```

- Une alerte par réponse et par nature : clé `reponse-non-remise:<replyId>:<nature>` + colonne
  `alerte_livraison_le` (L4a). Le webhook rejoue souvent : la colonne évite la deuxième alerte au-delà
  des 300 s du verrou du hub (`src/server/notifications/dedup.ts`).
- Émetteurs : le **webhook** (app) pour rebond et plainte ; le **worker** pour `failed` et issue
  inconnue. Les deux importent la catégorie du même code : pas de contrat entre conteneurs.
- L'alerte console `email_rebond_dur` existante reste ; son texte cesse d'écrire l'adresse en
  clair (`redactEmail`, comme la plainte `:425`) ⟶ critique C14.

### 3.4 (c) Renvoyer en un clic, ou joindre autrement

Sur la ligne de la réponse, dans le fil :

| État                          | Bouton                                                           | Ce qu'il fait                                                                                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Échec : rien n'est parti      | **Renvoyer**                                                     | `retryFailedReplyAction` existant (`reply-actions.ts:678`).                                                                                                                                                                                                         |
| Envoi incertain               | **J'ai vérifié dans ZeptoMail : renvoyer** + confirmation        | Corrige un défaut : l'action actuelle accepte une issue inconnue et efface le préfixe (`reply-actions.ts:697-709`), ce qui permet un doublon d'un clic. Elle exigera `confirmeVerification: true` pour une ligne `[issue-inconnue]`.                                |
| Retardée (mou) depuis 24 h    | **Renvoyer**                                                     | Nouvelle `SubmissionReply` copiant objet et corps (jamais un rejeu de l'ancienne ligne, qui est `sent`).                                                                                                                                                            |
| Non remise (dur), indésirable | **Envoyer à une autre adresse**                                  | Champ d'adresse, puis nouvelle `SubmissionReply` dont `toEmail` = la nouvelle adresse chiffrée. **Aucun changement du worker** : il déchiffre déjà `ligne.toEmail` (`email-worker.ts:1171`). L'adresse de la demande ne change pas (pas de réécriture d'empreinte). |
| Toujours (si connu)           | **Appeler** `tel:` + « Proposer un rendez-vous » (lien `/appel`) | Téléphone de la demande (`Submission.contactPhone`, chiffré, `schema.prisma:524`), déchiffré seulement pour les rôles qui voient déjà les adresses (`peutVoirEmailsDesFiches`). Le numéro n'est jamais écrit dans Telegram.                                         |

**Avant même d'écrire** (pré-vol dans le composeur et dans l'action) :

- adresse en **rebond dur** (`lireRebondDur`) → bandeau rouge « Cette adresse a été refusée
  définitivement le … : la réponse ne lui arrivera pas. Utilisez une autre adresse ou appelez. »
  Envoi **bloqué** vers cette adresse (le choix « autre adresse » reste) ;
- personne **mise à l'écart** (demande d'effacement) → bandeau, envoi bloqué (aujourd'hui Will
  écrit, puis le worker refuse : `email-worker.ts:1184-1190`) ;
- **plainte** ou opposition → bandeau d'avertissement, envoi possible (c'est une réponse à sa
  demande) ;
- adresse de notre domaine → avertissement « adresse interne ».

### 3.5 (d) Un test de bout en bout automatique : la « sonde de livraison »

**Ce que c'est.** Une tâche du worker, une fois par jour (06 h 37 heure de Paris), derrière
l'interrupteur `SONDE_LIVRAISON_ENABLED` (éteint par défaut) :

1. rend le **même gabarit** que les réponses (`submission-reply`, corps fixe sans donnée
   personnelle) et l'envoie par **le même `sendEmail`**, avec le `Message-ID` maîtrisé du lot L4f,
   vers `sonde-livraison@axion-ia.com` [à créer : alias Zoho qui dépose dans la boîte `contact@`,
   rangé par une règle Zoho dans un dossier « Sondes », hors de la boîte de réception que lisent
   les relevés] ;
2. 10 minutes plus tard, cherche le message dans le dossier « Sondes » par l'API Zoho déjà autorisée
   (`lireEntetes`, `src/server/zoho-mail/client.ts:320-327`) ;
3. lit les en-têtes `Authentication-Results` (`spf=`, `dkim=`, `dmarc=`), `Message-ID`, `Received`
   (délai) ;
4. écrit le verdict dans `settings` (clé `email.sonde-livraison`), l'affiche sur l'écran de santé
   des e-mails ; si **un** point échoue (pas reçu en 30 min, `dmarc` ≠ `pass`, `Message-ID`
   réécrit), alerte `MONITORING_ALERT` (Telegram « Technique », sans donnée personnelle).

**Ce qu'elle prouve** : que, ce matin-là, la file, le worker, ZeptoMail, la signature DKIM, le SPF,
l'alignement DMARC et un vrai serveur de réception (Zoho) fonctionnent ensemble ; que notre
`Message-ID` survit au relais (condition du rattachement par en-tête, L5b) ; le délai d'arrivée.

**Ce qu'elle ne prouve pas** : qu'un message arrive dans la boîte de réception **de Gmail,
d'Outlook ou d'Orange** (chaque messagerie a ses propres filtres et sa propre opinion de notre
réputation). Pour cela, **un contrôle à la main, une fois par mois**, par Will ou la session
pilote : une réponse d'essai envoyée depuis la console vers une boîte Gmail et une boîte Outlook
personnelles, et noter « Boîte de réception / Indésirables / Promotions ». Un service tiers de
« test de délivrabilité » (type « mail-tester ») recevrait le contenu de l'e-mail : **seulement
avec un corps d'essai**, jamais une vraie réponse.

### 3.6 (e) Livrée, mais rangée en indésirables : causes et remèdes

On ne peut **pas** le détecter message par message. On peut en réduire le risque :

| Cause probable                                                                                                                                                       | Remède                                                                                                                                                                                                                                                          | Lot    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| La réponse **ressemble à une lettre commerciale** : bandeau d'avis, réseaux sociaux, bouton, liens suivis (`?depuis=email`, `avecUtm`, `_layout.tsx:304`), sur-titre | **Variante « lettre personnelle »** pour `submission-reply` : logo, texte, signature, **un seul lien** (`/appel`) sans paramètre de suivi, pas de bandeau d'avis ni de réseaux, version texte soignée. Rendue dans l'app : le worker n'y voit que du HTML figé. | L3b    |
| La conversation n'est pas reconnue comme telle                                                                                                                       | `In-Reply-To` / `References` vers le dernier message reçu de la personne, objet « Re: … » conservé.                                                                                                                                                             | L4f    |
| Nom d'expéditeur générique (`SMTP_FROM_NAME`, défaut « Axion-IA », `enveloppe.ts:45-46`)                                                                             | [à vérifier sur le worker] ; poser « Williams · Axion-IA.com » **pour les réponses seulement** (un nom de personne connu ouvre davantage). Demande une option `fromName` dans `sendEmail` : changement worker, sans contrat de données.                         | L4f    |
| Suivi des ouvertures ou des clics côté ZeptoMail (pixel, liens réécrits)                                                                                             | [à vérifier dans le panneau ZeptoMail, agent de messagerie] : **éteint**. Un pixel est aussi une question RGPD (la CNIL demande l'accord pour un pixel de suivi).                                                                                               | action |
| Réputation du domaine abîmée par des rebonds répétés                                                                                                                 | Pré-vol « adresse morte » (L4c) ; la lettre d'information reste sur un sous-domaine à part (doctrine de `client.ts:46-56`).                                                                                                                                     | L4c    |
| Personne ne lit les rapports DMARC                                                                                                                                   | `rua=mailto:dmarc@axion-ia.com` : la boîte existe-t-elle, qui la lit ? [à vérifier]. Inscrire le domaine dans **Google Postmaster Tools** (gratuit) : seule vue sur la réputation chez Gmail.                                                                   | action |
| La personne ne nous connaît pas encore                                                                                                                               | L'accusé de réception automatique dit déjà qui va répondre ; y ajouter une phrase « pensez à vérifier vos indésirables, la réponse viendra de contact@axion-ia.com ».                                                                                           | L3b    |
| Silence prolongé                                                                                                                                                     | Après 5 jours ouvrés sans réponse de la personne, le fil propose « Pas de réponse : l'appeler ? » (si téléphone connu). Aucune relance automatique.                                                                                                             | L5b    |

### 3.7 (f) Ce qui ne peut PAS être garanti, dit à Will sans jargon

Texte à afficher une fois, dans l'aide du fil (bouton « Comment savoir si c'est arrivé ? ») :

> **Ce que la console sait.** Elle sait si votre réponse est **partie**, et elle est prévenue si
> la messagerie de la personne la **refuse** (adresse fausse, boîte pleine, message rejeté). Dans
> ce cas vous recevez un message Telegram et un bouton pour renvoyer ou appeler.
>
> **Ce que personne ne peut savoir.** Si la réponse est rangée dans les **indésirables** ou dans
> un onglet « Promotions », la messagerie de la personne ne le dit à personne, ni à nous ni à
> aucun autre expéditeur. Et nous ne savons pas si elle l'a **lue** : nous ne posons pas de
> mouchard dans nos e-mails.
>
> **La seule preuve certaine** : la personne répond. Tant qu'elle ne l'a pas fait, « Aucun refus
> signalé » veut dire « très probablement arrivée », pas « lue ». Si c'est important et qu'elle
> ne répond pas sous quelques jours, appelez-la : le numéro est sur la fiche quand elle l'a donné.

---

## 4. La décision RGPD à poser à Will (une question, une recommandation)

**Question** : « Quand une personne répond à notre e-mail, garde-t-on le texte entier de sa
réponse dans la console ? »

**Recommandation : OUI, dans ces conditions précises.**

1. **Texte entier, chiffré** (`encryptPii`, comme l'adresse), en **texte seulement** (jamais le
   HTML reçu), plafonné à 20 000 caractères, **pièces jointes non copiées** (lien « Ouvrir dans
   Zoho »).
2. **Durée : tant que la fiche existe, avec une revue à 3 ans.** Chaque mois, une alerte console
   liste les demandes dont le **dernier échange a plus de 3 ans** ; Will décide pour chacune
   (garder, ou « Supprimer définitivement »). **Aucune suppression automatique.**
3. **Mise à l'écart** (demande d'effacement) : le relevé **ne garde plus rien** de cette adresse
   à partir de la demande ; ce qui est déjà gardé suit le geste humain d'effacement, comme le
   reste du dossier.
4. **Export art. 15** : rend les réponses envoyées **et** reçues, texte déchiffré.
5. **Registre et notice** : finalité « suivre l'échange avec une personne qui nous a écrit »,
   base « mesures précontractuelles à sa demande », durée « pendant la relation, revue au plus tard
   3 ans après le dernier échange ».

**Pourquoi celle-ci :**

- Will a demandé le fil complet (11/12) : un extrait de 300 caractères ne le donne pas.
- Il a ordonné à plusieurs reprises **de ne rien effacer automatiquement** (29/09, 03/10, 07/10,
  11/11 ; `retention-purge-worker.ts:168-190`). Une purge automatique à 3 ans irait contre ces
  ordres ; une **revue** à 3 ans les respecte tout en donnant une durée bornée, que le
  référentiel CNIL « gestion commerciale » attend pour un prospect (3 ans après le dernier contact).
- Le chiffrement protège le texte en cas de fuite de la base ; la personne garde ses droits
  (export, effacement par geste humain).
- ⚠️ Le test `src/content/__tests__/une-duree-annoncee-a-sa-purge.spec.ts` refuse une durée
  annoncée sans purge réelle : la notice doit écrire « revue au plus tard 3 ans après », pas
  « supprimé au bout de 3 ans ». À faire valider par l'auditeur Opus au lot L7.

Si Will répond **non** : on garde l'extrait de 300 caractères (règle actuelle) et le bouton
« Ouvrir dans Zoho » ; le fil reste complet en nombre de messages, pas en texte.

---

## 5. Les lots (PR petites, indépendantes, numérotées)

Règles communes : PR **en brouillon**, passée « prête » une seule fois ; `pnpm pre-pr` avant
`gh pr ready` ; aucune donnée personnelle dans un test ou une maquette ; vocabulaire de la charte
(« Axion-IA.com », vouvoiement) dans tout texte qui part chez la personne.
**Relecture** : Sonnet par défaut ; **Opus + auditeur** dès qu'un lot touche migration, données
personnelles, argent, sécurité ou le worker d'e-mails.

### Vue d'ensemble et ordre

| Ordre | Lot     | Objet                                                                      | Conteneur      | Migration | Relecture       | Interrupteur                       |
| ----- | ------- | -------------------------------------------------------------------------- | -------------- | --------- | --------------- | ---------------------------------- |
| 1     | **L1a** | Pastille Prospect / Client, fin de « Convertir en client »                 | app            | non       | Sonnet          | aucun                              |
| 1     | **L2**  | Composeur sans markdown, aperçu réel, brouillon, états honnêtes            | app            | non       | Opus (sécurité) | aucun                              |
| 1     | **L3a** | Couleurs des e-mails conformes à la charte (§ 13.2)                        | app (+ worker) | non       | Sonnet          | aucun                              |
| 2     | **L4a** | Migration : colonnes de livraison sur `submission_replies`                 | app            | **oui**   | Opus + auditeur | —                                  |
| 2     | **L5a** | Migration : colonnes sur `submission_inbound_replies`                      | app            | **oui**   | Opus + auditeur | —                                  |
| 3     | **L4b** | Webhook juste + état honnête + alerte Telegram `REPONSE_NON_REMISE`        | app            | non       | Opus + auditeur | aucun                              |
| 3     | **L4c** | Pré-vol (adresse morte, mise à l'écart) + renvoi + autre adresse + appeler | app            | non       | Opus            | aucun                              |
| 3     | **L4f** | `Message-ID`, `In-Reply-To`, `References`, nom d'expéditeur des réponses   | **worker**     | non       | Opus + auditeur | `REPONSES_ENTETES_FIL` (worker)    |
| 4     | **L4d** | Worker : alerte sur échec / issue inconnue ; santé lit les réponses        | worker + app   | non       | Opus + auditeur | aucun                              |
| 4     | **L4e** | Sonde de livraison quotidienne                                             | worker         | non       | Opus            | `SONDE_LIVRAISON_ENABLED` (worker) |
| 4     | **L3b** | Variante « lettre personnelle » du gabarit de réponse                      | app            | non       | Sonnet          | aucun                              |
| 5     | **L5b** | Relevé des réponses des contacts + fil sur la fiche du message             | worker + app   | non       | Opus + auditeur | `CONTACTS_REPONSES_RECUES_ENABLED` |
| 6     | **L5c** | Telegram `CONTACT_REPLIED`                                                 | worker         | non       | Opus            | même que L5b                       |
| 7     | **L6**  | Les échanges sur la fiche personne                                         | app            | non       | Sonnet          | aucun                              |
| 7     | **L7**  | RGPD : export art. 15, revue à 3 ans, registre, notice                     | app + worker   | non       | Opus + auditeur | aucun                              |
| 8     | **L1b** | « Créer la fiche prospect » (écrit `ficheClientId`)                        | app            | non       | Opus + auditeur | aucun                              |

Les lots d'un même rang sont indépendants entre eux. Un rang n'attend le précédent que lorsque
c'est écrit dans « Dépend de ».

### Contrat app ↔ worker (AGENTS.md, « DEUX conteneurs » et « D8b »)

Les deux sens sont possibles : par le workflow, le worker atterrit **après** l'app ; par
l'auto-déploiement Coolify, il peut atterrir **avant**. Donc :

1. **Migrations seules d'abord** (L4a, L5a). Elles ne sont lues ni écrites par aucun code. On
   vérifie qu'elles sont passées (`prisma migrate status` dans le conteneur app : l'entrypoint
   migre en best-effort) **avant** de fusionner un lot qui les utilise.
2. Toutes les colonnes neuves sont **nullables, sans défaut imposé, sans énumération Postgres**.
3. Tout code qui écrit une colonne neuve tolère **`P2021` et `P2022`** (table ou colonne absente) :
   il retombe sur le comportement d'avant et **n'avance aucun curseur**.
4. **Aucun nouveau nom de gabarit**, aucun changement de forme de job, aucun changement de
   `jobId` : la sonde (L4e) appelle `sendEmail` directement, sans passer par la file `emails`.
5. **Jamais de retour arrière du worker sous #2057** ; L4d et L4f ajoutent, ne retirent rien du
   chemin « verrou → relecture → envoi ».
6. Une catégorie Telegram est émise par le même conteneur qui la déclare : pas de contrat
   inter-conteneurs ; elle est ajoutée au `Record` exhaustif du routage et au jeu d'essai du test
   `telegram-sans-donnees-personnelles.spec.ts`.

---

### L1a — Pastille Prospect / Client, fin de « Convertir en client »

- **Fichiers** : `src/features/dossier-client/etat-commercial.ts` (neuf, pur : cinq statuts →
  cinq libellés, `satisfies Record<ClientStatut, …>`) ; `src/server/qualiopi/crm/entrees.ts`
  (+ `statut` au `select`, lecture seule) ; `submissions/_v2/SubmissionDetailContent.tsx`
  (bouton retiré `:252-258`, pastille, lecture de `ficheClientId` d'abord puis adresse ; plusieurs
  fiches → « à trancher ») ; `contacts/page.tsx:253-267` (colonne « Fiche » avec pastille) ;
  commentaires périmés (`submission-to-client.ts:13-16`, `devis-signe-fait-client.ts:4`,
  `partners-sync/producteurs/devis.ts:6`). Lien « Voir la personne » **toujours** visible, même
  sans autre trace (aujourd'hui seulement s'il y en a, `SubmissionDetailContent.tsx:232-238`).
- **Phrase sous la pastille** : « Devient client automatiquement quand un devis est accepté
  (accepté dans la console, ou signé par les deux parties). »
- **Tests** : `etat-commercial.spec.ts` ; `entrees.spec.ts` (statut rendu, prospect jamais
  libellé « Client ») ; réécriture de `la-fiche-apporteur-ne-propose-rien-de-client.spec.tsx:152-158`
  (absence du libellé ; cas apporteur `:135` intact) ; plusieurs fiches → aucun devis proposé ;
  cliquet `rg "Convertir en client" src` = 0 hors tests.
- **Risques** : aucun écrivain de `Client.statut` touché (sinon Opus). **Migration** : non.

### L1b — « Créer la fiche prospect »

- **Quand** : aucune fiche, demande hors périmètre automatique (`autre`, chatbot) ou balayage
  éteint. Passe par la porte unique `creerOuRetrouverClient` (`src/server/qualiopi/crm/porte-client.ts`)
  et **écrit `Submission.ficheClientId`**. Refus sur apporteur, adresse mise à l'écart ou opposée.
- **Tests** : idempotent (deux clics = une fiche) ; refus apporteur ; refus mise à l'écart ;
  `ficheClientId` écrit. **Relecture** : Opus + auditeur (création de données en CRM).
- **Dépend de** : L1a.

### L2 — Composeur sans markdown

- **Fichiers** : `ReplyComposer.tsx` (réécrit), `EditeurReponse.tsx` (neuf, Tiptap : Gras,
  Italique, Lien, Liste à puces, Annuler ; chargé par `next/dynamic`), `src/lib/email/corps-reponse.ts`
  (neuf, pur : schéma Zod strict du document, liens filtrés par `hrefEstSur`, taille bornée,
  rendu texte), `submission-reply.tsx` (+ champ `corps`, vraies listes ; `bodyMarkdown` gardé pour
  l'existant), `reply-actions.ts` (+ `rendreReponse` partagé, + `apercuReponseAction`).
- **Aperçu** = HTML rendu par le serveur dans `LecteurEmail` (même fonction que l'envoi).
- **Brouillon** : navigateur (A6), 7 jours, effacé à l'envoi accepté (`ok: true`) et à la
  déconnexion ; bandeau « Brouillon du … repris ».
- **États** (composeur) : libellés de § 3.2 pour `pending` / `sent` / `failed` ; « Partie », jamais
  « Reçue ». Le bouton « Réessayer » nu disparaît sur une issue inconnue (bifurcation
  `estIssueInconnue`, `src/lib/email/reponse-manuelle-etat.ts:34`).
- **Modèles** : « Message vide », « Suivi audit », « Suivi intervention » ; demander avant
  d'écraser du texte tapé.
- **Tests** : `corps-reponse.spec.ts` (nœud inconnu refusé, lien `javascript:` refusé, document
  trop gros refusé, « \*\* » tapé reste littéral) ; `apercu-egale-envoi.spec.ts` (même HTML) ;
  composeur : aucun « markdown » dans le DOM, boutons nommés, brouillon repris, effacé seulement
  après `ok: true` ; `pnpm bundle:check` (cliquet admin 470 KB).
- **Risques** : poids de Tiptap (mesuré) ; candidatures (`candidature-reponse`) gardent l'ancien
  composeur. **Worker** : inchangé (HTML figé en base).

### L3a — Couleurs des e-mails conformes à la charte

- **Fichiers** : `src/lib/email/templates/_layout.tsx` (`#c24a1b`, `#f6f1e8`, `#d1561f`,
  `#cf5527`, liens bleus `C.blue` → `#b23f16`, `#faf8f3`, `#8c3010`), `src/server/email/apercu/catalogue.ts`.
- **Tests** : test de parité des couleurs sur le modèle de `src/lib/brand/couleurs-marque.ts` ;
  aucune couleur interdite par § 13.2 dans `src/lib/email/templates/**`.
- **Risques** : touche **tous** les e-mails ; le worker rend lui-même certains gabarits, donc la
  couleur change au moment où **chaque** conteneur atterrit (sans effet fonctionnel).

### L3b — Variante « lettre personnelle » du gabarit de réponse

- **Fichiers** : `submission-reply.tsx` (sans bandeau d'avis, sans réseaux, un seul lien `/appel`
  sans paramètre de suivi, signature conforme à la charte : « Axion-IA.com, start-up française »
  au lieu de « cabinet IA opérationnel » `:53` ⟶ critique C17) ; accusé de réception
  `contact-confirmed` (+ phrase « vérifiez vos indésirables »).
- **Tests** : instantané HTML sans `utm_`, sans `?depuis=` ; un seul `<a href>` hors pied légal ;
  version texte lisible.
- **Risques** : seuls les **nouveaux** envois changent (HTML figé). **Dépend de** : L2 (même
  fichier ; ordre pour éviter les conflits).

### L4a — Migration : colonnes de livraison sur `submission_replies`

```sql
-- prisma/migrations/2026121X_livraison_reponses/migration.sql (À CRÉER AU LOT L4a)
ALTER TABLE "submission_replies"
  ADD COLUMN IF NOT EXISTS "livraison_evenement" VARCHAR(20),   -- 'rebond-dur' | 'rebond-mou' | 'plainte'
  ADD COLUMN IF NOT EXISTS "livraison_le"        TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "livraison_motif"     TEXT,          -- motif du serveur, adresses masquées (redactEmail)
  ADD COLUMN IF NOT EXISTS "alerte_livraison_le" TIMESTAMPTZ(3);-- alerte Telegram partie (idempotence)
```

- Aucune contrainte, aucun défaut, aucune énumération. Modèle Prisma : quatre champs optionnels.
- **Pourquoi masquer le motif** : un diagnostic SMTP contient souvent l'adresse
  (« 550 5.1.1 <…>: user unknown »).
- **Tests** : `*-migration-additive.spec.ts` (aucun `DROP`, aucun `NOT NULL`).

### L4b — Webhook juste, état honnête, alerte Telegram

- **Fichiers** : `src/app/api/zeptomail/webhook/route.ts` ; `src/lib/email/etat-livraison.ts`
  (neuf, pur) ; `ReplyHistory.tsx` (libellés via `etatLivraison`, plus de 12 px, charte § 13.8) ;
  `src/server/notifications/{types,format,routing}.ts` (`REPONSE_NON_REMISE`, salon « Clients »,
  `REPLI_CLIENTS`).
- **Corrections du webhook** pour `SubmissionReply` :
  1. rebond **mou** : état `sent` **inchangé**, `livraison_evenement = 'rebond-mou'` ;
  2. rebond **dur** : `bounced` sur la **dernière** réponse partie dans la fenêtre seulement
     (même règle que `rebondirReponseCandidature`, `route.ts:468-492`) ;
  3. plainte : `complained` sur la dernière réponse partie dans les 30 jours ;
  4. alerte console : adresse masquée.
     Tolère `P2022` (colonnes absentes) : retombe sur l'écriture de `deliveryStatus` seule.
- **Battement** : `etatLivraison` reçoit `lireDernierAppelWebhook()` ; plus de 7 jours sans appel
  → avertissement « suivi des refus indisponible ».
- **Tests** : `etat-livraison.spec.ts` (table de § 3.2 entière) ; webhook : mou ≠ rejeté ; deux
  réponses dans la fenêtre → seule la dernière change ; rejeu du même rebond = aucune seconde
  alerte ; plainte → `complained` ; charge Telegram sans adresse, nom, objet, extrait.
- **Dépend de** : L4a en production.

### L4c — Pré-vol, renvoi, autre adresse, appeler

- **Fichiers** : `reply-actions.ts` (pré-vol : `lireRebondDur`, `dateDeMiseAEcart`, opposition ;
  `retryFailedReplyAction` exige `confirmeVerification` sur une issue inconnue ; nouvelle
  `renvoyerReponseAction({ replyId, autreAdresse? })` qui crée une **nouvelle** ligne) ;
  composeur et fil (bandeaux, boutons, `tel:`).
- **Tests** : adresse en rebond dur → envoi refusé avec motif ; mise à l'écart → refusé ; issue
  inconnue sans confirmation → refusée ; renvoi = nouvelle ligne, ancienne intacte ; autre adresse
  chiffrée dans `toEmail`, adresse de la demande inchangée ; téléphone invisible sans
  `peutVoirEmailsDesFiches`.
- **Risques** : un renvoi double-clic → idempotence par jeton de formulaire. **Worker** : inchangé.

### L4d — Worker : alerte sur échec ; santé lit les réponses

- **Fichiers** : `email-worker.ts` (après écriture `failed` au dernier essai et après
  `cloreIssueInconnue` : `notify(REPONSE_NON_REMISE)` en meilleur effort, **après** l'écriture, sans
  rien changer à l'ordre verrou → relecture → envoi) ; `src/server/email/health.ts` (+ réponses
  `pending` depuis plus de 15 min, + `failed` des dernières 24 h, `submission_replies` et
  `job_application_replies`).
- **Tests** : l'alerte part après l'écriture, jamais avant ; une seule par ligne ; une panne de
  Telegram ne change pas l'état écrit ; la santé compte une réponse bloquée.
- **Relecture** : Opus + auditeur (worker d'e-mails, #2057).

### L4e — Sonde de livraison quotidienne

- **Fichiers** : `src/server/email/sonde-livraison.ts` (neuf : envoi, lecture, verdict pur
  `verdictSonde(entetes)`), `src/server/queue/queues.ts` + un worker existant (job planifié),
  écran de santé (affichage).
- **Tests** : `verdictSonde` (spf/dkim/dmarc pass, `Message-ID` intact, délai) ; interrupteur
  éteint = rien ; adresse de la sonde exclue de **tous** les relevés (expéditeur de notre domaine).
- **Action [à vérifier / à créer]** : alias `sonde-livraison@` et règle de rangement Zoho.
- **Dépend de** : L4f (pour vérifier le `Message-ID`).

### L4f — En-têtes de fil et nom d'expéditeur (worker)

- **Fichiers** : `src/lib/email/client.ts` (+ `messageId`, `inReplyTo`, `references`, `fromName`
  facultatifs) ; `email-worker.ts`, branche `submission-reply` : `Message-ID: <reponse-<replyId>@axion-ia.com>`
  (calculé, rien à stocker), `In-Reply-To` / `References` = dernier `internetMessageId` reçu de la
  personne s'il existe ; `fromName` « Williams · Axion-IA.com ».
- **Interrupteur** `REPONSES_ENTETES_FIL` (worker), éteint par défaut : on l'allume après une sonde
  manuelle qui prouve que ZeptoMail garde notre `Message-ID` [à vérifier].
- **Tests** : en-têtes posés seulement pour `submission-reply` ; interrupteur éteint = envoi
  identique à l'octet ; aucun autre gabarit touché.

### L5a — Migration : colonnes sur `submission_inbound_replies`

```sql
-- prisma/migrations/2026121Y_reponses_entrantes_contact/migration.sql (À CRÉER AU LOT L5a)
ALTER TABLE "submission_inbound_replies"
  ADD COLUMN IF NOT EXISTS "corps_chiffre" TEXT,           -- encryptPii(texte), ≤ 20 000 car. avant chiffrement
  ADD COLUMN IF NOT EXISTS "origine"       VARCHAR(12),    -- 'apporteur' | 'contact' ; NULL = ancienne ligne (apporteur)
  ADD COLUMN IF NOT EXISTS "rattachement"  VARCHAR(12),    -- 'entete' | 'adresse'
  ADD COLUMN IF NOT EXISTS "reponse_a_id"  TEXT,           -- SubmissionReply.id reconnue par en-tête ; sans clé étrangère
  ADD COLUMN IF NOT EXISTS "in_reply_to"   VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "pieces_jointes" INTEGER,       -- nombre seulement
  ADD COLUMN IF NOT EXISTS "notifie_le"    TIMESTAMPTZ(3);
```

- Commentaire du modèle corrigé (la « purge à 24 mois » n'existe plus, `schema.prisma:713-715`).
- **Tests** : migration additive. **Relecture** : Opus + auditeur.

### L5b — Relevé des réponses des contacts + fil sur la fiche du message

- **Fichiers** : `src/server/zoho-mail/client.ts` (+ `lireContenu`, en-tête du module mis à jour) ;
  `src/lib/commercial-application/reponse-entrante.ts` (+ `texteDepuisHtml`, `separerCitation`,
  `idReponseDepuisEntetes`) ; `src/features/admin-submissions/reponses-entrantes-contact.ts` (neuf,
  curseur `contacts.reponses-entrantes.curseur`, rattrapage initial 30 jours, minutes
  `11,26,41,56`) ; `queues.ts` + `apporteur-crons-worker.ts` ; `src/features/echanges/fil-conversation.ts`
  (neuf, `fusionnerFil` pure) ; `FilConversation.tsx` ; `SubmissionDetailContent.tsx` (le fil
  remplace les deux blocs pour un contact ordinaire).
- **Rattachement** (fonction pure `rattacherReponseContact`, dans cet ordre) :
  1. **en-tête** `In-Reply-To` / `References` = `<reponse-<id>@axion-ia.com>` → la demande de cette
     réponse, même depuis une autre adresse (en-têtes lus pour tout message dont l'objet commence par
     « Re », plafond 50 lectures par passage) ;
  2. **adresse** : empreinte = `contactEmailHash` d'une demande non supprimée, **non apporteur**,
     **antérieure** au message (A4) ; la plus récente ;
  3. sinon rien (le message reste dans Zoho ; le compte rendu compte les laissés de côté).
- **Exclusions** : expéditeur `@axion-ia.com` ; adresse **mise à l'écart** ; message déjà vu par
  un autre relevé (une seule ligne, une seule alerte) ; réponse automatique écrite `auto`, sans
  effet.
- **Effets d'une réponse humaine** : ligne écrite, corps lu par `lireContenu` (un appel par
  réponse retenue), chiffré ; demande remise « à traiter » ; état de la dernière réponse envoyée
  affiché « Reçue » (§ 3.2).
- **Fil** : sources = message d'origine, accusé de réception et autres envois automatiques
  (`EmailLog`, objet seul), `SubmissionReply` (corps), `SubmissionInboundReply` (corps ou extrait),
  `EmailZohoEnvoye` (extrait) ; tri par date, heure de Paris ; partie citée repliée ; texte seul,
  jamais le HTML reçu ; « Pièce jointe : à ouvrir dans Zoho ».
- **Tests** : rattachement (en-tête d'abord, adresse ensuite, message antérieur à la demande
  ignoré, apporteur laissé, notre domaine exclu, mise à l'écart exclue) ; interrupteur éteint =
  aucun appel ; `P2021`/`P2022` = curseur intact ; doublon `P2002` = silence ; corps ≤ 20 000 ;
  `fusionnerFil` (ordre, dédoublonnage, source en panne annoncée) ; tests existants du relevé
  apporteur inchangés.
- **Dépend de** : L5a en production (+ décision RGPD § 4 pour `corps_chiffre` ; sans elle,
  l'extrait seul).

### L5c — Telegram à chaque réponse reçue

- **Fichiers** : `src/server/notifications/{types,format,routing}.ts` (`CONTACT_REPLIED`, salon
  « Clients », `REPLI_CLIENTS`), `reponses-entrantes-contact.ts` (appel après écriture, `notifie_le`,
  rattrapage des alertes manquées de moins de 24 h).
- **Texte** : « 💬 Nouvelle réponse d'une personne · Demande : Audit IA, reçue le 09/12 · Prospect ·
  Réponse reçue le 11/12 à 08:47 · lien ». Ni nom, ni initiale, ni adresse, ni objet, ni extrait.
- **Tests** : texte sans donnée personnelle (jeu d'essai du `Record` exhaustif) ; une alerte pour
  deux passages ; pas d'alerte pour une réponse automatique, un message de plus de 24 h, un message
  déjà alerté par le relevé apporteur.

### L6 — Les échanges sur la fiche personne

- **Fichiers** : `contacts/personne/[empreinte]/page.tsx` (bloc « Échanges » au-dessus des traces,
  `lireFilConversation` avec les `submissionIds` de `lireFichePersonne`) ; bouton « Répondre » vers
  la dernière demande, ancre `#echanges` ; téléphone et état commercial.
- **Tests** : envoyés et reçus de toutes ses demandes, dans l'ordre ; corps visible seulement avec
  `peutVoirEmailsDesFiches` ; pas de bloc vide trompeur ; jamais de pastille Prospect / Client sur
  une trace apporteur ou candidature (`fiche-personne.ts:21-24`).
- **Dépend de** : L5b.

### L7 — RGPD

- **Fichiers** : `src/app/api/gdpr-export/route.ts` (+ `SubmissionReply` : objet, texte, date,
  état ; + `corps_chiffre` déchiffré) ; alerte mensuelle « revue à 3 ans » (catalogue des alertes,
  guichet administratif) ; registre des traitements ; notice (`src/content/legal.ts`).
- **Tests** : l'export rend envoyés et reçus d'une empreinte, rien d'autre ; texte illisible →
  avertissement, pas d'échec ; « Supprimer définitivement » emporte réponses envoyées et reçues
  (cascade) ; `une-duree-annoncee-a-sa-purge.spec.ts` vert.
- **Dépend de** : L5b, décision § 4.

---

## 6. Ce qu'on attend de Will (le moins possible)

1. **Texte entier des réponses reçues** : « oui » à la recommandation du § 4, ou « non ».
2. **Accord pour allumer** `CONTACTS_REPONSES_RECUES_ENABLED`, `REPONSES_ENTETES_FIL` et
   `SONDE_LIVRAISON_ENABLED` quand les lots sont en ligne (la session pilote le fait).
3. **Une fois par mois, deux minutes** : l'essai Gmail / Outlook du § 3.5.
4. **(Facultatif)** inscrire `axion-ia.com` dans Google Postmaster Tools (compte Google requis).
5. **(Facultatif)** une facture payée fait-elle passer « Client » ? Aujourd'hui seul un devis
   accepté le fait. Si oui : petit lot à part, Opus + auditeur (argent).

## 7. À vérifier par la session pilote (sans Will, lecture seule)

- Le cas du 11/12 : nombre de `submission_replies` et leur état ; sa réponse est-elle dans la
  **boîte de réception** Zoho (et pas dans un autre dossier) ; `details.unifiedType` de la demande
  (si `autre`, aucune fiche prospect automatique). En attendant L5b, **Will lit sa réponse dans
  Zoho** et répond **depuis la console** (pas depuis Zoho) pour garder l'historique.
- Interrupteurs de la fiche prospect sur le worker (`DOSSIER_FICHE_DEMANDE`,
  `DOSSIER_FICHE_DEMANDE_DEPUIS`, `DOSSIER_BALAYAGE_ENABLED`).
- `ADMIN_REPLY_FROM` et `SMTP_FROM_NAME` sur le worker ; `ZOHO_MAIL_*` sur le worker.
- Battement du webhook ZeptoMail (écran de santé : « dernier appel reçu ») ; événements abonnés ;
  suivi des ouvertures et clics **éteint** ; existence d'un événement « remis ».
- Sélecteur DKIM de ZeptoMail publié ; boîte `dmarc@axion-ia.com` existante et lue.
