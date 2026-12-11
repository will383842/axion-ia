# Note d'expert : données, RGPD, migration (échanges console ↔ personnes)

Date : 2026-12-11 · Lecture seule de `main` (`bd41aa96a`) · Aucun code, aucune migration.
Domaine : stockage des corps d'e-mails envoyés et reçus, chiffrement, conservation, art. 15 et 17,
étiquette `rgpd:`, migration sûre avec deux conteneurs. Le plan global est fait par un autre robot.

## 1. Ce qui existe (preuves)

| Table                                            | Corps gardé                                              | Chiffré ?                                                                        | Art. 17 (`api/gdpr-erase`)                                      | Art. 15 (`api/gdpr-export`)                       |
| ------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------- |
| `Submission` (`schema.prisma:493`)               | formulaire (`details`)                                   | nom, tél., e-mail (`:515-526`) + empreinte `contactEmailHash`                    | anonymisée sur place (`rgpd-erase.ts:95-123`)                   | oui (`gdpr-export/route.ts:109`)                  |
| `SubmissionReply` (`:618`)                       | **HTML + texte complets** (`:630-633`)                   | **non** ; `toEmail` = copie du cryptogramme de la fiche (`reply-actions.ts:130`) | **NON TRAITÉE** (aucune mention dans `rgpd-erase.ts`)           | **NON EXPORTÉE** (aucune mention dans `route.ts`) |
| `SubmissionInboundReply` (`:716`)                | objet + extrait ≤ 300 car. (`:711`, minimisation voulue) | extrait oui (`reponses-entrantes-apporteur.ts:381`)                              | suppression par empreinte (`rgpd-erase.ts:142-151`)             | oui (`route.ts:636`)                              |
| `EmailManuel` (`:19416`, `rgpd: dossier-client`) | source + HTML + texte (`:19434-19437`)                   | destinataire seul (`destinataireChiffre`) ; corps en clair                       | neutralisée (`rgpd-erase.ts:1450-1700`)                         | via `rgpd-dossier-client.ts`                      |
| `EmailLog` / `EmailLogContent` (`:827`, `:911`)  | copie HTML/texte, secrets masqués                        | non                                                                              | copie supprimée, journal pseudonymisé (`rgpd-erase.ts:633-660`) | oui                                               |
| `EmailZohoEnvoye` (`:670`)                       | objet + extrait ≤ 300 chiffré                            | extrait oui                                                                      | neutralisée (`rgpd-erase.ts:436-480`)                           | oui (`rgpd-dossier-client.ts:830`)                |

Le passage prospect → client existe déjà : `Client.statut @default(prospect)` (`schema.prisma:5442`), fiche créée seule
depuis la demande (`Submission.ficheClientId`, `:589`), montée en client à la signature d'un devis
(`devis-signe-fait-client.ts:2`, décision de Will du 2026-11-04). Le point (7) n'a **aucun besoin de donnée neuve**.

## 2. Pièges (classés par gravité)

**P1 🔴 (préexistant, à corriger AVANT d'étendre) : les réponses envoyées survivent à l'effacement art. 17.**
`eraseSubmissionsForEmail` fait un `updateMany` sur la fiche (`rgpd-erase.ts:103`) : la fiche n'est pas supprimée, donc la
cascade `SubmissionReply → Submission` (`schema.prisma:645`) ne joue pas. `body_html` / `body_text`, qui contiennent
« Bonjour Madame X » et tout l'échange, restent en clair. Ils ne sont pas non plus dans l'export art. 15. Seul le
geste « Corbeille → Supprimer définitivement » (`admin-submissions/actions.ts:218`, `.delete`) les fait partir.
Correctif : neutraliser (objet, HTML, texte, note interne → marque d'effacement ; garder date, statut, `providerMessageId`
comme preuve d'envoi, sur le modèle `EmailManuel`) par `submissionId IN (fiches de l'empreinte)`, **lues AVANT** que
`eraseSubmissionsForEmail` ne remette `contactEmailHash` à NULL (même piège que `rgpd-erase.ts:136-140`), et exporter.

**P2 🔴 : la « purge à 24 mois » n'existe plus.** Will a coupé toutes les purges le 2026-10-07
(`retention-purge-worker.ts:5-9`, liste `:44-52`) ; seules restent les candidatures, le baromètre et les connexions
apporteurs. Les commentaires du schéma sont **périmés** : « purgée 24 mois » (`schema.prisma:713`), « durée 12 mois »
(`:904`, voir le test `la-copie-des-e-mails-n-est-plus-purgee.spec.ts`). Ne rien promettre dans la notice :
`src/content/__tests__/une-duree-annoncee-a-sa-purge.spec.ts` refuse une durée annoncée sans purge réelle.
Durée à faire **décider par Will** (proposition, référentiel CNIL « gestion commerciale ») : prospect = 3 ans après le
dernier contact venant de la personne ; client = durée de la relation + 5 ans (prescription). D'ici là : conservation
sans limite automatique, effacement par geste, et le dire tel quel.

**P3 🔴 : le relevé Zoho actuel ignore Mme Richon.** Il ne rattache qu'aux fiches **apporteurs**
(`reponses-entrantes-apporteur.ts:218,225`, `estApporteur`). Une réponse à une demande de contact n'est relevée nulle
part. Et garder le **corps complet** renverse une minimisation écrite et voulue (`schema.prisma:711`) : c'est une
décision de Will, à porter dans la notice (« nous gardons vos réponses en entier dans votre dossier »).

**P4 🟠 : ne jamais chiffrer `body_html` / `body_text` en place.** Le worker envoie le corps **figé en base**
(`email-worker.ts:~1353`). Pendant la fenêtre app/worker, une app neuve qui y écrit du chiffré ferait partir
`enc:v1:…` chez la personne avec un worker ancien. Toute évolution passe par des **colonnes neuves**, lues d'abord
(worker), écrites ensuite (app), dans deux mises en ligne séparées.

**P5 🟠 : étiquette `rgpd:`.** `Submission`, `SubmissionReply`, `SubmissionInboundReply`, `EmailLog` n'en portent pas :
ils sont exemptés **par la date de leur migration** (`tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts:18-21,74-78`).
Toute table **neuve** doit porter `/// rgpd: dossier-client` et être mentionnée par `rgpd-dossier-client.ts` (export)
ET `rgpd-erase.ts` (effacement), sinon la garde rougit. Ajouter l'étiquette aux anciennes est souhaitable mais
oblige à les traiter (P1) : ne pas l'ajouter « pour faire joli ».

**P6 🟠 : effacement puis relevé.** Le relevé tourne toutes les 15 min : un message reçu APRÈS un effacement ferait
renaître la personne. Le relevé doit relire la mise à l'écart (même marque que le worker d'envoi,
`email-worker.ecarte-effacement.spec.ts:3-6`) et ne rien garder pour une adresse écartée.

**P7 🟡 : Telegram.** Pas d'objet ni de raison sociale : pour un particulier, `raisonSociale = "Prénom Nom"`
(`schema.prisma:5384`), et un objet contient souvent un nom. Message admissible : « Nouvelle réponse reçue · fiche
AXI-CLI-NNN » + lien console. Pas d'empreinte non plus (elle sert d'identifiant).

**P8 🟡 : le mot « markdown »** est écrit à l'écran (`ReplyComposer.tsx:317`). Pur affichage, aucune donnée : le champ
`bodyMarkdown` (`reply-actions.ts:54`) et `EmailManuel.corpsSource` peuvent garder leur nom interne.

## 3. Proposition de stockage

**Envoyés : ne pas créer de table.** Écrire les nouvelles réponses dans `EmailManuel` avec `entiteType = 'Client'`,
`clientId = Submission.ficheClientId` (valeurs déjà admises par le CHECK, `schema.prisma:19420`). On hérite de son
idempotence, de son `Message-ID` (fil), de sa neutralisation art. 17 et de son export. `SubmissionReply` reste lu
pour l'historique ancien (lecture seule), après correction P1. Si la fiche n'existe pas (`ficheClientId` NULL), la
créer d'abord par `fiche-demande.ts` ; **ne pas élargir le CHECK** (supprimer puis reposer une contrainte = audit Opus).

**Reçus : une table neuve** `EmailRecu` (`emails_recus`), `/// rgpd: dossier-client`, toutes colonnes ajoutées :
`id uuid`, `zoho_message_id varchar(64) UNIQUE` (idempotence), `internet_message_id`, `in_reply_to`, `references_entete`
(rattachement au fil via `EmailManuel.messageId`), `client_id uuid NULL` (FK `RESTRICT`, jamais `CASCADE`, comme
`EmailManuel`), `submission_id uuid NULL`, `expediteur_hash varchar(64)` (`hashEmailForLookup`),
`expediteur_chiffre text`, `objet_chiffre text`, `corps_texte_chiffre text` (`encryptPii`, texte seul, citations
retirées, plafond 100 Ko avant chiffrement ; **pas de HTML** : volume et injection), `noms_pieces_jointes text[]`
(noms seulement en V1), `auto boolean`, `recu_le timestamptz`, `efface_le timestamptz NULL`, `cree_le`.
Index `(client_id, recu_le desc)`, `(expediteur_hash)`. Pourquoi pas `SubmissionInboundReply` : `submission_id NOT NULL`
(passer en NULL change le contrat lu par l'ancien worker) et sa minimisation est documentée comme volontaire.
Pourquoi l'objet chiffré : contrairement aux autres tables, la ligne porte tout l'échange ; le chiffrer coûte peu.

**Art. 15** : déchiffrer dans l'export, avec `avertissements` si illisible (motif `rgpd-dossier-client.ts:445-460`).
**Art. 17** : **supprimer** les lignes reçues (même raisonnement que `rgpd-erase.ts:131-134` : le message vit dans Zoho)
par `expediteur_hash` ET par `client_id` des fiches de la personne ; neutraliser les envoyés.
**Clé** : `PII_ENCRYPTION_KEY` doit être présente sur le **worker** (il chiffre au relevé) ; sans clé, `encryptPii`
écrit en clair en dev (`pii-crypto.ts:185`) : vérifier qu'en prod elle **lève** (`:86`) et que le relevé ne marque
pas le message comme traité dans ce cas.

## 4. Migration sûre (deux conteneurs, deux sens : AGENTS.md « DEUX conteneurs » et « D8b »)

1. **Mise en ligne A** : migration `CREATE TABLE emails_recus` seule (aucun `DROP`, aucun `ALTER` sur l'existant),
   test `*-migration-additive.spec.ts` sur le modèle de `emails-zoho-envoyes-migration-additive.spec.ts`. Aucun code ne
   l'écrit encore. Lecteurs côté app tolérants à la table absente (motif `rgpd-dossier-client.ts:660`).
2. **Vérifier que la migration est passée** : l'entrypoint migre en best-effort et démarre quand même
   (`docker-entrypoint.sh:50`) ; `prisma migrate status` sur le conteneur app (AGENTS.md).
3. **Mise en ligne B** : worker qui relève et écrit (`P2021` table absente ⇒ ne rien marquer, réessayer au passage
   suivant ; l'unicité `zoho_message_id` rend le rejeu sûr), effacement et export (dans la **même** PR que l'écriture).
4. **Mise en ligne C** : app (fil, fiche, composeur, Telegram). Correctif P1 indépendant, à livrer en premier.
5. **Mme Richon** : aucune reprise manuelle en base. Ses réponses arriveront par le relevé une fois B en ligne ; un
   relevé rétroactif borné (depuis sa demande d'aujourd'hui) est possible par l'idempotence, à décider par Will.

## 5. Ce qui exige un auditeur Opus (`seo-relecteur` n'est pas le bon rôle : un relecteur Opus dédié)

- la migration SQL et son test additif ; toute retouche de CHECK ou de `NOT NULL` ;
- les modifications de `rgpd-erase.ts` et `gdpr-export/route.ts` (P1 et nouvelle table), avec tests de
  comportement (une personne effacée n'a plus aucun corps lisible ; l'export rend tout et rien d'autre) ;
- le relevé du worker (contrat app↔worker, chiffrement, mise à l'écart P6, idempotence) ;
- le texte de la notice et la durée de conservation (décision Will requise, P2/P3) ;
- le message Telegram (absence de donnée personnelle, P7).
