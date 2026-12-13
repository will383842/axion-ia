# Conception : e-mails envoyés à la main depuis Zoho dans l'historique des fiches

> Plan d'exécution pour un développeur (Sonnet). Rédigé le 03/12/2026 à partir d'une
> lecture du dépôt (`main` @ `b92d514c`). **Aucun code produit n'est modifié par cette PR.**
>
> Décision de Will (03/12/2026) : un e-mail que Will écrit **à la main** dans la boîte Zoho
> `contact@axion-ia.com` (ou un de ses alias) à une personne que le site connaît doit
> apparaître **tout seul** dans l'« Historique des e-mails » de sa fiche.
>
> Cas réel : un e-mail envoyé depuis Zoho le 03/12/2026 à une apportrice n'apparaît pas sur
> sa fiche.

---

## 0. Résumé en cinq lignes

1. On **réutilise le client Zoho Mail existant** (`src/server/zoho-mail/client.ts`, lecture
   seule, mêmes jetons, **mêmes portées OAuth**) en lui apprenant à lire le dossier
   **« Envoyés »** en plus de la boîte de réception.
2. Un **passage BullMQ toutes les 15 minutes** (dans le worker, file `apporteur-crons`) relit
   les envoyés depuis un curseur, ne garde que les destinataires **connus du site**, et les
   enregistre dans une **table neuve** `emails_zoho_envoyes`. **Pas dans `EmailLog`.**
3. L'historique des fiches (`lireEmailsAdressesA`) **fusionne** ces lignes avec celles du
   journal, et l'écran les marque **« envoyé à la main (Zoho) »**, avec « Ouvrir dans Zoho »
   à la place de « Voir la copie exacte ».
4. **Interrupteur `ZOHO_ENVOYES_SYNC=true`**, sur le worker seulement, **éteint par défaut**.
5. Premier passage : **rattrapage de 30 jours** (l'e-mail du 03/12 apparaît).

---

## 1. Ce qui existe déjà (lu dans le dépôt)

| Élément                                                                                                                                                                                            | Où                                                                                                                                                                     | Ce qu'on en garde                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Client Zoho Mail **lecture seule** (OAuth « Self Client », jeton de rafraîchissement, découverte du compte et de la boîte, pagination bornée par la date, identifiants géants préservés, en-têtes) | `src/server/zoho-mail/client.ts`                                                                                                                                       | **Tout.** On ajoute une méthode, on ne change pas les existantes.        |
| Garde « le client ne fait que lire »                                                                                                                                                               | `src/server/zoho-mail/__tests__/le-client-zoho-ne-fait-que-lire.spec.ts`                                                                                               | Doit rester verte ; on l'étend.                                          |
| Variables `ZOHO_MAIL_CLIENT_ID`, `ZOHO_MAIL_CLIENT_SECRET`, `ZOHO_MAIL_REFRESH_TOKEN`, `ZOHO_MAIL_ACCOUNT_ID`, `ZOHO_MAIL_DC`                                                                      | `src/env.ts` (~l. 329-351), déjà posées sur le **worker**                                                                                                              | Réutilisées telles quelles.                                              |
| Portées OAuth déjà accordées : `ZohoMail.messages.READ`, `ZohoMail.folders.READ`, `ZohoMail.accounts.READ`                                                                                         | commentaire `src/env.ts` et en-tête du client                                                                                                                          | **Suffisent** pour lire le dossier « Envoyés » : aucune nouvelle portée. |
| Relevé des réponses entrantes (modèle à copier : curseur dans `settings`, chevauchement 2 h, idempotence par `zohoMessageId` unique, table absente = rien, Zoho injoignable = curseur intact)      | `src/features/commercial-application/reponses-entrantes-apporteur.ts`                                                                                                  | **Patron à recopier**, pas à modifier.                                   |
| Fonctions utilitaires : `objetEnregistre`, `extraitCourt`, `estReponseAutomatique`, `estTableAbsente`, `lienZoho`, `normaliserEntetes`                                                             | `src/lib/commercial-application/reponse-entrante.ts`                                                                                                                   | Réutilisées. ⚠️ `lienZoho` code en dur le dossier `inbox` (voir §4.6).   |
| Empreinte d'adresse `hashEmailForLookup`                                                                                                                                                           | `src/lib/security/email-hash.ts`                                                                                                                                       | Clé de rapprochement.                                                    |
| Planification des tâches périodiques                                                                                                                                                               | `bootRepeatableJobs()` dans `src/server/queue/queues.ts` (~l. 1836, programme `apporteur-crons`), appelée **uniquement** par le worker (`src/server/queue/worker.ts`)  | On ajoute une entrée.                                                    |
| Aiguillage du worker                                                                                                                                                                               | `src/server/queue/workers/apporteur-crons-worker.ts` (`NOMS_PAR_TYPE`, `processJob`)                                                                                   | On ajoute un nom et une branche.                                         |
| Lecture de l'historique par adresse                                                                                                                                                                | `src/features/admin-emails/emails-de-la-personne.ts` (`lireEmailsAdressesA`, `peutVoirEmailsDesFiches`)                                                                | On y fusionne la nouvelle source.                                        |
| Fiche apporteur                                                                                                                                                                                    | `src/features/apporteurs-reseau/requetes-console.ts` (`lireHistoriqueEmailsApporteurDetail`) → `lireEmailsAdressesA`                                                   | Rien à changer : elle hérite de la fusion.                               |
| Tableau partagé                                                                                                                                                                                    | `src/components/admin/emails/EmailsEnvoyesDeLaFiche.tsx` (utilisé par `HistoriqueEmails.tsx` apporteur, fiche contact, fiche personne, fiche candidature, entreprises) | On y ajoute le marquage.                                                 |

**Envois du site : pas de doublon à craindre en temps normal.** En production, le site envoie
par **ZeptoMail** (`smtp.zeptomail.eu`, cf. en-tête de `src/lib/email/client.ts`), pas par la
boîte Zoho Mail : ses e-mails ne tombent **pas** dans le dossier « Envoyés » de Zoho. Le
composeur de la console (`EmailManuel`) passe aussi par le relais. Une garde anti-doublon par
`Message-ID` est quand même prévue (§4.3, étape 5), au cas où un réglage changerait.

---

## 2. Choix : table à part, pas `EmailLog`

**Décision : une table neuve `emails_zoho_envoyes`.** On n'écrit **jamais** dans `email_logs`.

Pourquoi :

- `EmailLog` est lu par **~85 fichiers** de production. Parmi eux, des lectures **sans filtre
  de gabarit** qui compteraient un e-mail manuel :
  - santé de la chaîne d'envoi (`src/server/email/health.ts` : compteurs d'échecs et d'envois
    bloqués) ;
  - compteurs par gabarit et statistiques du journal (`src/server/email/compteurs-gabarits.ts`,
    `src/features/admin-emails/query.ts` : `count` / `groupBy`) ;
  - **plafonds et coupe-circuit** du guide IA (`src/server/guide-ia/envoi.ts`,
    `coupe-circuit.ts`, `sentinelle.ts`) ;
  - gardes anti-doublon par `jobId` (`commissions.ts`, `suivi-mission.ts`, etc.) ;
  - RGPD (`retrait-personne.ts`, `suppression-manuelle.ts`, `rgpd-erase.ts`).
- Vérifier que **chacun** ignore un gabarit `zoho-manuel` coûte plus cher et reste fragile : le
  prochain lecteur ajouté l'oubliera. Une table à part rend la règle **structurelle** : aucun
  plafond, aucune relance, aucune statistique d'envoi ne peut voir ces lignes, puisqu'aucun ne
  lit cette table.
- `EmailLog.recipient` est en **clair** ; la nouvelle table ne garde que l'**empreinte** du
  destinataire (minimisation RGPD).
- Le journal global « E-mails envoyés » (`/emails-envoyes`) n'affichera pas ces lignes : c'est
  **voulu** dans ce lot (journal = ce que le site a envoyé). À rouvrir plus tard si Will le
  demande.

---

## 3. Schéma et migration (additive seulement)

### 3.1 Modèle Prisma — à ajouter dans `prisma/schema.prisma`

Le placer près de `SubmissionInboundReply` (même famille).

```prisma
/// E-mail écrit À LA MAIN dans la boîte Zoho Mail (dossier « Envoyés ») à une personne connue du
/// site (2026-12). Une ligne par (message Zoho, destinataire connu). Relevé par le worker
/// (`features/admin-emails/zoho-envoyes/passage.ts`), lu par l'historique des fiches.
/// N'est JAMAIS lu par les plafonds, relances, statistiques ni la santé d'envoi : c'est la
/// raison d'être de cette table à part (ne pas fusionner dans `EmailLog`).
/// rgpd: dossier-client
model EmailZohoEnvoye {
  id                String    @id @default(uuid()) @db.Uuid
  /// Identifiant du message DANS Zoho — clé d'idempotence, avec `destinataireHash`.
  zohoMessageId     String    @map("zoho_message_id") @db.VarChar(64)
  zohoFolderId      String?   @map("zoho_folder_id") @db.VarChar(64)
  zohoAccountId     String?   @map("zoho_account_id") @db.VarChar(64)
  /// `hashEmailForLookup` du destinataire. Jamais l'adresse en clair.
  destinataireHash  String    @map("destinataire_hash") @db.VarChar(64)
  /// `to` ou `cc` (la liste Zoho ne donne pas les copies cachées).
  champ             String    @default("to") @db.VarChar(4)
  /// Adresse d'Axion qui a envoyé (contact@ ou un alias) — boîte de l'entreprise.
  expediteur        String    @db.VarChar(320)
  /// Heure d'envoi donnée par Zoho.
  envoyeLe          DateTime  @map("envoye_le") @db.Timestamptz(3)
  /// Objet, ≤ 500 caractères (`objetEnregistre`).
  objet             String    @db.VarChar(500)
  /// Extrait du résumé Zoho (≤ 300 caractères, `extraitCourt`), chiffré par `encryptPii`.
  extraitChiffre    String?   @map("extrait_chiffre") @db.Text
  /// En-tête `Message-ID`, s'il a été lu.
  internetMessageId String?   @map("internet_message_id") @db.VarChar(500)
  /// Effacement RGPD : la ligne est NEUTRALISÉE (objet et extrait vidés), jamais supprimée.
  effaceLe          DateTime? @map("efface_le") @db.Timestamptz(3)
  creeLe            DateTime  @default(now()) @map("cree_le") @db.Timestamptz(3)

  @@unique([zohoMessageId, destinataireHash], map: "emails_zoho_envoyes_message_destinataire_key")
  @@index([destinataireHash, envoyeLe(sort: Desc)], map: "emails_zoho_envoyes_destinataire_idx")
  @@map("emails_zoho_envoyes")
}
```

Pas de clé étrangère vers une fiche : le rattachement se fait **par empreinte**, comme
l'historique se lit **par adresse**. Une personne présente dans trois fiches (candidature,
apporteur, contact CRM) voit la ligne sur les trois.

### 3.2 Migration — `prisma/migrations/20261204090000_emails_zoho_envoyes/migration.sql`

(Prendre un horodatage postérieur à la dernière migration de `main` au moment du travail.)

```sql
-- E-mails écrits à la main dans Zoho Mail, relevés dans le dossier « Envoyés » (2026-12).
-- Migration ADDITIVE : une table neuve, aucune colonne existante touchée.
CREATE TABLE "emails_zoho_envoyes" (
    "id"                  UUID         NOT NULL DEFAULT gen_random_uuid(),
    "zoho_message_id"     VARCHAR(64)  NOT NULL,
    "zoho_folder_id"      VARCHAR(64),
    "zoho_account_id"     VARCHAR(64),
    "destinataire_hash"   VARCHAR(64)  NOT NULL,
    "champ"               VARCHAR(4)   NOT NULL DEFAULT 'to',
    "expediteur"          VARCHAR(320) NOT NULL,
    "envoye_le"           TIMESTAMPTZ(3) NOT NULL,
    "objet"               VARCHAR(500) NOT NULL,
    "extrait_chiffre"     TEXT,
    "internet_message_id" VARCHAR(500),
    "efface_le"           TIMESTAMPTZ(3),
    "cree_le"             TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "emails_zoho_envoyes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "emails_zoho_envoyes_champ_check" CHECK ("champ" IN ('to', 'cc')),
    CONSTRAINT "emails_zoho_envoyes_hash_check" CHECK ("destinataire_hash" ~ '^[0-9a-f]{64}$')
);

CREATE UNIQUE INDEX "emails_zoho_envoyes_message_destinataire_key"
    ON "emails_zoho_envoyes" ("zoho_message_id", "destinataire_hash");

CREATE INDEX "emails_zoho_envoyes_destinataire_idx"
    ON "emails_zoho_envoyes" ("destinataire_hash", "envoye_le" DESC);
```

⚠️ Vérifier que `hashEmailForLookup` rend bien de l'hexadécimal minuscule sur 64 caractères
(sinon retirer la contrainte `hash_check`) : lire `src/lib/security/email-hash.ts` avant.
Vérifier aussi, dans une migration récente, si le dépôt utilise `gen_random_uuid()` ou laisse
Prisma générer l'UUID côté client ; s'aligner.

Après modification du schéma : `pnpm prisma:generate`, puis `pnpm prisma migrate diff` (ou
l'équivalent utilisé par le dépôt) pour confirmer que la migration SQL et le schéma
concordent.

---

## 4. Fichiers à créer / modifier

### 4.1 Client Zoho — `src/server/zoho-mail/client.ts` (modifier)

1. Ajouter à `MessageZoho` deux champs **facultatifs** : `toAddress?: string` et
   `ccAddress?: string` (lus dans la ligne de la liste Zoho : `toAddress`, `ccAddress`).
   L'existant (`listerMessagesRecus`) n'en a pas besoin et ne change pas de comportement.
2. Généraliser la recherche de dossier : `idDossier(type: "inbox" | "sent")` (cache par type),
   `folderType` comparé en minuscules (`"inbox"`, `"sent"`). `idBoiteDeReception()` devient
   un appel à `idDossier("inbox")`.
3. Ajouter `listerMessagesEnvoyes(depuis: Date): Promise<ResultatListe>`, qui fait la même
   boucle que `listerMessagesRecus` sur le dossier `sent`. Factoriser la boucle dans une
   fonction interne `listerDossier(folderId, depuis)` plutôt que de la copier. Date d'un
   message envoyé : `sentDateInGMT` si présent, sinon `receivedTime` (Zoho remplit les deux
   pour un envoyé ; vérifier sur une vraie réponse en recette et le noter en commentaire).
4. Exposer `idCompte` dans le résultat (`compte` utile pour `zohoAccountId`) — ou l'ajouter
   à chaque `MessageZoho` (`accountId`).
5. **Toujours GET seulement.** Pas de route vers le corps complet ni les pièces jointes.

### 4.2 Analyse des destinataires — `src/lib/zoho-mail/destinataires.ts` (créer, fonction pure)

`extraireDestinataires(toAddress, ccAddress): Array<{ adresse: string; champ: "to" | "cc" }>`

- Zoho rend des chaînes du type `"Nom" &lt;a@b.fr&gt;, c@d.fr` (entités HTML possibles) :
  décoder `&lt;` `&gt;` `&quot;` `&amp;`, couper sur `,` et `;`, extraire l'adresse entre
  `<…>` sinon le jeton entier, `trim().toLowerCase()`, garder seulement ce qui ressemble à une
  adresse (`x@y.z`), dédoublonner (`to` l'emporte sur `cc`).
- Retirer les adresses **internes d'Axion** (domaine `axion-ia.com` entier, et
  `ADRESSE_INTERNE_PAR_DEFAUT` de `src/lib/destinataires-internes.ts`) : un e-mail de Will à
  lui-même ne va sur aucune fiche.

### 4.3 Le passage — `src/features/admin-emails/zoho-envoyes/passage.ts` (créer)

Recopier la structure de `reponses-entrantes-apporteur.ts`. **Tourne dans le worker** : ni
`server-only`, ni `@/env`, ni Sentry Next ; `process.env` lu directement.

```ts
export const CLE_CURSEUR = "zoho.envoyes.curseur"; // table `settings`
export const CHEVAUCHEMENT_MS = 2 * 60 * 60 * 1000; // 2 h
export const RATTRAPAGE_INITIAL_MS = 30 * 24 * 60 * 60 * 1000; // 30 jours
export function interrupteurAllume(env = process.env): boolean; // env.ZOHO_ENVOYES_SYNC?.trim() === "true"
export async function passerEnvoyesZoho(deps?: {
  client?: ClientZohoMail;
  maintenant?: Date;
}): Promise<CompteRenduEnvoyes>;
```

Déroulé d'un passage :

1. **Arrêts sans lever** (chacun rend `{ suspendu: "<motif>" }`) :
   - `ZOHO_ENVOYES_SYNC` ≠ `"true"` → rien, **aucun appel réseau**, dit une fois par processus ;
   - `DATABASE_URL` contient `stub.invalid` → rien ;
   - `lireConfigZohoMail()` rend `null` → rien, dit une fois.
2. `depuis = curseur ? curseur − 2 h : maintenant − 30 jours`.
3. `client.listerMessagesEnvoyes(depuis)`. Erreur Zoho → compte rendu `erreurs: 1`, **curseur
   intact**, retour.
4. Pour chaque message : `extraireDestinataires`. Calculer l'empreinte de chaque adresse.
   Une **seule** requête de rapprochement pour tout le lot (voir §4.4). Ne garder que les
   paires (message, destinataire) dont l'empreinte est **connue**. **Personne inconnue : rien
   n'est écrit, aucun en-tête n'est lu.**
5. Pour les messages gardés seulement : `client.lireEntetes(folderId, messageId)` puis :
   - `estReponseAutomatique(...)` vrai (répondeur d'absence Zoho, accusé) → ignoré ;
   - `Message-ID` présent dans `EmailManuel.messageId` ou `EmailLog.providerMessageId` →
     ignoré (déjà dans l'historique par le site ; **lecture seule** de ces tables) ;
   - échec de lecture des en-têtes → on enregistre quand même, sans `internetMessageId`.
6. Écriture : `prisma.emailZohoEnvoye.createMany({ data, skipDuplicates: true })` (la
   contrainte unique fait l'idempotence ; le chevauchement de 2 h est donc gratuit). Objet par
   `objetEnregistre`, extrait par `extraitCourt` puis `encryptPii`.
7. `estTableAbsente(e)` (code `P2021`, fenêtre où le worker tourne avant la migration de
   l'app) → rien, **curseur intact**.
8. Curseur avancé à `maintenant` **seulement** si le passage est sans erreur. Si
   `complet === false` (plafond de 10 pages × 200 messages atteint), on enregistre ce qu'on a,
   on avance quand même et on le dit une fois (2 000 envoyés manuels en 30 jours est hors
   d'échelle pour cette boîte).
9. Journal : un seul `console.warn` de comptage, **sans adresse, sans objet, sans extrait**
   (ex. `[zoho-envoyes] 3 e-mail(s) manuel(s) rattaché(s) sur 41 lu(s)`). Les erreurs passent
   par `erreurNeutre` / `nomErreurNeutre` (`src/features/apporteurs-reseau/nom-erreur-neutre.ts`)
   avant `captureWorkerError` : jamais de message brut Zoho dans Sentry.

**Interdits, verrouillés par test (§6)** : ce module n'écrit dans **aucune** autre table que
`emails_zoho_envoyes` et `settings` ; il n'importe ni `queues.ts`, ni `enfileur-email`, ni
`relances-*`, ni rien qui enfile un e-mail ou annule une relance. Contrairement au relevé des
réponses entrantes, **il n'arrête aucune relance** : la demande est d'afficher, pas d'agir.

### 4.4 Rapprochement « personne connue » — `src/features/admin-emails/zoho-envoyes/personnes-connues.ts` (créer)

`empreintesConnues(empreintes: string[]): Promise<Set<string>>` — rend le sous-ensemble des
empreintes qui correspondent à une personne connue. Une requête par source, en parallèle,
`where: { <colonne>: { in: empreintes } }`, `select` de la seule colonne d'empreinte :

| Source                                             | Colonne                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Submission` (contacts, candidatures commerciales) | `contactEmailHash`                                                                                      |
| `ApporteurReseau`                                  | `emailHash`                                                                                             |
| `ClientContactAdresse` (contacts CRM / clients)    | `emailHash`                                                                                             |
| `JobApplication` (candidats)                       | `emailHash`                                                                                             |
| `Trainer` (formateurs)                             | `emailHash`                                                                                             |
| `PresentationEntreprise` (personne présentée)      | `personneEmailHash`                                                                                     |
| `Client.contactEmail` (en clair, `citext`)         | comparer les **adresses** en minuscules, pas les empreintes : passer aussi la table adresse → empreinte |

Exclure les lignes supprimées / effacées quand la source a un drapeau (ex. `deletedAt`,
marqueur `erased:`) : lire chaque modèle avant d'écrire le `where`. Une source dont la table
manque (`P2021`) est sautée, pas fatale.

### 4.5 Lecture pour les fiches — `src/features/admin-emails/emails-de-la-personne.ts` (modifier)

1. Étendre `EmailDeLaFiche` :
   ```ts
   /** `site` (journal EmailLog, défaut) ou `zoho-manuel` (écrit à la main dans Zoho). */
   origine?: "site" | "zoho-manuel";
   /** Lien « Ouvrir dans Zoho » (lignes `zoho-manuel` seulement). */
   lienZoho?: string | null;
   ```
2. Créer `lireEnvoisZohoAdressesA(adresses, limite)` (même fichier ou voisin) :
   - empreinte de chaque adresse normalisée, table `empreinte → adresse` ;
   - `prisma.emailZohoEnvoye.findMany({ where: { destinataireHash: { in } }, orderBy: [{ envoyeLe: "desc" }, { id: "desc" }], take: limite + 1 })` ;
   - mapping : `id: "zoho:" + id` (évite toute collision de clé React et tout lien vers
     `/emails-envoyes/<id>`), `template: "zoho-manuel"`, `objet` (ou `null` si `effaceLe`),
     `destinataire` = l'adresse **de la fiche** qui a cette empreinte, `status: "sent"`,
     `date: envoyeLe`, `piecesJointes: []`, `error: null`, `jobId: null`, `entityType: null`,
     `origine: "zoho-manuel"`, `lienZoho` (§4.6, `ZOHO_MAIL_DC` lu par `@/env` côté app, défaut
     `eu`) ;
   - `estTableAbsente` → liste vide (jamais d'erreur à l'écran pour ça).
3. Dans `lireEmailsAdressesA` : lancer les deux lectures en parallèle, **fusionner**, trier par
   date décroissante, couper à `limite`, `tronque` = l'une des deux sources a dépassé **ou** la
   fusion dépasse. Mettre `origine: "site"` sur les lignes du journal.
4. Option `inclureEnvoisZoho?: boolean` (défaut **`true`**) pour qu'un appelant puisse
   l'éteindre. Avant de laisser le défaut, **vérifier que chaque appelant** de
   `lireEmailsAdressesA` (liste au §1 : `requetes-console.ts`, `SubmissionDetailContent.tsx`,
   `contacts/personne/[empreinte]/page.tsx`, `emails-envoyes-candidature.ts`,
   `emails-des-entites.ts`) est **déjà** derrière `peutVoirEmailsDesFiches(role)`. Si un
   appelant ne l'est pas, lui passer `inclureEnvoisZoho: false` et le signaler dans la PR.

### 4.6 Lien Zoho — `src/lib/commercial-application/reponse-entrante.ts` (modifier, additif)

Ajouter un paramètre facultatif sans casser les appelants :
`lienZoho(dc, zohoMessageId, dossier: "inbox" | "sent" = "inbox")` → `…/zm/#mail/folder/${dossier}/p/…`.

### 4.7 Affichage — `src/components/admin/emails/EmailsEnvoyesDeLaFiche.tsx` (modifier)

Pour une ligne `origine === "zoho-manuel"` :

- colonne Objet : l'objet, puis un badge **« envoyé à la main (Zoho) »** (même style que le
  badge « automatique ») ; ne pas afficher la ligne grise `e.template` ;
- colonne Statut : « Envoyé » (le libellé existant de `sent` convient) ;
- colonne Rattaché à : « — » ;
- colonne Copie : lien **« Ouvrir dans Zoho »** (`target="_blank" rel="noopener noreferrer"`),
  **jamais** « Voir la copie exacte » (il n'y a pas de copie dans le journal) ;
- si l'objet est vide (ligne effacée RGPD) : « (effacé) ».

`HistoriqueEmails.tsx` (apporteur) n'a rien à changer : il délègue au tableau. Vérifier que
`libelleGabaritApporteur("zoho-manuel")` ne lève pas (repli sur le nom brut).

### 4.8 Worker et planification

- `src/server/queue/types.ts` : ajouter `| "emails-zoho-envoyes"` à `ApporteurCronJobType`
  (avec un commentaire daté).
- `src/server/queue/workers/apporteur-crons-worker.ts` :
  - ajouter `"emails-zoho-envoyes": true` à `NOMS_PAR_TYPE` ;
  - ⚠️ **ajouter la branche `if (est("emails-zoho-envoyes")) { await passerEnvoyesZoho(); return; }`
    AVANT le calcul de `type`** : sinon un nom connu mais non traité retombe sur
    `relance-invitation` (repli du ternaire). Import **paresseux** comme les voisins ;
  - fonction `passerEnvoyes()` qui journalise le compte rendu (sans donnée personnelle).
- `src/server/queue/queues.ts` :
  - `export const PATTERN_EMAILS_ZOHO_ENVOYES = "4,19,34,49 * * * *";` (toutes les 15 min,
    décalé de :00 — relevé des apporteurs — et de :07 — relevé des candidats — : jamais deux
    lectures de la même boîte à la même minute) ;
  - ajouter l'entrée au `programme` d'`apporteur-crons` :
    `{ type: "emails-zoho-envoyes", pattern: PATTERN_EMAILS_ZOHO_ENVOYES, jobId: "apporteur-emails-zoho-envoyes-cron" }`.
  - La charge reste `{ type, tick }` : **aucune donnée** d'un e-mail dans Redis.
- L'entrée est posée **même interrupteur éteint** : le passage se tait alors sans appel réseau.
  C'est plus simple et plus sûr que de conditionner la planification.

### 4.9 Variables d'environnement — `src/env.ts` (modifier, additif)

Sous le bloc Zoho Mail existant :

```ts
// 2026-12 — relevé du dossier « Envoyés » de Zoho Mail : les e-mails écrits à la main
// à une personne connue apparaissent dans l'historique de sa fiche. Lue par `process.env`
// dans le WORKER seulement. Éteinte par défaut : « true » pour allumer.
ZOHO_ENVOYES_SYNC: z.enum(["true", "false"]).optional(),
```

- la ligne correspondante dans `runtimeEnv`. Facultative : rien n'est exigé au build ni au
  démarrage. Mettre à jour `.env.example` s'il liste les variables Zoho.

### 4.10 RGPD — modules à toucher

- **Export art. 15** : `src/lib/rgpd-dossier-client.ts` (appelé par
  `src/app/api/gdpr-export/route.ts`) : lire les lignes par `destinataireHash` de la personne,
  rendre `envoyeLe`, `expediteur`, `objet`, extrait **déchiffré**. Cela satisfait la garde
  `tests/unit/ci/les-tables-du-dossier-client-suivent-la-personne.spec.ts`.
- **Effacement** : `src/lib/rgpd-erase.ts` : **neutraliser, jamais supprimer** (règle S8) —
  `updateMany({ where: { destinataireHash }, data: { objet: "", extraitChiffre: null, internetMessageId: null, effaceLe: now } })`.
  Le passage ne recrée rien ensuite (clé unique déjà présente → `skipDuplicates`).
- **Notices** : `src/content/subprocessors.ts` (entrée Zoho, FR et EN) et `src/content/legal.ts`
  disent aujourd'hui que la boîte n'est lue que pour **reconnaître les réponses**. Ajouter :
  « et, dans le dossier des messages envoyés, les e-mails écrits à la main à une personne déjà
  connue, pour les ranger dans son historique (date, objet, court extrait ; jamais les pièces
  jointes) ». Mettre à jour les tests de vérité des notices (`src/content/__tests__/la-notice-dit-vrai-*.spec.ts`,
  `sous-traitants-serveur.spec.ts`) en conséquence.

---

## 5. Sécurité et données

- **Stocké** : date, adresse d'expédition d'Axion, **empreinte** du destinataire, `to`/`cc`,
  objet (≤ 500), extrait chiffré (≤ 300), identifiants Zoho. **Jamais** : corps complet,
  pièces jointes, adresse du destinataire en clair, nom du destinataire.
- **Jamais dans les journaux ni Sentry** : adresse, objet, extrait, réponse brute de Zoho.
- **Jetons** : uniquement les variables existantes, posées dans Coolify. Rien dans le dépôt.
- **Affichage** réservé aux administrateurs, par la règle existante
  `peutVoirEmailsDesFiches(role)` (`admin`, `super_admin`).
- **Lecture seule côté Zoho** : le client ne fait que des `GET` ; la garde existante le vérifie.
- **Aucune suppression** dans la table (S8) : pas de `delete`/`deleteMany` dans le code.

---

## 6. Tests à écrire

Tous avec Vitest, `fetch` doublé, aucun appel réseau. Noms de fichiers en français, comme le
dépôt.

### 6.1 Client — étendre `src/server/zoho-mail/__tests__/le-client-zoho-ne-fait-que-lire.spec.ts`

- 🔴 `listerMessagesEnvoyes` trouve le dossier `folderType: "Sent"` (casse indifférente), lit
  `toAddress` / `ccAddress`, s'arrête à la date demandée, pagine.
- Tous les appels faits par le client sont des `GET` (sauf le `POST` du jeton, déjà admis).
- `listerMessagesRecus` inchangé (non-régression : lit toujours `inbox`).

### 6.2 Analyse des destinataires — `src/lib/zoho-mail/__tests__/destinataires.spec.ts`

- entités HTML, noms entre guillemets, séparateurs `,` et `;`, majuscules, doublons, `to`
  prioritaire sur `cc`, adresses internes `@axion-ia.com` retirées, chaîne vide → `[]`.

### 6.3 Passage — `src/features/admin-emails/zoho-envoyes/__tests__/`

- `un-envoi-manuel-arrive-sur-la-fiche.spec.ts` : message vers une adresse connue → une ligne,
  bons champs, extrait chiffré, objet tronqué à 500.
- 🔴 `idempotence.spec.ts` : deux passages sur les mêmes messages → **une** ligne ; le
  chevauchement de 2 h ne double rien ; `createMany` appelé avec `skipDuplicates: true`. Un test
  d'**intégration** (`vitest.integration.config.ts`, vraie base) vérifie la contrainte unique.
- 🔴 `personne-inconnue-ignoree.spec.ts` : destinataire inconnu → **zéro** écriture et **zéro**
  appel `lireEntetes`. Message à deux destinataires dont un seul connu → une seule ligne.
- `auto-et-doublons.spec.ts` : réponse automatique ignorée ; `Message-ID` déjà présent dans
  `EmailManuel` ou `EmailLog.providerMessageId` → ignoré.
- `arrets.spec.ts` : interrupteur absent / `"false"` → aucun `fetch` ; `stub.invalid` → aucun
  `fetch` ; config absente → aucun `fetch` ; table absente (`P2021`) → curseur intact ; Zoho en
  erreur → curseur intact, pas de levée.
- `rattrapage.spec.ts` : sans curseur, `depuis = maintenant − 30 jours` ; avec curseur,
  `curseur − 2 h` ; curseur avancé seulement sans erreur.
- 🔴 `aucun-effet-sur-les-envois.spec.ts` (garde statique + comportement) :
  - le passage n'appelle **jamais** `emailLog.create*/update*/delete*`, ni `emailManuel.create*/update*`,
    ni aucune file BullMQ, ni `annulerRelances*` (prisma doublé : ces méthodes lèvent si appelées) ;
  - garde de texte : aucun fichier sous `src/` hors de la liste blanche (passage, lecture des
    fiches, RGPD) ne mentionne `emailZohoEnvoye` — donc aucun plafond, relance, statistique ou
    santé d'envoi ne peut le lire ;
  - le module n'importe ni `@/server/queue/queues`, ni `enfileur-email`, ni `relances-`.
- `rien-de-personnel-dans-les-journaux.spec.ts` : `console.*` et `captureWorkerError` espionnés
  → aucune adresse, aucun objet, aucun extrait dans les arguments.

### 6.4 Rapprochement — `personnes-connues.spec.ts`

- chaque source reconnaît son empreinte ; `Client.contactEmail` reconnu par adresse ; fiche
  supprimée/effacée non reconnue ; liste vide → aucune requête.

### 6.5 Lecture des fiches — `src/features/admin-emails/__tests__/`

- fusion triée par date, limite appliquée **après** fusion, `tronque` juste ;
- `destinataire` = adresse de la fiche (reconstruite depuis l'empreinte) ;
- table absente → seulement les lignes du journal, sans erreur ;
- `inclureEnvoisZoho: false` → aucune requête sur la nouvelle table ;
- ligne effacée → `objet: null`.

### 6.6 Affichage — test de rendu de `EmailsEnvoyesDeLaFiche`

- badge « envoyé à la main (Zoho) », lien « Ouvrir dans Zoho » vers le dossier `sent`, **pas**
  de lien `/emails-envoyes/…` pour cette ligne ; les lignes du site inchangées.

### 6.7 Worker — étendre `src/server/queue/workers/__tests__/apporteur-crons.aiguillage.spec.ts`

- 🔴 un job `emails-zoho-envoyes` appelle `passerEnvoyesZoho` et **pas**
  `passerRelancesInvitation` ; le programme de `bootRepeatableJobs` contient l'entrée et son
  motif ; la charge ne contient que `{ type, tick }`.

### 6.8 Migration et RGPD

- `tests/unit/ci/emails-zoho-envoyes-migration-additive.spec.ts` (copier
  `contacts-guide-reseau-migration-additive.spec.ts`) : la migration ne contient ni `DROP`, ni
  `ALTER … DROP`, ni `RENAME`, ni `DELETE`.
- `les-tables-du-dossier-client-suivent-la-personne.spec.ts` passe (annotation
  `rgpd: dossier-client` + mention dans l'export et l'effacement).
- test de comportement : l'export rend les lignes de la personne ; l'effacement neutralise sans
  supprimer et un passage suivant ne recrée rien.

---

## 7. Risques et parades

| Risque                                                                        | Parade                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Un e-mail manuel compté dans un plafond, une relance ou une statistique       | Table à part + garde statique « aucun autre lecteur » (§6.3).                                                                                                                                                                    |
| Worker en ligne avant la migration de l'app (D8b, fenêtre dans les deux sens) | `P2021` → rien, curseur intact ; la planification et la consommation sont **toutes deux** dans le worker (pas de contrat app↔worker sur la forme du job) ; un ancien worker ignore et retire l'entrée inconnue sans rien lancer. |
| Ancien worker qui reçoit le nom `emails-zoho-envoyes`                         | Il le journalise et l'ignore (`NOMS_CONNUS`), déjà en place.                                                                                                                                                                     |
| Doublon avec un envoi du site                                                 | Production via ZeptoMail (pas dans « Envoyés ») + garde `Message-ID` (§4.3, étape 5).                                                                                                                                            |
| Répondeur d'absence de Will enregistré comme e-mail manuel                    | `estReponseAutomatique` sur les en-têtes.                                                                                                                                                                                        |
| Copie cachée (Cci) invisible                                                  | Limite assumée : la liste Zoho ne donne pas les Cci. À dire à Will.                                                                                                                                                              |
| Alias qui est en fait une **autre boîte**                                     | Le jeton ne lit qu'un compte (le premier, ou `ZOHO_MAIL_ACCOUNT_ID`). Voir §9, question 1.                                                                                                                                       |
| E-mail envoyé depuis un téléphone ou Outlook sans copie dans « Envoyés »      | Voir §9, question 2.                                                                                                                                                                                                             |
| Quota d'API Zoho                                                              | 4 lectures par heure de plus de quelques appels ; en-têtes lus seulement pour les messages rattachés.                                                                                                                            |
| Fuite de données dans Sentry                                                  | `erreurNeutre`, test §6.3 « rien de personnel ».                                                                                                                                                                                 |
| Lien « Ouvrir dans Zoho » non garanti par Zoho                                | Au pire il ouvre le dossier ; même limite que l'existant.                                                                                                                                                                        |
| Le budget de poids du bundle « console admin »                                | Le changement est serveur + quelques lignes JSX ; lancer `pnpm bundle:check` quand même.                                                                                                                                         |

---

## 7 bis. Durée de conservation et suites des relectures (décisions du 03/12/2026)

- **Aucune purge.** Une ligne est gardée tant que la fiche de la personne existe. À l'effacement
  (art. 17), elle est **neutralisée** (objet vidé, extrait et `Message-ID` à `null`, `efface_le`
  daté), jamais supprimée. L'effacement vise **toutes** les adresses de la personne, par empreintes.
- **Seuls les envois vers des personnes déjà connues au moment du passage sont rattachés.** Un
  e-mail écrit à quelqu'un que le site ne connaît pas encore n'est pas rattrapé plus tard.
- **Fiche apporteur : aucun envoi Zoho** (anti-requalification, `docs/partners/ANTI-REQUALIFICATION.md`).
- **Curseur** : il n'avance que si la liste est complète et sans erreur ; une fenêtre tronquée est
  relue au passage suivant. Les couples (message × destinataire) déjà en base sont écartés avant la
  lecture des en-têtes. Le `Message-ID` est comparé avec et sans chevrons.

## 8. Ordre de livraison et mise en ligne

**Une seule PR de code** (le contrat app↔worker est neutre : nouvelle table, nouveau nom de job
planifié et consommé par le worker lui-même), ouverte en **brouillon** pendant le travail
(règle CI-LOT1), passée en « prête » à la fin.

1. Schéma + migration + test « migration additive ».
2. Client Zoho (dossier `sent`) + analyse des destinataires + tests.
3. Rapprochement + passage + tests (idempotence, inconnu ignoré, aucun effet sur les envois).
4. Lecture fusionnée + affichage + tests.
5. Worker et planification + test d'aiguillage.
6. RGPD (export, effacement, notices) + tests.
7. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm bundle:check`.

**Mise en ligne (session qui tient la file)** :

1. Fusion. Au prochain créneau, l'app migre (`prisma migrate deploy` dans l'entrypoint) ; après
   l'atterrissage, **vérifier que la table existe** (procédure « Un déploiement vert ne prouve
   PAS que le schéma a bougé » d'AGENTS.md).
2. Worker redéployé (job `deploy_worker`) : la tâche est planifiée, **inerte** (interrupteur
   éteint). Vérifier au journal du worker une ligne « interrupteur éteint » au plus une fois.
3. Quand Will a répondu aux questions du §9 : dans Coolify, **sur le worker seulement**, poser
   `ZOHO_ENVOYES_SYNC=true`, redémarrer le worker.
4. Dans les 15 minutes : journal `[zoho-envoyes] N e-mail(s) manuel(s) rattaché(s)…` ; ouvrir
   la fiche de l'apportrice du cas réel : l'e-mail du 03/12 doit y figurer avec le badge
   « envoyé à la main (Zoho) ».
5. Retour arrière : remettre `ZOHO_ENVOYES_SYNC` à `false` (ou le retirer) et redémarrer le
   worker. Les lignes déjà enregistrées restent affichées ; rien n'est supprimé.

---

## 9. Ce que Will doit faire (en français simple)

**Aucune nouvelle autorisation Zoho n'est nécessaire** dans le cas normal : l'accès en lecture
déjà donné en septembre (lire les dossiers et les messages) couvre le dossier « Envoyés ».

Trois vérifications, cinq minutes en tout :

1. **`williamsjullin@axion-ia.com` est-il un alias de la boîte contact@, ou une boîte à part ?**
   Dans Zoho Mail : Paramètres → « Comptes de messagerie » / « Adresses d'envoi ». Si c'est un
   **alias** (même boîte), tout est couvert. Si c'est une **boîte séparée**, ses envois ne
   seront pas vus : il faudra un second accès (à traiter dans un lot suivant ; le dire à la
   session).
2. **Les e-mails envoyés depuis le téléphone ou un autre logiciel sont-ils rangés dans
   « Envoyés » de Zoho ?** Envoyer un e-mail de test depuis chaque appareil utilisé, puis
   regarder le dossier « Envoyés » dans Zoho (web). S'il n'y est pas, activer dans le logiciel
   l'option « enregistrer une copie des messages envoyés sur le serveur ».
3. **Copie cachée (Cci)** : un destinataire mis seulement en Cci **n'apparaîtra pas** sur sa
   fiche. Mettre la personne en « À » ou « Cc » pour que ça marche.

Puis dire à la session de mise en ligne : « tu peux allumer `ZOHO_ENVOYES_SYNC` ».

---

## 10. Hors périmètre (volontairement)

- Afficher ces e-mails dans le journal global « E-mails envoyés ».
- Lire le corps complet ou les pièces jointes.
- Faire agir ces e-mails (arrêter une relance, changer un statut) : on **affiche** seulement.
- Lire une seconde boîte Zoho.
