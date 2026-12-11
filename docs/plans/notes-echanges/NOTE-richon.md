# Note d'expert : enquête sur le cas vivant du 2026-12-11 (Mme R.)

Lecture seule, preuves sur `main` (`bd41aa96a`). Aucun code, aucune migration.
⚠️ Le nom de la personne n'est écrit qu'au titre du fichier (imposé par la consigne) : la suite dit « Mme R. ».
Ce dépôt est versionné sur GitHub ; n'y ajoutez ni son adresse, ni son message.

## 1. « Richon » dans le dépôt : rien

`rg -i richon` (docs, `_*`, fixtures, scripts, `src`) ne rend que le mot « berrichon »
(`src/content/villes/copy/issoudun.ts:41`) et un faux positif (`scripts/enrich-seeded-images.mts:81`, « enrichOne »).
C'est normal : un message de visiteur vit en BASE, chiffré, jamais dans le dépôt. Il faut chercher dans la console.

## 2. Tous les chemins par lesquels un message arrive (et comment les reconnaître)

Presque tout aboutit à UNE table, `Submission` (`prisma/schema.prisma:493`), adresse chiffrée + empreinte
`contactEmailHash` (`:523`, index `:601`). On reconnaît le chemin à `source` (`:543`, enum `:59-65`),
à `type` (enum `:45-52`) et à `details.unifiedType` / `details.origine`.

| Chemin                                                                | Création                                                                                                                            | Signature en base                                                                      |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Formulaire de contact unifié (`/contact`, pages collaborateur, devis) | `src/features/unified-contact/traiter.ts:319`                                                                                       | `source` = `form`/`contact_page` ou nul ; `details.unifiedType` = type choisi (`:331`) |
| Chatbot (outil `capturer_lead`)                                       | `src/server/chatbot/tools/capturer-lead.ts:127`                                                                                     | `source = "chatbot"` (`:137`)                                                          |
| Simulateur ROI                                                        | `src/features/roi-report/actions.ts:153`                                                                                            | `details.unifiedType = "simulateur_roi"` (`:134`)                                      |
| Candidature apporteur (tunnel sans CV)                                | `src/features/commercial-application/actions.ts:327`                                                                                | `details.unifiedType = "recrutement"` (`:350`)                                         |
| Apporteur : capture / VSL / premier contact / saisie manuelle         | `commercial-application/capture-actions.ts:145`, `lead-vsl-actions.ts:386`, `lead-actions.ts:165`, `saisie-manuelle-actions.ts:182` | `unifiedType = "recrutement"`                                                          |
| Apporteur né d'une candidature à une offre                            | `src/features/admin-job-applications/fiche-apporteur-depuis-candidature.ts:133`                                                     | `details.origine` (`:150`)                                                             |
| Apporteur né d'une réservation Calendly                               | `src/server/calendly/fiche-rendez-vous-apporteur.ts:47`                                                                             | `source = "import"` (`:56`), `details.origine` (`:63`)                                 |
| Candidature à une offre d'emploi                                      | table `JobApplication` (`schema.prisma:10540`, `emailHash` `:10587`)                                                                | canal « Candidature »                                                                  |
| Rendez-vous Calendly (hors apporteur)                                 | table `CalendlyEvent` (`schema.prisma:4709`, `inviteeEmail` `:4724`)                                                                | canal « Appel réservé » ; lien manuel `linkedSubmissionId` (`:4787`)                   |
| Conversation chatbot SANS capture                                     | `ChatConversation` (`schema.prisma:5169`, `contactEmail` `:5226`)                                                                   | écran « Chatbot », pas la boîte                                                        |
| Avis client                                                           | `CustomerReview` (`schema.prisma:1378`, `contactEmailEnc` `:1427`)                                                                  | écran « Avis », pas la boîte                                                           |
| Demande de podcast                                                    | `PodcastRequest` (`emailHash` `schema.prisma:13107`)                                                                                | canal « Podcast »                                                                      |
| Réponse e-mail relevée dans Zoho                                      | `SubmissionInboundReply` (`schema.prisma:716`) et `JobApplicationInboundReply` (`:11047`)                                           | **seulement** apporteurs invités et candidats (voir piège 1)                           |

La boîte « Tout » réunit 4 canaux : Appel réservé, Message, Candidature, Podcast
(`src/features/admin-inbox/types.ts:57-62`, page `contacts/page.tsx:3-4`).

**Le plus probable pour Mme R.** : formulaire de contact unifié (le seul qui envoie une alerte Telegram
avec le message entier, `traiter.ts:474-488`). Si Will a reçu l'alerte « Clients » sur Telegram, c'est ce chemin.

## 3. Marche à suivre pour Will (français simple)

1. Ouvrir la console, menu **Contacts** → onglet **À traiter** : la liste des messages sans réponse
   (`contacts/a-traiter/page.tsx:2-9`). Mme R. y est en haut si personne n'a encore répondu.
2. Sinon, onglet **Tout**, filtre **Message**, et regarder les lignes d'aujourd'hui (le nom est affiché, déchiffré).
3. Pas trouvée ? Filtre **Appel réservé** (elle a peut-être pris rendez-vous), puis l'écran **Chatbot**
   (conversation sans formulaire), puis **Candidatures**.
4. Cliquer sa ligne : la fiche de la demande s'ouvre. En haut : **Répondre**, et, si elle a d'autres traces,
   **Voir la personne · N autres traces** (`submissions/_v2/SubmissionDetailContent.tsx:232-238`).
5. Dernier recours, demander à un technicien la requête du § 4 (elle ne montre ni nom ni adresse).

## 4. Retrouver ses traces par l'empreinte de l'e-mail (lecture seule, sans PII en sortie)

L'empreinte est un HMAC de l'adresse normalisée (`src/lib/security/email-hash.ts:65-80`), clé
`PII_EMPREINTE_SECRET`, sinon `PII_ENCRYPTION_KEY` (`src/lib/security/empreinte-secret.ts:26-31`).
**Elle ne se calcule donc QUE dans le conteneur app de prod** (clé de dev ⇒ empreinte fausse, et l'outil lève en prod).
`scripts/rgpd-rechercher-personne.ts` existe mais **affiche les données en clair** (`:28-29`) : ne pas l'utiliser ici.

À lancer dans le conteneur app (dossier de travail `/root/travaux-claude/…`, jamais `/tmp`), adresse passée
par variable d'environnement pour qu'elle n'entre pas dans l'historique du shell :

```ts
// trouver-par-empreinte.ts : lecture seule, n'imprime que des identifiants, dates et compteurs.
import { PrismaClient } from "../prisma/generated/client";
import { hashEmailForLookup } from "../src/lib/security/email-hash";
const p = new PrismaClient();
const h = hashEmailForLookup(process.env.ADRESSE_CHERCHEE);
if (!h) throw new Error("ADRESSE_CHERCHEE vide");
const [subs, cands, podcasts, reponses] = await Promise.all([
  p.submission.findMany({
    where: { contactEmailHash: h },
    select: {
      id: true,
      type: true,
      source: true,
      status: true,
      submittedAt: true,
      deletedAt: true,
    },
    orderBy: { submittedAt: "desc" },
  }),
  p.jobApplication.findMany({ where: { emailHash: h }, select: { id: true, createdAt: true } }),
  p.podcastRequest.count({ where: { emailHash: h } }),
  p.submissionInboundReply.count({ where: { fromEmailHash: h } }),
]);
console.log(
  JSON.stringify({ empreinte: h.slice(0, 8) + "…", subs, cands, podcasts, reponses }, null, 1),
);
console.log(`Fiche personne : /fr/<adminPrefix>/contacts/personne/${h}`);
await p.$disconnect();
```

Lancer : `read -rs ADRESSE_CHERCHEE && export ADRESSE_CHERCHEE && node_modules/.bin/tsx trouver-par-empreinte.ts`.
Puis ouvrir `/fr/<adminPrefix>/contacts/messages/<id>` pour chaque `id`. Supprimer le script en partant.
⚠️ `CalendlyEvent`, `ChatConversation` et `CustomerReview` n'ont **pas** d'empreinte : invisibles pour ce script
(seul un balayage déchiffrant les atteint, c'est-à-dire le script RGPD en clair).
⚠️ La fiche personne (`contacts/personne/[empreinte]`) ne lit que `Submission`, `JobApplication` et les rencontres
(`src/features/personne/fiche-personne.ts:139-180`) : ni Calendly, ni chatbot, ni avis (contrainte du besoin 5).

## 5. Où s'affiche « Créer en client » (en réalité « Convertir en client »)

Le libellé exact « Créer en client » n'existe nulle part. Le geste réel :

- **Fiche d'une demande** (`contacts/messages/[id]` → `submissions/_v2/SubmissionDetailContent.tsx:242-258`) :
  - « **Convertir en client** » (`:257`) si l'adresse ne correspond à aucun client Qualiopi : lien vers
    `qualiopi/clients/new?fromSubmission=<id>`, formulaire pré-rempli (`qualiopi/clients/new/page.tsx:35`) ;
  - « **Créer le devis · <société>** » (`:250`) si un client a déjà la même adresse (`findClientByEmail`, `:112-115`),
    pour éviter le doublon (commentaire `:101-105`, relevé P1-09) ;
  - rien sur un apporteur (`:106-111`, test `__tests__/la-fiche-apporteur-ne-propose-rien-de-client.spec.tsx:135`).
- `qualiopi/entrees` n'affiche plus ces actions : redirection 308 vers la boîte (`qualiopi/entrees/page.tsx:20-21`).
- Ailleurs, « Créer le client » est le bouton du formulaire lui-même (`components/admin/qualiopi/ClientForm.tsx:470`,
  `VenteWizard.tsx:814`), et « + Nouveau client » la liste Qualiopi (`qualiopi/clients/page.tsx:146,321`).

Pourquoi il existe : la fiche client Qualiopi est une table à part, saisie à la main. Or la règle de Will est déjà
codée ailleurs : « un prospect passe en client lorsqu'un devis est signé » (`src/features/dossier-client/devis-signe-fait-client.ts:2`),
ou par facture hors console (`dossier-client/__tests__/facture-hors-console.spec.ts:2`). Le besoin 7 revient à
retirer le bouton `:252-258` et à créer la fiche au premier devis, sans toucher à la règle apporteur (`:106-111`).

## 6. Pièges à signaler au plan global

1. **La réponse de Mme R. ne reviendra PAS dans la console aujourd'hui.** La réponse de Will part avec
   `Reply-To: contact@axion-ia.com` (`src/server/queue/workers/email-worker.ts:1169,1224`) ; le relevé Zoho
   (toutes les 15 min) ne garde QUE les messages d'une fiche **apporteur invitée**
   (`src/features/commercial-application/reponses-entrantes-apporteur.ts:14-19,218-234`) et des candidats
   (`admin-job-applications/reponses-entrantes-candidature.ts`). Elle restera dans Zoho Mail. Besoin 2 = nouveau relevé.
2. **Le relevé ne garde que 300 caractères chiffrés, sans pièces jointes** (`schema.prisma:701-712,724`) :
   choix de minimisation documenté ; le « fil complet » (besoin 2) le remet en cause, décision RGPD de Will à prendre.
3. **Telegram reçoit aujourd'hui nom, e-mail, téléphone et message entier** (`traiter.ts:479-487`, décision du 15/10).
   Le besoin 4 (aucune donnée personnelle) doit porter sur la NOUVELLE alerte « réponse reçue » : ne pas copier ce gabarit.
4. **L'empreinte se rattache par adresse exacte** : si Mme R. répond depuis une autre adresse (perso/pro),
   aucun rattachement. La fiche personne normalise plusieurs adresses (`fiche-personne.ts:41,69`) : s'en servir.
5. **Le bouton « Voir la personne » n'apparaît que s'il y a d'autres traces** (`SubmissionDetailContent.tsx:232`) :
   pour un premier contact comme Mme R., aucun accès à sa fiche personne depuis la demande.
6. **Contrat app↔worker** : un nouveau gabarit de réponse « de marque » doit porter `gabaritRepli` et
   le worker doit le connaître avant l'app (AGENTS.md, D8b et lot S3) ; jamais de retour arrière du worker sous #2057.
7. Éviter de répondre à Mme R. depuis Zoho ET depuis la console : seul l'envoi console est historisé
   (`SubmissionReply`, `schema.prisma:618`) ; un envoi Zoho n'est visible que via `EmailZohoEnvoye` (`:671`).
