# Note d'expert : prospect puis client (2026-12-11)

Lecture seule de `main` à `bd41aa96a`. Aucun code modifié. Les chemins sont relatifs à la racine du dépôt.

## 1. Le modèle : il n'y a qu'une table, et « client » y veut dire « fiche »

- `prisma/schema.prisma:5331-5337` : `enum ClientStatut { prospect, devis_envoye, client_actif, client_inactif, perdu }`.
  `Client.statut @default(prospect)` (`:5442`). Une « fiche client » est donc d'abord un **prospect**.
- Les regroupements lisibles existent déjà, une seule fois : `src/features/dossier-client/filtre-statut-liste.ts:21-26`
  (prospects = `prospect` + `devis_envoye` ; clients = `client_actif` + `client_inactif` ; perdus = `perdu`).
  Même partage dans `src/server/crm-sync/lire-dossier.ts:63-68` et `src/features/admin-rendezvous/bilan-rendez-vous-queries.ts:54`.
- Le lien message → fiche : `Submission.ficheClientId` (`schema.prisma:584-589`), sans clé étrangère, écrit **seulement** par `fiche-demande.ts`.

## 2. Quand la fiche (prospect) naît toute seule

| Entrée                                    | Module                                         | Condition                                                                                                                 | Preuve              |
| ----------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Message du site (contact, simulateur ROI) | `src/features/dossier-client/fiche-demande.ts` | `unifiedType` ∈ audit, mise en œuvre, formation, un-à-un, devis, ROI ; **pas** `autre` ni chatbot (doute tracé seulement) | `:7-15`, `:170-181` |
| Rendez-vous Calendly de la liste blanche  | `src/features/dossier-client/fiche-auto.ts`    | réservation non annulée, postérieure à `DOSSIER_FICHE_AUTO_DEPUIS`                                                        | `:1-5`, `:38-41`    |

⚠️ **Piège 1 : trois interrupteurs, et le balayage du worker.** Les deux mécanismes tournent dans le balayage
toutes les 5 min (`src/server/visio/balayage.ts:56`) et n'agissent que si `DOSSIER_BALAYAGE_ENABLED=true`
**et** `DOSSIER_FICHE_DEMANDE=true` (ou `DOSSIER_FICHE_AUTO`) **et** une date `…_DEPUIS` valide (`src/env.ts:113-125`).
Absent = coupé. Je n'ai pas d'accès à la prod : **vérifier ces variables sur le conteneur worker avant de promettre
« prospect automatiquement »**. Délai normal : jusqu'à 5 min après l'arrivée du message.

⚠️ **Piège 2 : la fiche n'est pas créée pour un message de type `autre` ou venu du chatbot** (`fiche-demande.ts:10-12`,
« décision par défaut, à confirmer par Will »). Si le message du cas vivant d'aujourd'hui est de type `autre`, aucune fiche
ne naîtra, et la page du message proposera « Convertir en client ». C'est la première chose à regarder (champ `details.unifiedType`).
Décision à demander à Will : faut-il étendre le prédicat à `autre` ? (une ligne de `ENSEMBLE_TYPES`, plus un test).

⚠️ **Piège 3 : apporteurs.** Un dossier apporteur ne crée jamais de fiche (`fiche-demande.ts:13`), et la page du message
ne cherche même pas de client pour lui (`SubmissionDetailContent.tsx:106-115`). La fiche personne interdit tout
« statut commun aux deux mondes » (`src/features/personne/fiche-personne.ts:21-24`, anti-requalification).
**Aucun badge Prospect/Client ne doit s'afficher sur une trace apporteur ou candidature emploi.**

## 3. Quand le prospect devient client tout seul (« nos conditions habituelles »)

Règle unique de montée : `src/features/dossier-client/facture-hors-console.ts:17-19`
(`prospect` | `devis_envoye` → `client_actif` ; rien d'autre ne bouge, jamais de descente).
Elle a **deux** déclencheurs, tous deux tracés `client.devient_client` :

1. **Devis accepté** : `src/features/dossier-client/devis-signe-fait-client.ts:66-115`, appelé après le COMMIT par
   - l'acceptation dans la console : `src/server/actions/qualiopi/devis.ts:1013` puis `:1063` ;
   - la signature intégrale d'une pièce : `src/server/qualiopi/documents/signature/apres-signature.ts:439` puis `:452` ;
   - la signature d'un devis à formules : `src/server/qualiopi/devis/acceptation-formules.ts:93`, montée à `apres-signature.ts:206`.
2. **Case « facture établie hors console »** (Tiime) : `src/features/dossier-client/actions-facture-hors-console.ts:66-70`.

Étape intermédiaire automatique : devis envoyé (ou remis en main propre) → `devis_envoye`
(`src/server/qualiopi/devis/marquer-devis-envoye.ts:7,75`, `src/server/actions/qualiopi/devis-remis-main-propre.ts:234`).

## 4. Quand ce n'est PAS automatique (et les incohérences)

1. **Bouton « Convertir en client » mal nommé.** `SubmissionDetailContent.tsx:245-259` : si aucune fiche n'a l'adresse,
   lien vers `qualiopi/clients/new?fromSubmission=…`. Ce formulaire crée… un **prospect** (statut par défaut). Le libellé
   ment, et le module dit lui-même « Le lead ne devient PAS automatiquement un client »
   (`src/server/qualiopi/crm/submission-to-client.ts:13-16`), commentaire antérieur à `fiche-demande.ts` (04/11) et donc périmé.
2. **« Déjà client » = « une fiche existe ».** `findClientByEmail` / `clientsParEmail` (`src/server/qualiopi/crm/entrees.ts:236-323`)
   ne lisent **pas** `statut`. Conséquences : la colonne « Client » de la boîte Contacts
   (`src/app/[locale]/(admin)/[adminPrefix]/contacts/page.tsx:253-267`) affiche le numéro d'une fiche **prospect** comme
   un client ; le bouton dit « Créer le devis · <raison sociale> » sans dire prospect ou client.
3. **Deux règles d'ambiguïté qui divergent.** `fiche-demande` refuse de relier quand **plusieurs** fiches portent l'adresse
   (`fiche-demande.ts:21-22`, via `ficheSure`, `fiche-auto.ts:214`) ; `clientsParEmail` prend **la plus ancienne**
   (`entrees.ts:288,304-309`). La page du message peut donc proposer un devis sur une fiche que le circuit automatique a jugée douteuse.
4. **La page du message n'utilise pas `ficheClientId`.** Elle recalcule par adresse au lieu de lire le lien posé par
   `fiche-demande`. Les deux concordent dans le cas simple, pas dans le cas 3 ni après une fusion de fiches.
5. **Facture émise dans la console sans devis accepté** (`src/server/actions/qualiopi/factures-inter.ts:282`, sessions
   inter-entreprises) : **aucune montée**. Seuls devis accepté et case hors console font client. À faire trancher par Will
   (« une facture émise fait-elle client ? ») ; si oui, appeler la même règle, jamais une copie.
6. **Montée non atomique, assumée** (`devis-signe-fait-client.ts:27-31`) : si elle échoue après le COMMIT, seul Sentry le dit ;
   un rejeu ne la refait pas. Rattrapage : « Éditer » la fiche (`src/server/actions/qualiopi/clients.ts:340,787`, tracé
   `qualiopi.client.update` mais **pas** `client.devient_client`) ou la case hors console.
7. **Commentaires périmés sur DocuSeal** : `devis-signe-fait-client.ts:4` et `src/server/partners-sync/producteurs/devis.ts:6`
   comptent le webhook DocuSeal parmi les écrivains de `accepte` ; or `src/app/api/docuseal/webhook/route.ts:177-178`
   dit qu'il n'écrit **jamais** `Devis.statut`. Sans effet sur le code ; à corriger en passant.
8. `client_inactif` n'est posé par **rien** d'automatique (seul « Éditer ») : un client reste « actif » indéfiniment.

## 5. Proposition : un statut lisible, calculé, et la fin du bouton

**Vocabulaire Will** (pas de jargon) : `Prospect` · `Devis envoyé` · `Client` · `Ancien client` · `Perdu`.
Calcul PUR à partir de `Client.statut`, rien de stocké en plus, aucune migration :

```ts
// src/features/dossier-client/etat-commercial.ts (neuf, pur)
export type EtatCommercial = "prospect" | "devis_envoye" | "client" | "ancien_client" | "perdu";
export function etatCommercial(statut: ClientStatut): EtatCommercial; // client_actif→client, client_inactif→ancien_client
export const LIBELLE_ETAT: Record<EtatCommercial, string>;
```

Les groupes de `filtre-statut-liste.ts` et l'en-tête de fiche (`EnTeteFiche.tsx:14-22`) doivent **lire** ce module,
pas le recopier (cliquet : un test qui échoue si un libellé de statut est écrit ailleurs).

**Correctif minimal (une PR, sans migration, sans écriture nouvelle) :**

1. `entrees.ts` : ajouter `statut` au `select` et à `ClientExistant` (lecture seule, même requête).
2. `SubmissionDetailContent.tsx:245-259` : supprimer « Convertir en client ». À la place, une pastille lue :
   - fiche trouvée → « Prospect » / « Client »… + lien « Ouvrir la fiche » ; le devis se crée **depuis la fiche** ;
   - pas de fiche **et** type commercial → « Fiche prospect en préparation » (le balayage la crée sous 5 min) ;
   - pas de fiche **et** type hors périmètre (`autre`, chatbot) → lien discret « Ranger comme prospect »
     vers le formulaire existant (geste manuel restant, nommé honnêtement) ;
   - apporteur → rien (inchangé).
3. Préférer `submission.ficheClientId` quand il est posé ; retomber sur `findClientByEmail` sinon ; si plusieurs fiches,
   afficher « plusieurs fiches, à trancher » au lieu de choisir la plus ancienne (aligne sur `ficheSure`).
4. `contacts/page.tsx:253-267` : la colonne « Client » devient « Fiche » et porte la pastille d'état.
5. Commentaires périmés : `submission-to-client.ts:13-16`, `devis-signe-fait-client.ts:4`, `partners-sync/producteurs/devis.ts:6`.

**Tests à écrire / modifier :**

- `etat-commercial.spec.ts` : les 5 statuts → 5 états, table exhaustive (`satisfies Record<ClientStatut, …>`).
- `entrees.spec.ts` : `clientsParEmail` rend `statut` ; une fiche `prospect` n'est pas libellée « Client ».
- `submissions/_v2/__tests__/la-fiche-apporteur-ne-propose-rien-de-client.spec.tsx:152-158` attend aujourd'hui
  « Convertir en client » : à réécrire (absence du libellé, présence de la pastille ou de « en préparation ») ; garder
  intact le cas apporteur (`:135`).
- Nouveau : plusieurs fiches à la même adresse → aucune proposition de devis, mention « à trancher ».
- Cliquet : `rg "Convertir en client" src` = 0 hors tests.

## 6. Ce qui exige un auditeur Opus

- **Toute** modification d'un écrivain de `Client.statut` ou de `Devis.statut` (`devis.ts`, `apres-signature.ts`,
  `acceptation-formules.ts`, `devis-signe-fait-client.ts`) : acte engageant, émission `devis.signe` vers Axion Partners
  dans la même transaction, cliquet `partners:cliquet-ecrivains`. Le correctif ci-dessus **n'en touche aucun**.
- La décision « une facture émise fait client » (point 4.5) : argent et Qualiopi.
- L'élargissement de `fiche-demande` à `autre`/chatbot : création de données personnelles en CRM (RGPD, oppositions,
  effacement art. 17 déjà gérés par `ecarte`, à revérifier).
- Ajouter `statut` à `clientsParEmail` est une lecture sans donnée personnelle : relecture ordinaire suffisante.

## 7. Pour le plan global (échanges par e-mail)

- Rattacher le fil des échanges à la **fiche** par `ficheClientId` puis empreinte d'adresse (`hashEmailForLookup`), comme
  `src/features/dossier-client/demandes-de-la-fiche.ts:10,166-167` le fait déjà pour les demandes.
- Une réponse reçue ne doit **jamais** changer le statut commercial : seuls devis accepté et facture hors console le font.
- Le message Telegram peut dire « Prospect » ou « Client » (pas une donnée personnelle), jamais le nom ni l'adresse.
