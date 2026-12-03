# Plan 39 : neutraliser au lieu de supprimer (RGPD)

## Décisions du 03/12/2026

Réponses du propriétaire aux questions du §8, « selon les recommandations » :

1. **Pilote (§4.3)** : on applique la règle. Les 9 suppressions de `supprimerDonneesPilote` deviennent
   aussi des neutralisations (dans le doute, on ne supprime jamais). Aucune exception nommée dans le
   cliquet 39-5.
2. **Journal des effacements** : oui, ajouter la valeur `email_outbox` par `ALTER TYPE … ADD VALUE`,
   dans 39-1, en migration à part.
3. **Objets R2 des personnes effacées** : CONSERVÉS, aucune suppression.
4. **Libellé du bouton apporteur** : « Effacer le dossier » accepté.


> **Statut** : plan, aucun code produit modifié. Rédigé le 2026-12-03 sur `main` @ `9d7d7aff`.
> **Règle du propriétaire (fait foi)** : on ne SUPPRIME jamais de données de personnes (pas de
> `delete`, `deleteMany`, `DROP`, `TRUNCATE`) ; on NEUTRALISE : vider les champs personnels, dater la
> neutralisation, garder la ligne. Seule exception : la fusion de doublons.
> **Précédents du dépôt suivis à la lettre** : `emails_zoho_envoyes.efface_le` (neutralisation
> datée, idempotente par `effaceLe: null`), `eraseReseauApporteurForEmail` (dossier d'apporteur
> neutralisé : marqueur `ERASED_PLACEHOLDER`, `emailHash = erased:<id>`, `versionLien + 1`), la
> migration `20261118120000_cible_effacement_emails_manuels` (rollback.sql inerte).

## 0. Résumé

|                                              |                                                                                                                                                               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Suppressions trouvées dans les deux fichiers | **47** (43 dans `src/lib/rgpd-erase.ts`, 4 dans `src/features/apporteurs-reseau/retrait.ts`)                                                                  |
| Cibles détaillées ici (fiches complètes a–f) | **7** : `emailOutbox` (l. 504), `clientContactAdresse` ×2 (l. 1962 et 3139), `supprimerDefinitivement` ×3 (l. 315, 316, 318), `remettreDansLeReseau` (l. 156) |
| À neutraliser                                | **38** (les 7 ci-dessus + 31 de l'inventaire §4)                                                                                                              |
| À arbitrer par Will                          | **9** : `supprimerDonneesPilote` (données du pilote interne, §4.3)                                                                                            |
| Suppression légalement indispensable         | **Aucune** (§5)                                                                                                                                               |
| Migration                                    | **Oui** : 4 colonnes nullables ajoutées (`ADD COLUMN` seulement), dans une PR à part, jouée AVANT le code                                                     |

Commande de recensement (rejouée sur `9d7d7aff`) :

```bash
grep -rnE '\.(deleteMany|delete)\(' src/lib/rgpd-erase.ts $(grep -rl supprimerDefinitivement src)
```

Les numéros de ligne cités par la commande d'origine (542, 2000, 3191) ont glissé : sur `main`
d'aujourd'hui ce sont les lignes **504**, **1962** et **3139**.

### Contexte qui change la portée

- Depuis la décision du 11/11/2026, **aucun automate n'appelle plus les effaceurs** :
  `/api/gdpr-erase` et la console Lettre mettent la personne **à l'écart**
  (`src/server/rgpd/ecarter-au-lieu-d-effacer.ts`), et les purges planifiées du
  `retention-purge-worker` ont été retirées. `eraseEmailTracesForEmail` et
  `effacerCibleParAdresses` ne sont appelés par **aucun code de production** : ce sont les outils du
  « geste humain » décrit dans `docs/dpo-templates/03-effacement-art-17.md`, lancés à la main.
- Restent appelés en production : `supprimerDefinitivement` et `remettreDansLeReseau` (boutons de la
  fiche apporteur, `actions-retrait.ts` → `RetraitDuReseau.tsx`), `retirerAccordRencontre` (geste de
  la console, `compte-rendu-gestes.ts`), `eraseQuestionnairePreauditMembre` (console préaudit),
  `rejouerEffacements` (script R33 `scripts/rgpd-rejouer-effacements.ts`), `purgerPilote`
  (`scripts/visio/pilote.ts`, gate D).
- Conséquence : le risque **immédiat** est porté par les boutons de la fiche apporteur. C'est pourquoi
  le lot apporteur (§3.3) passe en premier après la migration.

---

## 1. Découpage en PR

Chaque PR s'ouvre en **brouillon** et ne passe « prête » qu'une fois, en fin de lot (règle CI-LOT1).

| PR        | Contenu                                                                                                                     | Dépend de              |
| --------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| **39-0**  | Ce plan.                                                                                                                    | —                      |
| **39-1**  | Migration seule (4 colonnes nullables), `rollback.sql` inerte, test de garde de la migration. **`schema.prisma` inchangé.** | —                      |
| **39-2**  | Apporteur : `supprimerDefinitivement` → neutralisation ; `remettreDansLeReseau` sans suppression ; textes de la fiche.      | 39-1 **en production** |
| **39-3**  | `email_outbox` : neutralisation dans `eraseEmailTracesForEmail` + filtres des lecteurs.                                     | 39-1 en production     |
| **39-4**  | `client_contact_adresses` : neutralisation dans `effacerCibleParAdresses` et le rejeu + filtres des 9 lecteurs métier.      | 39-1 en production     |
| **39-5**  | Cliquet CI : le nombre de `delete`/`deleteMany` dans les deux fichiers ne peut que baisser.                                 | peut partir avec 39-2  |
| **39-6+** | Inventaire §4, famille par famille (un plan court par famille).                                                             | 39-5                   |

🔑 **Pourquoi la migration seule d'abord, sans `schema.prisma`** : l'app et le worker ne tournent pas
le même code pendant la fenêtre de mise en ligne (D8b, dans les deux sens). Si `schema.prisma`
déclarait `effaceLe` avant que la colonne existe, tout `findMany` sans `select` du worker lèverait
P2022 (colonne absente). Une colonne présente en base mais inconnue du client Prisma est, elle,
inoffensive. On suit donc exactement le précédent `20261118120000` : la valeur (ici, la colonne) est
posée seule ; le schéma la déclare en même temps que son écrivain et ses lecteurs, **après**
l'atterrissage de 39-1 (vérifié par `prisma migrate status` dans le conteneur app, cf. AGENTS.md).

---

## 2. Migration 39-1

Nom proposé : `prisma/migrations/20261205090000_neutralisation_sans_suppression/`.

`migration.sql` (ADDITIVE, aucune ligne touchée, rejouable) :

```sql
-- Plan 39 : neutraliser au lieu de supprimer. ADDITIVE : 4 colonnes nullables, aucune ligne touchée.
-- Aucun code ne les lit ni ne les écrit avant 39-2/39-3/39-4. schema.prisma volontairement inchangé ici.
ALTER TABLE "email_outbox"              ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3);
ALTER TABLE "client_contact_adresses"   ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3);
ALTER TABLE "apporteurs_reseau"         ADD COLUMN IF NOT EXISTS "efface_le" TIMESTAMPTZ(3);
ALTER TABLE "apporteur_reseau_retrait"  ADD COLUMN IF NOT EXISTS "remis_le"  TIMESTAMPTZ(3);
ALTER TABLE "apporteur_reseau_retrait"  ADD COLUMN IF NOT EXISTS "remis_par" VARCHAR(64);
```

(5 instructions, 4 tables : `apporteur_reseau_retrait` reçoit deux colonnes.)

Pas d'index : chaque filtre `efface_le IS NULL` porte sur des requêtes déjà sélectives (par
`contact_id`, `email_hash`, `statut`, `id`). Pas de `DEFAULT`, pas de `NOT NULL` : rien à réécrire.

`rollback.sql` (inerte, modèle `20261118120000`) :

```sql
-- Retour arrière de 20261205090000_neutralisation_sans_suppression : AUCUNE instruction SQL.
-- Retirer une colonne serait un DROP (interdit). Les colonnes restent, nulles et inertes tant que rien
-- ne les écrit. Revenir en arrière = retirer le code de 39-2/39-3/39-4 ; ne PAS lancer
-- `prisma migrate resolve --rolled-back`.
-- ⚠️ Une ligne déjà neutralisée NE SE RESTAURE PAS par un retour arrière de code : ses champs
-- personnels sont vidés. Un ancien code relirait la ligne comme une ligne ordinaire (cf. §6, R3).
-- Contrôle : SELECT
--   (SELECT count(*) FROM email_outbox             WHERE efface_le IS NOT NULL) AS outbox,
--   (SELECT count(*) FROM client_contact_adresses  WHERE efface_le IS NOT NULL) AS adresses,
--   (SELECT count(*) FROM apporteurs_reseau        WHERE efface_le IS NOT NULL) AS apporteurs,
--   (SELECT count(*) FROM apporteur_reseau_retrait WHERE remis_le  IS NOT NULL) AS remis;
```

Test de garde (rouge d'abord) : `tests/unit/ci/neutralisation-sans-suppression-migration.spec.ts`,
sur le modèle de `cible-effacement-emails-manuels-migration.spec.ts` : le fichier ne contient que des
`ADD COLUMN IF NOT EXISTS` nullables (ni `DROP`, `RENAME`, `TRUNCATE`, `DELETE`, `NOT NULL`,
`DEFAULT`) ; `rollback.sql` ne contient aucune instruction SQL hors commentaires ; `schema.prisma` ne
déclare pas encore ces colonnes (ce dernier point est retourné par 39-2/39-3/39-4).

---

## 3. Fiches détaillées

### 3.1 `email_outbox` — `rgpd-erase.ts:504`, dans `eraseEmailTracesForEmail`

**(a) Table, appelants, déclencheur.** `email_outbox` : la corbeille des e-mails « à valider »
(un envoi garé attend qu'un admin l'approuve, `approuverEmailAction`). La suppression
`prisma.emailOutbox.deleteMany({ where: { recipient: email } })` vise **toutes** les lignes de
l'adresse, quel que soit leur statut (`a_valider`, `approuve`, `envoye`, `refuse`).
Appelant : aucun code de production (geste humain art. 17, lancé à la main) ; tests
`l-effacement-art-17-supprime-la-copie-des-e-mails.spec.ts`. Déclencheur : demande d'effacement
acceptée par Will.

**(b) Champs personnels.** `recipient` (adresse), `sujet` (souvent le nom, la formation),
`payload` (charge du gabarit : nom, prénom, dates, montants, liens personnels),
`messagePersonnalise` (texte libre), `attachments` (clés R2 de pièces nominatives), `refuseMotif`
(texte libre d'un admin, peut citer la personne). Non personnels : `template`, `locale`, `statut`,
`clientId` (lien vers le client entreprise, `SetNull`), `entityType`/`entityId`, `jobId`, les dates.

**(c) Neutralisation proposée.** Dans la même fonction, à la place du `deleteMany` :

```ts
prisma.emailOutbox.updateMany({
  where: { recipient: email, effaceLe: null },
  data: {
    recipient: pseudonyme,            // `erased:<hashEmail>@erased.local`, le MÊME que le journal
    sujet: SUJET_EFFACE,              // "[effacé]"
    payload: {},                      // Json non nul : objet vide
    messagePersonnalise: null,
    attachments: PrismaRuntime.DbNull,
    refuseMotif: MOTIF_REFUS_EFFACEMENT, // "Effacement RGPD (art. 17)"
    effaceLe: new Date(),
  },
}),
// puis, ce qui n'est pas parti ne partira jamais :
prisma.emailOutbox.updateMany({
  where: { recipient: pseudonyme, statut: { in: ["a_valider", "approuve"] } },
  data: { statut: "refuse", refuseAt: new Date() },
}),
```

- **Ordre** : à garder **après** la lecture de `emailLog` par adresse (déjà le cas) ; les deux
  `updateMany` en séquence, pas dans le `Promise.all` (le second lit le pseudonyme posé par le
  premier). Idempotence : `effaceLe: null` dans le premier, et un second passage ne retrouve plus
  rien par l'adresse en clair.
- **Colonne de date** : `efface_le` (à ajouter, 39-1), même nom et même type que
  `emails_zoho_envoyes.efface_le`.
- **Unicité** : aucune contrainte d'unicité sur la table. `jobId` est **gardé** exprès : la clé
  d'idempotence CAMP-2 (`outbox-service.ts:135`, `passer-campagnes.ts`) continue de voir l'envoi
  comme « déjà garé », donc **une campagne ne le regarera jamais** — c'est un effet voulu.
- **Plus jamais envoyée** : (1) `approuverEmailAction` exige `statut = a_valider` (verrou
  `updateMany`, `email-outbox.ts:129`) → une ligne passée `refuse` ne s'approuve plus ; (2) le
  `payload` est vide, un envoi forcé n'aurait plus rien à rendre ; (3) l'adresse est en
  `@erased.local` et la mise à l'écart préalable a posé l'opposition (liste de suppression) ;
  (4) `relecture-au-depart.ts` refuse déjà le marqueur d'effacement.
- **Plus jamais réaffichée** : ajouter `effaceLe: null` aux lectures qui **affichent** :
  `app/[locale]/(admin)/[adminPrefix]/qualiopi/emails/page.tsx` (2 lectures),
  `features/dossier-client/fiche/lire-en-tete.ts`, `fiche/noms-destinataires.ts`,
  `components/admin/dossier-client/fiche/QuestionnaireEnBref.tsx`, `server/crm-sync/lire-dossier.ts`,
  `server/newsletter/console.ts`, `app/api/gdpr-export/route.ts` (l'export dit « 1 e-mail en attente
  neutralisé le … » au lieu du contenu). Les lectures qui **comptent ou dédoublonnent** (`health.ts`,
  `outbox-service.ts`, `devis-a-relancer.ts`, `passer-campagnes.ts`, relances…) restent telles
  quelles : une ligne `refuse` ou `envoye` vidée y est sans effet, et la dédup doit la voir. La liste
  exacte (≈ 40 fichiers lisent `emailOutbox`) est passée au crible dans 39-3, fichier par fichier,
  avec la règle : _affiche ou envoie → filtre ; compte ou dédoublonne → inchangé_.
- **Pièces jointes** : les objets R2 référencés par `attachments` **ne sont pas supprimés** par ce
  lot (même doctrine que `neutraliserEmailsManuelsPour` : la fonction **rend** la liste des clés,
  `clesStockageOutbox`, et Will décide à la main).
- Le résultat de la fonction devient `outboxNeutralises` (au lieu de `outboxSupprimes`) ; le
  commentaire d'en-tête de `copie-envoi.ts:26` et de `newsletter/effacer.ts:7` est corrigé.

**(d) Migration.** Oui : `email_outbox.efface_le` (39-1).

**(e) Tests (rouges d'abord).** Nouveau
`src/lib/__tests__/l-effacement-neutralise-la-corbeille-d-envoi.spec.ts` :

1. `eraseEmailTracesForEmail` n'appelle **jamais** `emailOutbox.deleteMany` (espion sur le faux
   Prisma) — rouge aujourd'hui.
2. il appelle `updateMany` avec exactement les champs vidés ci-dessus, `effaceLe` daté, `jobId`
   intact ;
3. une ligne `a_valider` ou `approuve` passe `refuse` ; une ligne `envoye` reste `envoye` ;
4. second appel : aucune écriture (idempotent) ;
5. `approuverEmailAction` sur une ligne neutralisée rend l'erreur « déjà traité » et n'enfile rien.
   Garde statique `tests/unit/ci/la-corbeille-neutralisee-ne-s-affiche-plus.spec.ts` : chaque fichier
   de la liste « affiche » contient `effaceLe: null` dans sa requête `emailOutbox`. Le test existant
   `l-effacement-art-17-supprime-la-copie-des-e-mails.spec.ts` est mis à jour (son assertion sur
   `outboxSupprimes`).

**(f) Risques.**

- _Course avec une approbation en vol_ : une ligne `approuve` dont le job BullMQ est déjà enfilé
  peut partir. Le `deleteMany` actuel a la même course ; le filet est l'opposition posée par la mise
  à l'écart (qui précède toujours l'effacement) et la relecture au départ. À écrire dans la procédure
  03 : « effacer après la mise à l'écart, jamais avant ».
- _Lecteurs qui parsent `payload`_ : un `{}` peut faire lever un lecteur qui suppose des champs.
  Tout lecteur qui affiche est filtré ; les autres sont relus dans 39-3 (recherche de
  `payload as` / `payload.` sur les lectures `emailOutbox`).
- _Restauration_ : comme aujourd'hui (le `deleteMany` n'est pas journalisé non plus), une
  restauration ramène les lignes. Proposition hors lot, à trancher par Will : une valeur
  `email_outbox` dans `cible_effacement` pour que R33 la rejoue (ce serait un `ALTER TYPE … ADD
VALUE`, pas un `ADD COLUMN`, donc hors du mandat de ce plan).

---

### 3.2 `client_contact_adresses` — `rgpd-erase.ts:1962` (`effacerCibleParAdresses`) et `:3139` (`rejouerEffacements`)

**(a) Table, appelants, déclencheur.** `client_contact_adresses` : les adresses e-mail d'une
personne du dossier client (`ClientContact`), clé `@@unique([contactId, emailHash])`, index sur
`emailHash`. C'est **la porte d'entrée** par laquelle Calendly, le CRM, Zoho et le rattachement
retrouvent une personne.

- l. 1962, `effacerCibleParAdresses` (étape 7, « ses adresses EN DERNIER ») : aucun appelant de
  production (geste humain art. 17, documenté dans la procédure 03) ; tests
  `un-effacement-cible-*.spec.ts`, `rgpd-taches-notes-fiche.spec.ts`.
- l. 3139, `rejouerEffacements` (mode `--appliquer`) : script R33
  `scripts/rgpd-rejouer-effacements.ts`, après une restauration.

**(b) Champs personnels.** `email` (en clair, citext, non nul). `emailHash` est une empreinte HMAC
(`hashEmailForLookup`) : donnée **pseudonymisée**, toujours personnelle au sens du RGPD pour qui
détient la clé (nous). Non personnels : `nature`, `confirmeeParCalendly`, `ajouteeLe`, `contactId`
(la fiche est déjà pseudonymisée par `pseudonymiserPersonnes`).

**(c) Neutralisation proposée.** Une fonction unique, partagée par l'effacement et le rejeu (même
règle que `effacerCeQuiSuitLesPersonnes`) :

```ts
async function neutraliserAdressesDe(db, contactIds) {
  // Une écriture par ligne : le pseudonyme dépend de l'empreinte de la ligne.
  const lignes = await db.clientContactAdresse.findMany({
    where: { contactId: { in: contactIds }, effaceLe: null },
    select: { id: true, emailHash: true },
  });
  for (const l of lignes) {
    await db.clientContactAdresse.update({
      where: { id: l.id },
      data: { email: `erased:${l.emailHash}@erased.local`, effaceLe: new Date() },
    });
  }
}
```

- **`emailHash` GARDÉ** — c'est le choix central, et il est délibéré :
  1. il permet aux **deux appels** de `neutraliserEnvoisZohoParEmpreintes` (avant et après, pour la
     course avec un passage Zoho) de continuer à trouver les envois, et au rejeu de **ne plus avoir
     besoin** de lire les adresses « avant leur retrait » : elles ne sont plus retirées ;
  2. une seconde demande d'effacement de la même adresse retrouve la personne déjà effacée
     (idempotence de `effacerCibleParAdresses`, l. 1819) ;
  3. c'est la convention du dépôt (`emails_manuels` : « empreinte gardée » ; `emails_zoho_envoyes`) et
     la pratique admise pour honorer une opposition (liste de suppression par empreinte).
- **Contrainte d'unicité** `(contactId, emailHash)` : inchangée et sans conflit. Si la personne
  revient (nouveau rendez-vous), les lecteurs filtrés (ci-dessous) ne la retrouvent plus : une
  **nouvelle** fiche est créée, avec un autre `contactId`. Il n'existe aucune unicité sur
  `emailHash` seul.
- **Plus jamais envoyée ni réaffichée** : chaque lecture **métier** ajoute `effaceLe: null`. Liste
  relevée sur `9d7d7aff` (9 fichiers) :
  `server/visio/preavis-clients-actifs.ts:100` (envoi de préavis !),
  `server/qualiopi/crm/contact-facturation.ts:352`, `server/qualiopi/crm/entrees.ts`,
  `features/dossier-client/rattacher.ts:192` et `:489`, `features/dossier-client/creer-rencontre.ts:195`,
  `features/dossier-client/fiche/noms-destinataires.ts:28`,
  `features/apporteurs-reseau/rapprochement-rendez-vous.ts:300`,
  `features/admin-emails/zoho-envoyes/personnes-connues.ts:42`,
  `features/dossier-client/retrait-personne.ts`, `features/dossier-client/suppression-manuelle.ts:202`
  et `:380`.
  Les lectures **RGPD** gardent la ligne neutralisée visible : `rgpd-erase.ts` (l. 430, 1481, 1819,
  1827, 3131) et l'export `lib/rgpd-dossier-client.ts:452` (qui affiche « adresse effacée le … »
  au lieu du pseudonyme).
- Dans `rejouerEffacements` : `compter` ajoute
  `clientContactAdresse.count({ where: { contactId: { in: contactsEffaces }, effaceLe: null } })` ;
  le bloc l. 3127-3143 devient : lire les empreintes (toutes, neutralisées ou non), neutraliser Zoho,
  `neutraliserAdressesDe`, neutraliser Zoho à nouveau. Une base restaurée d'avant l'effacement
  ramène des lignes `effaceLe` nul : elles sont re-neutralisées.
- **Ordre conservé** dans `effacerCibleParAdresses` : la neutralisation reste **après** la
  transaction (si elle échoue, une nouvelle demande retrouve encore la personne), et entre les deux
  appels Zoho.

**(d) Migration.** Oui : `client_contact_adresses.efface_le` (39-1).

**(e) Tests (rouges d'abord).**

1. `src/lib/__tests__/l-effacement-cible-neutralise-les-adresses.spec.ts` : `effacerCibleParAdresses`
   n'appelle jamais `clientContactAdresse.deleteMany` (rouge aujourd'hui) ; l'adresse devient
   `erased:<empreinte>@erased.local`, `emailHash` inchangé, `effaceLe` daté ; Zoho appelé deux fois
   avec les mêmes empreintes ; second appel sans écriture.
2. `le-rejeu-des-effacements-refait-l-operation-d-origine.spec.ts` (existant, étendu) : une adresse
   restaurée (`effaceLe` nul) d'une personne effacée est comptée à blanc et neutralisée en
   `--appliquer` ; aucune `deleteMany`.
3. Garde statique `tests/unit/ci/une-adresse-effacee-ne-rattache-plus-personne.spec.ts` : tout
   `clientContactAdresse.find*/count` hors `rgpd-erase.ts` et `rgpd-dossier-client.ts` porte
   `effaceLe: null` (liste fermée de fichiers, un nouveau lecteur fait rougir).
4. Comportement : `rattacher` / `creer-rencontre` avec l'adresse d'une personne effacée crée une
   nouvelle fiche, ne rattache pas à l'ancienne.

**(f) Risques.**

- _Pseudonymisation, pas anonymisation_ : l'empreinte gardée laisse la personne ré-identifiable
  par nous (clé HMAC). Justification à écrire dans la réponse type 03 : conservation minimale pour
  garantir l'effacement lui-même (rejeu après restauration) et l'opposition (art. 17(3), art. 21) ;
  aucun autre champ n'est gardé.
- _Lecteur oublié_ : un lecteur non filtré rattacherait un nouveau rendez-vous à une fiche
  pseudonymisée. La garde statique 3 ferme ce risque pour les lecteurs futurs.
- _Fenêtre app/worker_ : `preavis-clients-actifs.ts` tourne côté worker. Le filtre `effaceLe` ne doit
  partir qu'**après** l'atterrissage de 39-1 (sinon P2022 en production sur le worker).

---

### 3.3 `supprimerDefinitivement` — `retrait.ts:281-347` (lignes de suppression 315, 316, 318)

**(a) Table, appelants, déclencheur.** Bouton « Supprimer définitivement » de la fiche apporteur
(`components/admin/apporteurs/fiche/RetraitDuReseau.tsx:124` → `supprimerDefinitivementFormAction`
→ `supprimerDefinitivementAction` → `supprimerDefinitivement` → `supprimerLeDossier`). Réservé aux
admins (garde `les-actions-de-retrait-sont-reservees-aux-admins.spec.ts`), permis seulement pour un
dossier **jamais engagé** (`refusSuppression` : jamais signé, ni commission, ni présentation, ni
filleul, et fiche candidat présente). Trois suppressions, dans une transaction sous `FOR UPDATE` :

| Ligne | Instruction                                                                                        | Table             |
| ----- | -------------------------------------------------------------------------------------------------- | ----------------- |
| 315   | `tx.pieceApporteur.deleteMany({ where: { apporteurId } })` (+ cascade `pieces_apporteur_contenus`) | pièces déposées   |
| 316   | `tx.apporteurReseauRetrait.deleteMany({ where: { apporteurId } })`                                 | marque « classé » |
| 318   | `tx.apporteurReseau.deleteMany({ where: { id, non signé } })`                                      | le dossier        |

**(b) Champs personnels.**

- `apporteurs_reseau` : `prenom`, `nom`, `email` (chiffrés), `emailHash` (unique), `telephone`,
  `adresse`, `iban`, `siren`/`denomination`/`numeroTva`/`codeNaf`/`statutJuridique` (un
  micro-entrepreneur est une personne physique), `declarations`, `signatureApporteur` (nul ici,
  dossier non signé), `contratCle`/`contratSha256` (nuls ici), `dernierMessage`, `noteInterne`,
  `parrainId` (lien vers une autre personne), `submissionId` (unique, lien vers la fiche candidat).
- `pieces_apporteur` : `nomFichier`, `libelle` ; `pieces_apporteur_contenus.octets` (pièce
  d'identité, RIB, Kbis, attestation, photo).
- `apporteur_reseau_retrait` : `motif` (texte libre déjà masqué), `retirePar` (identifiant admin).

**(c) Neutralisation proposée.** Renommer le geste « Effacer le dossier » (la ligne reste) ; garder
**tous** les contrôles actuels (verrou, `refusSuppression`, nom retapé, second filet conditionné).
Dans la transaction, à la place des trois suppressions — la recette est celle, déjà en production,
de `eraseReseauApporteurForEmail` (branche « non conservé ») :

1. **Pièces** (au lieu de l. 315) :
   `pieceApporteurContenu.updateMany({ where: { piece: { apporteurId } }, data: { octets: Buffer.alloc(0) } })`
   puis `pieceApporteur.updateMany({ where: { apporteurId, purgeeAt: null }, data: { nomFichier: ERASED_PLACEHOLDER, libelle: null, purgeeAt: maintenant } })`.
   Le téléchargement refuse déjà une pièce purgée (`requetes-console.ts:323` : `p.purgeeAt || !p.contenu`).
   `sha256`, `type`, dates gardés (aucune identité sans le fichier). Note : vider les octets
   (`Buffer` vide, colonne non nulle) remplace la suppression de la ligne de contenu ; la purge
   `purge-rgpd.ts` et `eraseReseauApporteurForEmail` (l. 3262) suppriment encore la ligne de contenu
   — traité dans l'inventaire §4.
2. **Dossier** (au lieu de l. 318), conditionné exactement comme aujourd'hui :
   ```ts
   const { count } = await tx.apporteurReseau.updateMany({
     where: {
       id: apporteurId,
       effaceLe: null,
       signeParApporteurAt: null,
       signeParSocieteAt: null,
       statut: { notIn: ["a_verifier", "signe", "resilie"] },
     },
     data: {
       prenom: ERASED_PLACEHOLDER,
       nom: ERASED_PLACEHOLDER,
       email: ERASED_PLACEHOLDER,
       emailHash: `erased:${apporteurId}`, // libère l'unicité : la personne peut recandidater
       submissionId: null, // libère l'unicité : la fiche candidat reste, réutilisable
       telephone: null,
       adresse: null,
       iban: null,
       siren: null,
       denomination: null,
       numeroTva: null,
       codeNaf: null,
       statutJuridique: null,
       regimeTva: null,
       declarations: DbNull,
       dernierMessage: null,
       noteInterne: null,
       parrainId: null,
       statut: "refuse",
       refuseAt: maintenant,
       versionLien: { increment: 1 },
       effaceLe: maintenant,
     },
   });
   if (count !== 1) throw new DossierModifie();
   ```
   `emailHash` et `submissionId` sont **uniques** : les garder empêcherait la même personne de
   rouvrir un dossier (`ouvrirDossierDepuisCandidature` cherche par `emailHash`, puis créerait une
   ligne en collision sur `submissionId`). Le lien vers la fiche candidat et l'empreinte réelle sont
   déjà conservés dans `activity_logs` (`changes.emailHash`, `changes.submissionId`, l. 333-338).
   `parrainId: null` : sans cela, le parrain verrait un « filleul [effacé] » dans son espace.
3. **Marque de classement** (au lieu de l. 316) : **upsert** (pas de suppression) — la ligne est
   créée si absente, `remisLe` remis à nul si présente, `motif` = « Dossier effacé (jamais engagé) ».
   Le dossier sort ainsi de toutes les listes par défaut, par le mécanisme existant (`idsRetires`).
4. **Plus jamais réaffiché ni contacté** : `efface_le` filtré (`effaceLe: null`) dans les requêtes de
   liste et de compteur de la console (`requetes-console.ts`, `server/admin/apporteurs-nav-counts.ts`,
   onglet « Retirés ») ; l'espace apporteur est déjà mort (`versionLien + 1`) ; tout envoi vers
   `ERASED_PLACEHOLDER` est refusé au départ (`relecture-au-depart.ts`). Les 25 fichiers qui lisent
   `apporteurReseau.findMany/findFirst` sont passés au crible dans 39-2 avec la règle du §3.1.
5. **Journal** : action `apporteur.dossier_efface` (nouvelle), mêmes `changes` qu'aujourd'hui +
   `piecesNeutralisees`. L'ancienne action reste lisible par le journal.
6. **Textes** (`RetraitDuReseau.tsx`, messages de `refusSuppression` et de retour) : « Effacer le
   dossier » ; « Données personnelles du dossier et contenu des pièces effacés. La ligne est gardée,
   datée, et la fiche candidat est conservée. » Le mot « définitivement » disparaît de l'interface.
7. `retirerPageEquipeDeLApporteur` : appel inchangé.

**`remettreDansLeReseau` (l. 156)** — `apporteurReseauRetrait.deleteMany` pour « remettre » une fiche
classée. Pas une donnée d'identité à proprement parler, mais la ligne porte le `motif` du classement
(texte sur la personne) et son historique : sa suppression efface la trace du classement. Remplacé
par `updateMany({ where: { apporteurId, remisLe: null }, data: { remisLe: maintenant, remisPar: adminId } })`
(`count === 0` → « n'est pas retirée », comme aujourd'hui). Lecteurs à adapter : `idsRetires` et
`retraitDe` (`where: { remisLe: null }`), `classerDossier` (« déjà classé » seulement si
`remisLe` nul ; reclasser = `update` de la ligne existante : `retireAt`, `retirePar`, `motif`
nouveaux, `remisLe`/`remisPar` remis à nul — l'ancien motif est écrasé, ce qui est sans perte de
preuve puisque le journal d'audit trace chaque classement). Clé primaire `apporteurId` : une ligne
par apporteur, aucune collision.

**(d) Migration.** Oui : `apporteurs_reseau.efface_le`, `apporteur_reseau_retrait.remis_le` et
`remis_par` (39-1). Les autres colonnes existent (`purgeeAt`, `refuseAt`, `versionLien`).

**(e) Tests (rouges d'abord).** `retirer-ou-supprimer-un-dossier.spec.ts` réécrit, plus :

1. `supprimerDefinitivement` n'appelle **aucun** `deleteMany`/`delete` (rouge aujourd'hui) ;
2. les champs listés au point 2 sont vidés, `emailHash = erased:<id>`, `submissionId` nul,
   `effaceLe` daté, `versionLien` incrémentée ; octets vidés, `purgeeAt` posé ;
3. un dossier signé entre l'affichage et le clic : `count = 0` → `DossierModifie`, rien d'écrit ;
4. après effacement, `ouvrirDossierDepuisCandidature` sur la même fiche candidat **crée** un nouveau
   dossier (pas de collision d'unicité) ;
5. `remettreDansLeReseau` puis `retirerDuReseau` : aucune suppression, `idsRetires` juste à chaque
   étape ; la table absente (P2021) rend toujours « personne n'est retiré » ;
6. garde statique (comme `purge-rgpd-ne-supprime-aucune-personne.spec.ts`) : aucun
   `delete`/`deleteMany` dans `retrait.ts`.

**(f) Risques.**

- _Lignes fantômes dans les listes_ : un lecteur non filtré afficherait un dossier « [effacé] »
  refusé. Couvert par le crible des 25 lecteurs et la marque de classement (double filet).
- _Lien parrain_ : `parrainId: null` perd l'information « parrainé par X ». Le dossier n'étant
  jamais engagé (aucune commission), rien n'en dépend ; la valeur est gardée au journal d'audit.
- _Fenêtre app/worker_ : le worker lit `apporteurs_reseau` (relances, vigilance). Comme plus haut,
  rien ne lit `effaceLe` avant que 39-1 soit en production.
- _Volume_ : la table de contenu garde une ligne vide par pièce : négligeable.

---

## 4. Inventaire des autres suppressions (pour ne rien oublier)

Toutes se trouvent dans `src/lib/rgpd-erase.ts`. Statut d'appel sur `9d7d7aff` : **G** = geste
humain sans appelant de production ; **C** = appelé par la console ; **S** = script (R33, pilote) ;
**D** = purge dont l'appel planifié a été retiré (dormante). Chaque famille fera l'objet d'un plan
court (39-6+) avec ses fiches a–f ; la proposition est donnée ici.

### 4.1 À neutraliser — 31 suppressions

| Ligne            | Fonction                            | Table                                               | Statut | Champs personnels                          | Neutralisation proposée                                                                           | Migration                  |
| ---------------- | ----------------------------------- | --------------------------------------------------- | ------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------- |
| 147              | `eraseReponsesEntrantesForEmail`    | `submission_inbound_replies`                        | G      | expéditeur, objet, corps                   | vider objet/corps, pseudonymiser l'expéditeur, dater                                              | colonne de date à vérifier |
| 178              | `erasePiecesJointesContactForEmail` | `submission_attachments`                            | G      | nom de fichier, clé R2                     | nom → marqueur, clé rendue à Will (R2 à la main), dater                                           | idem                       |
| 194              | `eraseNewsletterForEmail`           | `newsletter_subscribers`                            | G      | adresse, nom                               | déjà « désabonné » par l'écart : pseudonymiser l'adresse (unicité : `erased:<empreinte>`), dater  | idem                       |
| 201              | `eraseNewsletterForEmail`           | `guide_requests`                                    | G      | adresse, nom, entreprise                   | vider, pseudonymiser, dater                                                                       | idem                       |
| 470              | `eraseEmailTracesForEmail`          | `email_log_contents`                                | G      | objet, HTML, texte                         | vider `subject/html/text` (la copie de formation est déjà masquée en place, l. 476-496)           | idem                       |
| 610              | `eraseCrmOutboxForEmail`            | `crm_sync_outbox`                                   | G      | charge envoyée au CRM                      | vider la charge, statut final non rejouable (`gave_up`), dater                                    | idem                       |
| 687              | `eraseChatDataForEmail`             | `chat_conversations` (+ messages en cascade)        | G      | messages, adresse                          | vider les messages et la conversation, dater ; plus de cascade                                    | idem                       |
| 850              | `eraseDocumentRecipientsForEmail`   | `ressources_magic_links`                            | G      | jeton lié au destinataire                  | révoquer (expiration passée) au lieu de supprimer                                                 | non a priori               |
| 1040, 1043       | `eraseCalendlyEventsForEmail`       | `questionnaires_avant_audit_envois` / `_brouillons` | G      | réponses du dirigeant                      | vider les réponses, empreinte nulle, dater (le questionnaire parent est déjà mis à jour, l. 1047) | idem                       |
| 1226             | `effacerCeQuiSuitLesPersonnes`      | `emails_suivi`                                      | G + S  | corps pré-rempli                           | vider le corps, statut non envoyable, dater                                                       | idem                       |
| 1227             | `effacerCeQuiSuitLesPersonnes`      | `projet_contacts`                                   | G + S  | lien personne ↔ projet                     | marquer retiré (date) au lieu de supprimer                                                        | colonne à ajouter          |
| 1857, 1908       | `effacerCibleParAdresses`           | `transcription_segments`                            | G      | paroles transcrites                        | vider le texte, locuteur nul, dater ; journal `transcription_segments` gardé                      | idem                       |
| 1921             | `effacerCibleParAdresses`           | `comptes_rendus` (seule voix client)                | G      | contenu                                    | vider (`COMPTE_RENDU_A_REGENERER` ou un état « effacé »), dater                                   | idem                       |
| 2047, 2071       | `retirerAccordRencontre`            | `transcription_segments`, `comptes_rendus`          | **C**  | paroles, contenu                           | idem 1857/1921 — **prioritaire** (bouton de console vivant)                                       | idem                       |
| 2489             | `purgerSegmentsAnciens`             | `transcription_segments`                            | D      | paroles                                    | vider le texte, dater                                                                             | idem                       |
| 2518             | `purgerVersionsComptesRendus`       | `comptes_rendus` (anciennes versions)               | D      | contenu                                    | vider, dater                                                                                      | idem                       |
| 2661, 2670       | `viderDossier`                      | `emails_suivi`, `comptes_rendus`                    | D      | corps, contenu                             | vider, dater                                                                                      | idem                       |
| 2782             | `purgerPreuvesAccordEchues`         | `enregistrements_consentement`                      | D      | identité de l'accord (IP, navigateur, nom) | vider l'identité, garder date et version du texte                                                 | idem                       |
| 2783             | `purgerPreuvesAccordEchues`         | `consent_events`                                    | D      | idem                                       | idem                                                                                              | idem                       |
| 2789             | `purgerPreuvesAccordEchues`         | `rencontres` (échues)                               | D      | titre, participants (cascade)              | vider, dater ; plus de cascade                                                                    | idem                       |
| 3110, 3112, 3122 | `rejouerEffacements`                | segments, comptes rendus, rencontres                | S      | —                                          | suivent l'opération d'origine, dans la même PR qu'elle (le rejeu refait ce que fait l'original)   | —                          |
| 3248             | `eraseReseauApporteurForEmail`      | `apporteur_messages_recus`                          | G      | corps, expéditeur                          | vider, pseudonymiser, dater                                                                       | idem                       |
| 3262             | `eraseReseauApporteurForEmail`      | `pieces_apporteur_contenus`                         | G      | octets                                     | octets vidés (`Buffer` vide), comme §3.3                                                          | non                        |
| 3446, 3454       | `eraseQuestionnairePreauditMembre`  | `questionnaires_avant_audit_envois` / `_brouillons` | **C**  | réponses du membre                         | vider les réponses, dater — **prioritaire** (console vivante)                                     | idem                       |

(31 numéros de ligne : 147, 178, 194, 201, 470, 610, 687, 850,
1040, 1043, 1226, 1227, 1857, 1908, 1921, 2047, 2071, 2489, 2518, 2661, 2670, 2782, 2783, 2789,
3110, 3112, 3122, 3248, 3262, 3446, 3454.)

« Colonne de date à vérifier » : chaque plan de famille relit le modèle ; si une colonne de date de
neutralisation existe déjà (`ecarteLe`, `purgeeAt`, `effaceLe`…), elle est réutilisée, sinon
`efface_le TIMESTAMPTZ(3)` nullable est ajoutée, toujours par une migration seule, avant le code.

### 4.2 Fiches détaillées (§3) — 7 suppressions

504, 1962, 3139 (`rgpd-erase.ts`) ; 156, 315, 316, 318 (`retrait.ts`).

### 4.3 À arbitrer par Will — 9 suppressions

`supprimerDonneesPilote` (l. 1582, 1587, 1590, 1591, 1602, 1603, 1605, 1606, 1607), appelée par
`purgerPilote` (`scripts/visio/pilote.ts`, gate D `scripts/ci/gate-d-chaine-visio.ts`) et par le
rejeu : faits, preuves d'accord, questionnaires, rencontres, documents de projet (+ contenu),
suivis, projets et personnes **du pilote interne** (`client_tests_internes`).
Ce sont des données d'**essai**, créées pour tester la chaîne visio ; la purge garde déjà une personne
d'essai visée par un e-mail écrit à la main. Deux lectures possibles de la règle :

- si les personnes du pilote sont des comptes d'essai internes (pas des personnes extérieures), la
  suppression est un nettoyage de données de test et peut rester, avec un commentaire qui le dit et
  une exception nommée dans le cliquet 39-5 ;
- si une seule personne réelle (testeur, client invité) peut y figurer, la règle s'applique et la
  purge devient une neutralisation comme les familles ci-dessus.
  **Question à Will** : le pilote ne contient-il que des comptes d'essai internes ?

---

## 5. Une suppression est-elle légalement indispensable ?

**Non, pour aucune des 47.** L'article 17 impose d'**effacer** les données ; la CNIL et le CEPD
admettent qu'une donnée rendue impossible à rattacher à la personne est effacée, que la ligne
support subsiste ou non. Vider tous les champs personnels d'une ligne et garder une ligne inerte et
datée satisfait l'obligation. Deux points à dire franchement :

1. **L'empreinte gardée est une pseudonymisation, pas une anonymisation.** Partout où ce plan garde
   `emailHash` (adresses du dossier client, §3.2) ou `erased:<empreinte>`, la personne reste
   ré-identifiable par nous. Ce qui le justifie : garantir l'effacement lui-même après une
   restauration (rejeu R33) et respecter l'opposition (ne plus jamais la contacter), ce qui relève de
   l'art. 17(3) et de l'art. 21 ; aucun autre champ n'est gardé. Cette justification doit figurer
   dans la réponse type `docs/dpo-templates/03-effacement-art-17.md` (dont le corps annonce encore
   « supprimées définitivement » : à corriger dans 39-3).
2. **Les fichiers.** Pour une pièce d'identité ou un RIB, « vider les octets » et « supprimer la
   ligne de contenu » ont le même effet juridique ; on vide (règle de Will). En revanche, les **objets
   R2** (pièces jointes d'e-mails, contrats PDF) ne sont pas des lignes : les garder pour une personne
   effacée sans base légale serait contraire à l'art. 5.1.e. Ce plan ne les supprime pas
   automatiquement ; il rend leurs clés à Will (même doctrine que `neutraliserEmailsManuelsPour`).
   Le `deleteFromR2` existant de `eraseReseauApporteurForEmail` (hors périmètre de la recherche, car
   ce n'est pas un appel Prisma) est à confirmer par Will dans le plan de sa famille.

---

## 6. Risques transverses

- **R1 — Ordre de mise en ligne.** Toute PR de code (39-2/3/4) qui déclare `effaceLe` dans
  `schema.prisma` part **après** l'atterrissage de 39-1 en production, vérifié par la colonne
  elle-même (`prisma migrate status`, puis lecture de la colonne), pas par un déploiement vert.
- **R2 — Contrat app↔worker (D8b, deux sens).** Les colonnes sont nullables ; l'ancien code n'écrit
  jamais `effaceLe` et lit une ligne neutralisée comme une ligne ordinaire **déjà vidée** (marqueurs,
  `refuse`, `@erased.local`) : pas d'envoi possible, au pire un affichage « [effacé] » pendant la
  fenêtre.
- **R3 — Retour arrière.** Un retour arrière de code ne dé-neutralise rien (les champs sont vides) ;
  il fait seulement réapparaître des lignes « [effacé] » dans des listes. Acceptable ; écrit dans
  `rollback.sql`.
- **R4 — Lecteur oublié.** Le vrai risque de la neutralisation (là où la suppression était
  « automatiquement » invisible). Fermé par les gardes statiques à liste fermée de chaque lot et par
  le cliquet 39-5.
- **R5 — Volume.** Les lignes restent. Ordres de grandeur faibles (effacements à la main, quelques
  lignes par personne) ; aucune table chaude.

## 7. Cliquet CI (39-5)

`tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts` : compte les
`\.(deleteMany|delete)\(` de `src/lib/rgpd-erase.ts` et `src/features/apporteurs-reseau/retrait.ts`
et échoue si le nombre **dépasse** le plafond écrit dans le test (43 et 4 aujourd'hui). Chaque PR de
neutralisation **abaisse** le plafond dans le même commit. Les 9 suppressions du pilote, si Will les
garde, y figurent comme exceptions nommées (fonction `supprimerDonneesPilote` seule). Seuil aligné
d'abord, blocage ensuite : le test est vert à sa création.

## 8. Questions ouvertes pour Will

1. Pilote (§4.3) : comptes d'essai internes seulement ?
2. Rejeu R33 de la corbeille d'envoi : ajouter une valeur `email_outbox` au journal des effacements
   (`ALTER TYPE … ADD VALUE`, hors du mandat « ADD COLUMN seulement » de ce plan) ?
3. Objets R2 des personnes effacées (pièces jointes, contrats non conservés) : suppression à la main
   par Will, ou conservation ?
4. Libellé du bouton apporteur : « Effacer le dossier » convient-il ?
