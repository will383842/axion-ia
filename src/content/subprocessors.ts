// SSOT sous-processeurs RGPD — Sprint X.17 / Booking V1 + Audit B5 RGPD 2026-05-15.
//
// Tableau public de transparence (RGPD art. 28 + 30 + 13.1.e). Liste exhaustive
// des sous-traitants ayant accès à des données personnelles, techniques OU
// éditoriales (content-gen prompts + KB chunks publics) de l'app Axion-IA.
//
// Critères inclusion : tout tiers qui PROCESSE des données client (PII ou
// pseudonymisées) OU des données éditoriales (prompts content-gen, queries
// research), que ce soit côté infrastructure, côté logique applicative, ou
// DANS LE NAVIGATEUR DU VISITEUR (script tiers, iframe, embed, preconnect).
//
// ⚠️ Ce critère n'a jamais été le problème — Clarity et Turnstile, tous deux
// 100 % navigateur, y figurent depuis toujours. La VRAIE cause de l'omission de
// Calendly est chronologique : cette SSOT a été figée le 2026-05-15, et toute
// la chaîne Calendly a atterri le 2026-05-26, onze jours plus tard. Rien ne
// forçait la mise à jour. C'est
// `src/content/__tests__/subprocessors-coherence.spec.ts` qui empêche désormais
// la récidive — pas la formulation ci-dessus. Il est adossé à `src/lib/csp.ts`,
// seul goulot qu'un tiers ne peut pas contourner pour charger.
//
// Auto-hébergés (DocuSeal, Plausible, Uptime Kuma) : pas des sous-traitants
// externes au sens RGPD (Axion-IA est seule responsable), mais référencés en
// transparence (Hetzner DE = hébergement physique). MailWizz/PowerMTA n'existe
// pas aujourd'hui : son statut se décidera à l'ADR 0052 §h.2 (qui l'exploite).
//
// Cette SSOT est la SOURCE UNIQUE de vérité publique sous-processeurs. La page
// `politique-confidentialite` (`src/content/legal.ts`) en cite seulement un
// résumé court avec un lien vers `/sous-processeurs` — fin de la divergence
// historique entre les 2 sources (audit B5 P0-1).
//
// Pour le registre interne RGPD art. 30 avec statut signature DPA, voir
// `axionia/_AUDIT/DPA-REGISTER.md`.

import { ETAT_COMPTES_RENDUS_VISIO } from "@/server/visio/visio-annonce";
import { donneesMeet, stockageSonCloudflare } from "./visio-annonce-textes";

/**
 * Date de dernière mise à jour de la SSOT sous-processeurs (RGPD art. 13.1.e
 * — bonne pratique transparence). Affichée en haut de `/sous-processeurs`.
 * Update à chaque ajout/modification d'entrée.
 */
export const SUBPROCESSORS_LAST_UPDATED = "2026-11-19" as const;

export type TransferFramework =
  "intra_eu" | "scc" | "adequacy_decision" | "self_hosted_eu" | "sans_donnee_personnelle";

export interface Subprocessor {
  /** Nom commercial. */
  name: string;
  /** Localisation siège social. */
  location: string;
  /** Localisation des serveurs / traitement effectif. */
  serversLocation: string;
  /** Finalité du traitement (1 phrase). */
  purposeFr: string;
  purposeEn: string;
  /** Catégories de données traitées. */
  dataCategoriesFr: string;
  dataCategoriesEn: string;
  /** Base légale RGPD (art. 6 §1). */
  legalBasis: "6.1.b_contract" | "6.1.f_legitimate_interest" | "6.1.a_consent";
  /** DPA signé / disponible. */
  dpaStatus:
    | "signed"
    | "auto_signable_dashboard"
    | "self_hosted_no_dpa"
    | "pending"
    /**
     * Sans objet : le tiers ne reçoit AUCUNE donnée personnelle (une empreinte SHA-256 non
     * réversible, sans nom ni adresse) — il n'y a donc pas de contrat de sous-traitance à signer
     * (RGPD art. 28 ne s'applique pas). À n'utiliser que pour un flux qui le démontre ; jamais pour
     * contourner la garde « aucun sous-traitant ACTIF avec un DPA en attente ».
     */
    | "not_required";
  /** Cadre transfert international. */
  transferFramework: TransferFramework;
  /**
   * Catégorie fonctionnelle. Affichée en regroupement visuel sur la page
   * publique pour distinguer infrastructure CORE vs services applicatifs vs
   * content-gen IA.
   */
  category:
    | "core_infra"
    | "payments"
    | "communications"
    | "analytics_obs"
    | "content_gen_ai"
    | "meeting_ai";
  /**
   * Statut d'activation effectif en prod. `active` = le code envoie
   * effectivement des données au provider aujourd'hui. `pending_activation` =
   * intégration codée mais clé API absente de Coolify env → aucun flux data
   * réel (cas content-gen IA tant que Will n'a pas signé les DPA).
   * `historique` = plus aucune nouvelle donnée n'est envoyée ; seules des données
   * anciennes sont conservées (aucune entrée aujourd'hui : DocuSeal reste `active`, il sert
   * aux contrats d'apporteurs ; seul son usage pour les devis est historique).
   */
  activationStatus: "active" | "pending_activation" | "historique";
  /**
   * Vrai pour un procédé interne d'Axion-IA, qui ne confie aucune donnée à un tiers : il est
   * déclaré en transparence mais NE COMPTE PAS dans le total « N sous-traitants ».
   */
  sansSousTraitant?: true;
  /** Lien DPO / documentation publique du sous-processeur. */
  documentationUrl?: string;
}

export const SUBPROCESSORS: ReadonlyArray<Subprocessor> = [
  // ───────────────────────────── core infrastructure
  {
    name: "Hetzner Online GmbH",
    location: "Gunzenhausen, Allemagne (UE)",
    serversLocation: "Frankfurt + Nuremberg, Allemagne (UE)",
    // 🔴 Corrigé le 2026-09-20 : « stockage objet » se lisait comme les pièces de
    // l'organisme, alors qu'elles sont sur Cloudflare R2. Qui cherchait ses
    // documents lisait le mauvais sous-traitant.
    purposeFr:
      "Hébergement applicatif (VPS), base PostgreSQL, Redis, et miroir de sauvegarde chiffré (Storage Box). Ses disques portent aussi les fichiers déposés par les personnes : CV reçus par candidature, documents de la console, médias des avis. En revanche, les pièces produites par l'organisme — conventions, attestations, factures, signatures, relevés de connexion — ne sont pas ici : elles sont sur Cloudflare R2.",
    purposeEn:
      "Application hosting (VPS), PostgreSQL database, Redis, and an encrypted backup mirror (Storage Box). Its disks also hold the files people upload: CVs received with job applications, console documents, review media. The documents produced by the training provider — agreements, certificates, invoices, signatures, connection reports — are not here: they are on Cloudflare R2.",
    dataCategoriesFr:
      "Toutes les données techniques et personnelles transitant par l'app (Submissions, Bookings, Payments, Invoices…).",
    dataCategoriesEn:
      "All technical and personal data flowing through the app (Submissions, Bookings, Payments, Invoices…).",
    legalBasis: "6.1.b_contract",
    dpaStatus: "signed",
    transferFramework: "intra_eu",
    category: "core_infra",
    activationStatus: "active",
    documentationUrl: "https://www.hetzner.com/legal/data-privacy-faq",
  },
  {
    name: "Cloudflare Inc.",
    location: "San Francisco, USA",
    // 🔴 Précisé le 2026-09-20, sur constat de Will au tableau de bord (les
    // deux compartiments R2 relevés un par un). « Traitement EU pour zone UE »
    // décrivait le CDN, et se lisait comme une garantie de résidence pour le
    // stockage : il n'y en a aucune. Les compartiments portent une INDICATION
    // de région, pas une juridiction — celle-ci se choisit à la création et ne
    // se change plus. Ce qui protège ici, ce sont les clauses contractuelles
    // types, pas la géographie.
    //
    // 🔑 Et ce champ décrit une LOCALISATION, rien d'autre. Une première
    // rédaction y ajoutait « transfert encadré par les clauses contractuelles
    // types » — une garantie que le DPA porte. Au moment de cette rédaction, on
    // croyait le DPA non accepté ; il l'était depuis le 2026-05-09. La phrase
    // reste néanmoins RETIRÉE : ce champ décrit une localisation, et une
    // garantie juridique n'a pas à y être répétée alors qu'elle a son propre
    // champ, qui peut évoluer sans lui. Les garanties ont leurs propres champs,
    // `transferFramework` et `dpaStatus`, affichés séparément et à jour.
    serversLocation:
      "Réseau global edge pour le CDN. Stockage : deux compartiments avec indication de région Europe (Ouest et Est), sans juridiction européenne garantie.",
    // 🔴 **R2 AJOUTÉ LE 2026-09-20.** Cette entrée n'a longtemps déclaré que le
    // réseau — CDN, DNS, Turnstile — alors que **Cloudflare R2 héberge les
    // pièces elles-mêmes** : conventions, convocations, attestations, factures,
    // exemplaires signés, IMAGES DE SIGNATURE manuscrite et relevés de
    // connexion nominatifs. La page se disait « liste exhaustive » en taisant
    // le seul tiers qui détient les documents des stagiaires.
    //
    // Deux choses avaient rendu l'omission invisible :
    //   · l'entrée Hetzner ci-dessus s'attribuait le « stockage objet » — c'est
    //     là qu'un lecteur allait chercher, et il trouvait le mauvais nom ;
    //   · aucune variable `R2_*` n'ÉTAIT déclarée dans `src/env.ts`, alors que
    //     la garde `sous-traitants-serveur.spec.ts` dérive sa liste de ce
    //     fichier : le tiers lui était invisible. Même angle mort que ZeptoMail.
    // Les deux sont corrigés dans la même livraison — les six variables sont
    // désormais déclarées, et le filtre de la garde reconnaît leur forme.
    purposeFr:
      "CDN, protection anti-DDoS, Bot Fight, DNS, Turnstile (anti-bot, sans cookie). Et stockage objet R2 : c'est Cloudflare qui héberge les pièces produites par l'organisme — conventions, convocations, feuilles d'émargement, attestations, certificats, devis, factures et avoirs, exemplaires signés, supports pédagogiques —, les images de signature manuscrite, et les relevés de connexion des sessions à distance. Les sauvegardes y sont également déposées, chiffrées avant envoi : bases de données, cache, statistiques d'audience, service de signature, banque d'images, et les fichiers déposés dans la console — dont les CV reçus par candidature et les médias des avis.",
    purposeEn:
      "CDN, anti-DDoS protection, Bot Fight, DNS, Turnstile (no-cookie anti-bot). Plus R2 object storage: Cloudflare hosts the documents the training provider produces — agreements, invitations, attendance sheets, certificates, quotes, invoices and credit notes, signed counterparts, course materials —, handwritten signature images, and the connection reports of remote sessions. Backups are stored there too, encrypted before upload: databases, cache, audience statistics, signature service, image bank, and the files uploaded through the console — including CVs received with job applications and review media.",
    dataCategoriesFr:
      "Pour le réseau : adresses IP visiteur, user-agent, requêtes HTTP, sans cookie publicitaire. Pour le stockage : le contenu des pièces, donc l'identité des stagiaires, des formateurs et des clients, leurs coordonnées, les montants facturés, le tracé de leur signature manuscrite et leurs heures de connexion. Aucun objet n'est servi publiquement par l'application : chaque accès passe par un lien signé de durée limitée." +
      // Chantier visio (PR 8, T18) — le son des rendez-vous, chiffré, le temps
      // d'être transcrit. Chaîne vide tant que l'annonce n'est pas active.
      stockageSonCloudflare("fr"),
    dataCategoriesEn:
      "For the network: visitor IP addresses, user-agent, HTTP requests, no advertising cookies. For storage: the contents of the documents — the identity of trainees, trainers and clients, their contact details, invoiced amounts, their handwritten signature stroke and their connection times. No object is served publicly by the application: every access goes through a time-limited signed link." +
      stockageSonCloudflare("en"),
    legalBasis: "6.1.f_legitimate_interest",
    // 🟢 2026-09-20 — **LE DPA EST ACCEPTÉ**, confirmé par Will. Cette ligne
    // portait `auto_signable_dashboard`, c'est-à-dire « acceptable en un
    // clic » — pas « accepté ». La notice publique annonçait donc moins que
    // la réalité, et le registre listait en tête de ses restes une action
    // déjà faite.
    //
    // 🔑 L'écart joue ici EN DÉFAVEUR de l'organisme : il est en règle et ses
    // propres documents disent le contraire. Un registre art. 30 qui
    // sous-déclare sa conformité est aussi faux qu'un registre qui la
    // sur-déclare, et c'est la pièce qu'un auditeur ouvre en premier.
    //
    // ⚠️ Le DPA Cloudflare couvre TOUS les services du compte, donc **aussi
    // R2** : ce n'est plus un DPA « CDN ». C'est lui qui porte les clauses
    // contractuelles types du transfert hors UE.
    //
    // 📅 Accepté le **2026-05-09**. La date n'a PAS été fournie par Will, qui
    // ne s'en souvenait pas : elle était dans `docs/runbooks/R28-dpa-renewal.md`
    // — un TROISIÈME registre, que je n'avais pas ouvert. Une première
    // rédaction inscrivait « date non retrouvée » après avoir renoncé trop
    // vite. Chercher dans le dépôt avant de déclarer une information perdue.
    dpaStatus: "signed",
    transferFramework: "scc",
    category: "core_infra",
    activationStatus: "active",
    documentationUrl: "https://www.cloudflare.com/cloudflare-customer-dpa/",
  },
  // ───────────────────────────── paiements & contrats
  {
    name: "Stripe Payments Europe Ltd",
    location: "Dublin, Irlande (UE)",
    serversLocation: "UE (Dublin, Frankfurt) + USA (réplication)",
    purposeFr:
      "Traitement des paiements (Stripe Checkout, webhooks), Stripe Radar anti-fraude, gestion des remboursements.",
    purposeEn: "Payment processing (Stripe Checkout, webhooks), Stripe Radar anti-fraud, refunds.",
    dataCategoriesFr:
      "Email, nom, montants facturés/payés, numéro de facture, métadonnées booking. PAS de numéro de carte (Stripe-hosted).",
    dataCategoriesEn:
      "Email, name, billed/paid amounts, invoice number, booking metadata. NO card number (Stripe-hosted).",
    legalBasis: "6.1.b_contract",
    dpaStatus: "auto_signable_dashboard",
    transferFramework: "scc",
    category: "payments",
    // 🔴 « active » ÉTAIT FAUX, dans un document juridique PUBLIÉ (2026-08-04).
    //
    // Cette page déclare aux personnes concernées qui traite leurs données.
    // Stripe y figurait comme sous-traitant ACTIF « traitement des paiements,
    // Radar anti-fraude, remboursements » — alors qu'il ne traite rien :
    //   · `STRIPE_ENABLED` n'est pas posé en production → `isStripeConfigured()`
    //     renvoie false, aucun paiement ni remboursement n'est émis ;
    //   · le flux qu'il servait a été remplacé par Calendly ;
    //   · 0 ligne dans `payments`, `bookings` et `stripe_webhook_events`.
    // Aucune donnée personnelle ne lui a jamais été transmise.
    //
    // Sur-déclarer un sous-traitant n'expose personne, mais c'est une
    // affirmation fausse dans une notice publique : elle égare une personne qui
    // exerce ses droits et un auditeur qui vérifie le registre. Le statut
    // `pending_activation` dit exactement la situation — son propre libellé
    // affiché est « intégration codée ; activation conditionnée à la signature
    // du DPA et à l'ajout de la clé API ».
    //
    // ⚠️ À repasser à « active » en même temps que `STRIPE_ENABLED=true`.
    activationStatus: "pending_activation",
    documentationUrl: "https://stripe.com/legal/dpa",
  },
  {
    name: "DocuSeal Community (self-hosted)",
    location: "Hébergement Hetzner Allemagne (UE)",
    serversLocation: "Frankfurt, Allemagne (UE)",
    purposeFr:
      "Signature électronique des contrats d'apporteurs : usage actif. Devis : usage historique, un seul devis a été signé par ce procédé (avant le 30/07/2026), conservé ; les nouveaux devis se signent par le procédé interne d'Axion-IA. Auto-hébergé sur notre infrastructure en Allemagne — pas de SaaS tiers.",
    purposeEn:
      "Electronic signature of referral-partner contracts: active use. Quotes: historical use only — a single quote was signed with this tool (before 30 July 2026) and is kept; new quotes are signed through Axion-IA's in-house process. Self-hosted on our infrastructure in Germany — no third-party SaaS.",
    dataCategoriesFr:
      "Contrats d'apporteurs : nom, e-mail et signature des signataires, contenu signé, journal d'audit (horodatage, adresse IP, navigateur), empreinte du PDF. Devis historique (un seul) : nom et e-mail du signataire, contenu signé, horodatage, empreinte du PDF.",
    dataCategoriesEn:
      "Referral-partner contracts: signers' name, email and signature, signed content, audit log (timestamp, IP address, browser), PDF fingerprint. Historical quote (a single one): signer's name and email, signed content, timestamp, PDF fingerprint.",
    legalBasis: "6.1.b_contract",
    dpaStatus: "self_hosted_no_dpa",
    transferFramework: "self_hosted_eu",
    category: "payments",
    activationStatus: "active",
    documentationUrl: "https://www.docuseal.com",
  },
  {
    name: "Signature maison Axion-IA (procédé de signature électronique interne)",
    location: "Axion-IA (France) — procédé interne, sans sous-traitant",
    serversLocation: "Base de données sur Hetzner (Allemagne, UE) ; pièces sur Cloudflare R2 (UE)",
    purposeFr:
      "Signature électronique des devis et documents contractuels par un procédé développé par Axion-IA, sans prestataire de signature tiers. Le contrat est formé lorsqu'Axion-IA a contresigné.",
    purposeEn:
      "Electronic signature of quotes and contractual documents through a process built by Axion-IA, with no third-party signature provider. The contract is formed once Axion-IA has countersigned.",
    dataCategoriesFr:
      "Adresse IP hachée, image de signature, identité du signataire (nom et fonction saisis, adresse électronique à laquelle est envoyé le code à usage unique), empreintes du document signé et du texte des CGV acceptées. Le code à usage unique est conservé haché et n'est jamais lisible après son envoi.",
    dataCategoriesEn:
      "Hashed IP address, signature image, signer's identity (name and position entered, email address to which the one-time code is sent), fingerprints of the signed document and of the accepted terms of sale. The one-time code is stored hashed and is never readable after it has been sent.",
    legalBasis: "6.1.b_contract",
    dpaStatus: "self_hosted_no_dpa",
    transferFramework: "self_hosted_eu",
    category: "payments",
    activationStatus: "active",
    sansSousTraitant: true,
  },
  {
    // Autorité désignée le 19/11/2026 : FreeTSA ; seule une empreinte SHA-256 est transmise.
    // Lot 4 bis (2026-11-07) — horodatage RFC 3161 des signatures de devis. Service GRATUIT : aucun
    // contrat payant, aucun compte. Ce qui part : UNE empreinte SHA-256 (64 caractères) et un nombre
    // aléatoire — ni nom, ni adresse, ni montant. L'autorité est CONFIGURABLE (`HORODATAGE_TSA_URL`, HTTPS
    // obligatoire en production) et il n'y en a AUCUNE par défaut (audit sécurité, 2026-11-07) : l'horodatage
    // reste coupé tant que l'exploitant n'en a pas choisi une. Au choix, cette entrée (nom, localisation,
    // cadre de transfert) est à compléter dans la même PR, et le statut à repasser à « active ».
    name: "FreeTSA (freetsa.org) — autorité d'horodatage RFC 3161 (service gratuit)",
    location: "Wurtzbourg, Allemagne",
    serversLocation: "États-Unis (Los Angeles, relevé du 19/11/2026)",
    purposeFr:
      "Horodatage (norme RFC 3161) du sceau d'une signature de devis : l'autorité atteste que l'empreinte du sceau existait à l'instant indiqué. Service gratuit, sans contrat. Si l'autorité est injoignable, la signature reste valable et le jeton est redemandé plus tard.",
    purposeEn:
      "Timestamping (RFC 3161 standard) of a quote signature's seal: the authority attests that the seal's fingerprint existed at the stated time. Free service, no contract. If the authority is unreachable, the signature stays valid and the token is requested again later.",
    dataCategoriesFr:
      "Une empreinte numérique SHA-256 du sceau de la signature (64 caractères hexadécimaux, non réversible) et un nombre aléatoire à usage unique. Aucun nom, aucune adresse électronique, aucun montant ni document n'est transmis.",
    dataCategoriesEn:
      "A SHA-256 digital fingerprint of the signature seal (64 hexadecimal characters, not reversible) and a one-time random number. No name, email address, amount or document is transmitted.",
    legalBasis: "6.1.b_contract",
    dpaStatus: "not_required",
    transferFramework: "sans_donnee_personnelle",
    category: "core_infra",
    activationStatus: "active",
    documentationUrl: "https://freetsa.org/index_en.php",
  },
  // ───────────────────────────── communications & géo
  {
    // 🔴 `D9-5-10` — OMIS de cette liste jusqu'au 2026-08-20, pendant que la page
    // se déclarait « liste exhaustive » (RGPD art. 13.1.e). Et pas n'importe
    // lequel : le relais qui achemine **TOUS** les e-mails du site — convocations,
    // attestations, liens d'émargement, accusés RGPD. Chaque envoi lui confie
    // l'adresse du destinataire et le corps complet du message.
    //
    // 🔑 POURQUOI LA GARDE EXISTANTE NE POUVAIT PAS LE VOIR.
    // `subprocessors-coherence.spec.ts` est adossé à `src/lib/csp.ts` — décrit
    // comme « seul goulot qu'un tiers ne peut pas contourner pour charger ».
    // C'est vrai des tiers qui chargent DANS LE NAVIGATEUR, et faux de tous les
    // autres : un relais SMTP appelé depuis le worker ne traverse aucune CSP.
    // La garde ne couvrait donc qu'une moitié de la surface, et rien ne le
    // disait. `sous-traitants-serveur.spec.ts` couvre désormais l'autre moitié,
    // adossée aux variables d'environnement serveur de `src/env.ts`.
    name: "Zoho Corporation (ZeptoMail)",
    location: "Groupe Zoho — service souscrit sur la région UE",
    serversLocation: "Union européenne (`smtp.zeptomail.eu`)",
    purposeFr:
      "Relais SMTP transactionnel : achemine la totalité des e-mails sortants du site (convocations, conventions, attestations, liens d'émargement, accusés de demande RGPD, notifications internes). Depuis le 2026-09-27, l'application lit aussi, en lecture seule, la boîte Zoho Mail contact@axion-ia.com pour y reconnaître les réponses des candidats apporteurs à leur invitation et, dans le dossier des messages envoyés, les e-mails écrits à la main à une personne déjà connue, pour les ranger dans son historique (date, objet, court extrait ; jamais les pièces jointes).",
    purposeEn:
      "Transactional SMTP relay: carries every outbound email from the site (invitations, agreements, certificates, attendance links, GDPR acknowledgements, internal notifications). Since 2026-09-27, the application also reads, read-only, the Zoho Mail mailbox contact@axion-ia.com to recognise replies from business introducer candidates to their invitation and, in the sent-messages folder, emails written by hand to a person we already know, to file them in that person's history (date, subject, short excerpt; never attachments).",
    dataCategoriesFr:
      "Adresse e-mail du destinataire et CORPS COMPLET du message : nom et prénom, intitulé et dates de formation, numéros de pièces, liens personnels d'accès. Aucune minimisation possible — c'est le message lui-même qui transite. Pour la lecture de la boîte : expéditeur, date, objet et résumé du corps des messages reçus ; seuls l'objet et un court extrait des réponses reconnues sont conservés. Alertes internes de demandes de clients (nom, entreprise, téléphone, adresse e-mail, message complet, date du rendez-vous), envoyées à la boîte contact@ de l'organisme (intérêt légitime : répondre vite).",
    dataCategoriesEn:
      "Recipient email address and FULL message body: first and last name, training title and dates, document numbers, personal access links. No minimisation possible — the message itself is what transits. For the mailbox reading: sender, date, subject and body summary of received messages; only the subject and a short excerpt of recognised replies are kept. Internal client-request alerts (name, company, phone number, email address, full message, appointment date), sent to the organisation's contact@ mailbox (legitimate interest: answering quickly).",
    legalBasis: "6.1.b_contract",
    dpaStatus: "signed",
    transferFramework: "intra_eu",
    category: "communications",
    activationStatus: "active",
    documentationUrl: "https://www.zoho.com/privacy.html",
  },
  {
    name: "Telegram FZ-LLC",
    location: "Dubaï, Émirats Arabes Unis (hors UE)",
    serversLocation: "Émirats Arabes Unis + edge global",
    purposeFr:
      "Notifications administratives via Bot API à destination du gérant : alertes d'exploitation, et signalement immédiat des demandes entrantes avec un lien vers la fiche dans la console.",
    purposeEn: "Admin notifications via Bot API to the manager (operations alerts).",
    // 🔴 `D6-5-C2` (2026-08-20) — cette ligne affirmait « PII minimisée : email
    // partiel, initiales, téléphone partiel ». C'était FAUX pour l'essentiel du
    // trafic, et c'est une page LÉGALE : elle est ce qu'un contrôle lit en
    // premier, et ce sur quoi une personne concernée fonde ses droits.
    //
    // La minimisation ne s'applique qu'à la demande RGPD (`redactName` /
    // `redactEmail`, corrigé le 2026-08-20). Pour les formulaires de contact,
    // devis, candidatures et rendez-vous — soit une quinzaine de catégories —
    // `notifications/format.ts` transmet nom, e-mail, téléphone et le message
    // ENTIER, en clair.
    //
    // 🔑 Depuis le 11/10/2026, les alertes courantes suivent une règle réduite : prénom +
    // initiale du nom, et un lien vers la fiche console (`notifications/personne.ts`).
    // Le garde-fou `telegram-sans-coordonnees-personnelles.spec.ts` le vérifie sur tout `src/`.
    //
    // 🔑 Décision du fondateur 14/11/2026 (« toutes les informations possibles via Telegram ») :
    // les salons DÉDIÉS reçoivent le contenu COMPLET — salon « Clients » (`format-clients.ts`) ;
    // Calendly de tout type (candidats apporteurs et formateurs compris), presse, investisseurs,
    // avis, podcast et conférences (`format-detail.ts`). Déclaré ici (art. 13-14) :
    // `sous-traitants-telegram-dit-vrai.spec.ts` contrôle les deux fichiers.
    // Doublon des demandes de clients (14/11/2026, `doublon-client.ts`) : la conversation PRIVÉE du
    // fondateur avec le robot (`TELEGRAM_CHAT_ID_PRIVE`) en reçoit nom, entreprise, téléphone,
    // e-mail et date du rendez-vous. Déclaré dans la phrase « Exception : demandes de clients ».
    // Les candidatures (emploi, vidéaste, apporteur, formateur) ne sont plus signalées
    // (`CATEGORIES_SANS_ALERTE`, `routing.ts`). Restent, minimisées, `CANDIDAT_SELF_ERASED`
    // (poste + heure) et `TRAINER_CHANGEMENT_DEMANDE` (identifiant court, nature, lien).
    dataCategoriesFr:
      "Données minimisées pour les alertes courantes ; contenu complet pour les demandes reçues, dans des groupes privés réservés au fondateur (voir ci-dessous). **Demandes RGPD** : initiales (`J. D.`) et référence du dossier. **Autres alertes** : prénom et initiale du nom (« Marie D. »), nom de l'entreprise, ville, provenance, montant ou statut, et un lien vers la fiche dans la console. Aucune adresse e-mail, aucun numéro de téléphone ni aucun contenu de message ne sont transmis. S'y ajoutent dates et identifiants techniques. **Candidatures** (emploi, vidéaste, apporteur d'affaires, formateur) : plus signalées par Telegram. Seul un message d'apporteur (réponse par e-mail ou demande d'aide depuis son espace) est signalé, dans un groupe dédié : prénom et initiale du nom, sujet et lien vers la fiche, sans contenu du message. Deux alertes restent, sans nom : la suppression de sa candidature par le candidat (intitulé du poste, date et heure) et une demande de changement de coordonnées d'un formateur (identifiant court de la fiche, nature de la demande — compte bancaire ou adresse — et lien vers la console ; ni nom, ni IBAN, ni adresse). **Exception : demandes de clients** (formulaires de demande, échanges avec l'assistant du site, réservations, annulations et reports de rendez-vous) : afin d'y répondre rapidement, le salon réservé du gérant reçoit le contenu complet de la demande — nom, entreprise, adresse e-mail, téléphone, ville, message et, pour une annulation, le motif indiqué. La conversation privée du fondateur avec le robot reçoit un résumé (nom, entreprise, téléphone, adresse e-mail, date du rendez-vous et lien de la fiche), avec notification sonore. **Autres exceptions : presse, investisseurs, invitations (conférences, podcast), avis et rendez-vous pris sur Calendly, y compris ceux des candidats apporteurs et des formateurs** : chacune de ces catégories part dans un groupe privé réservé au fondateur (podcast et conférences partagent le même), qui reçoit le contenu complet — nom, adresse e-mail, téléphone et message intégral ; pour un avis, l'auteur, la note, l'entreprise, le secteur, la ville, le service et le début du commentaire ; pour un rendez-vous Calendly, le lieu, les réponses au formulaire de réservation et, pour une annulation, qui annule et le motif indiqué. Si un groupe n'est pas ouvert, l'alerte part en forme réduite, sans coordonnées.",
    dataCategoriesEn:
      "Minimised data for routine alerts; full content for incoming requests, in private groups reserved to the founder (see below). **GDPR requests**: initials (`J. D.`) and case reference. **Other alerts**: first name and last-name initial (\"Marie D.\"), company name, city, origin, amount or status, and a link to the record in the admin console. No email address, phone number or message content is sent. Plus dates and technical identifiers. **Applications** (job, video editor, business introducer, trainer): no longer reported on Telegram. Only a message from an introducer (email reply or help request from their space) is reported, in a dedicated group: first name and last-name initial, subject and a link to the record, without the message content. Two alerts remain, without a name: an applicant deleting their own application (job title, date and time) and a trainer's request to change contact details (short file identifier, nature of the request — bank account or address — and a link to the console; no name, IBAN or address). **Exception: client requests** (request forms, conversations with the site assistant, appointment bookings, cancellations and reschedulings): so that they can be answered quickly, the manager's dedicated channel receives the full content of the request — name, company, email address, phone number, city, message and, for a cancellation, the reason given. The founder's private conversation with the bot receives a summary (name, company, phone number, email address, appointment date and a link to the record), with a sound notification. **Other exceptions: press, investors, invitations (conferences, podcast), reviews and appointments booked on Calendly, including those of business-introducer candidates and trainers**: each of these categories goes to a private group reserved to the founder (podcast and conferences share one), which receives the full content — name, email address, phone number and the whole message; for a review, the author, rating, company, sector, city, service and the start of the comment; for a Calendly appointment, the location, the answers to the booking form and, for a cancellation, who cancels and the reason given. If a group is not open, the alert is sent in reduced form, without contact details.",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "self_hosted_no_dpa",
    transferFramework: "scc",
    category: "communications",
    activationStatus: "active",
    documentationUrl: "https://telegram.org/privacy",
  },
  {
    // Omis de cette liste du 2026-05-26 au 2026-07-26 pendant que
    // /sous-processeurs se déclarait « exhaustive » (RGPD art. 13.1.e).
    name: "Calendly LLC",
    location: "Atlanta, Géorgie, États-Unis",
    serversLocation: "États-Unis (AWS) + edge Cloudflare",
    // 🔴 RÉÉCRIT LE 2026-08-28. Cette fiche décrivait l'architecture d'avant
    // l'ADR 0038 (2026-07-30) : « calendrier embarqué », « événements reçus côté
    // navigateur ». Les deux sont faux depuis un mois, et surtout ils TAISENT le
    // flux qui compte — c'est notre serveur qui interroge Calendly, avec notre
    // jeton, et qui en RÉCUPÈRE les coordonnées du prospect. Une notice publiée
    // au titre de l'art. 13 doit décrire le traitement réel, pas le précédent.
    purposeFr:
      "Prise de rendez-vous en ligne. Notre serveur interroge l'API de Calendly pour afficher les créneaux libres sur la page /appel — le navigateur du visiteur ne contacte pas Calendly à ce stade. Le visiteur qui clique un créneau est dirigé vers calendly.com, où il saisit ses coordonnées ; notre serveur récupère ensuite ces informations auprès de Calendly pour enregistrer le rendez-vous. En cas d'indisponibilité de l'API, un calendrier embarqué s'affiche à la place, après clic explicite du visiteur (art. 82 loi Informatique et Libertés).",
    purposeEn:
      "Online appointment booking. Our server queries Calendly's API to display available slots on the /appel page — the visitor's browser does not contact Calendly at that stage. A visitor who clicks a slot is taken to calendly.com to enter their details; our server then retrieves that information from Calendly to record the appointment. If the API is unavailable, an embedded calendar is shown instead, after an explicit click by the visitor (art. 82 French Data Protection Act).",
    dataCategoriesFr:
      "Nom, adresse email, téléphone et réponses aux questions du formulaire, saisis sur calendly.com puis récupérés par notre serveur ; adresse IP et user-agent, transmis à Calendly lorsque le visiteur se rend sur son site ou lorsque le calendrier de secours est chargé ; cookies déposés sur le domaine calendly.com dans ces deux cas, dont certains le sont par l'infrastructure edge de l'éditeur et non par l'éditeur lui-même.",
    dataCategoriesEn:
      "Name, email address, phone and answers to the form questions, entered on calendly.com then retrieved by our server; IP address and user-agent, disclosed to Calendly when the visitor reaches its site or when the fallback calendar is loaded; cookies set on the calendly.com domain in those two cases, some of which come from the publisher's edge infrastructure rather than from the publisher itself.",
    // 6.1.b et NON 6.1.a : réserver un appel de découverte relève des mesures
    // précontractuelles. Le consentement en jeu ici est celui de l'art. 82
    // (accès au terminal), instrument distinct — déclarer 6.1.a ouvrirait un
    // droit de retrait art. 7.3 sur les réservations déjà enregistrées.
    legalBasis: "6.1.b_contract",
    // `auto_signable_dashboard` = MÉCANISME (« DPA auto-signable »), pas
    // achèvement — même traitement que Cloudflare, Stripe et Sentry, dont le
    // DPA s'accepte aussi au dashboard.
    //
    // ✅ 2026-08-28 — WILL A ACCEPTÉ LE DPA sur calendly.com/dpa. La ligne 16 de
    // `_AUDIT/DPA-REGISTER.md` passe de « 🟡 à accepter » à « ✅ DPA accepté ».
    // Ce champ-ci ne bouge PAS : il nomme le mécanisme, qui reste le même
    // qu'avant l'acceptation. C'est le registre qui porte l'achèvement, et lui
    // seul — dupliquer l'état ici créerait deux dérivations d'un même fait, qui
    // finissent toujours par se contredire.
    //
    // NE PAS passer à "pending" : dans cette SSOT, "pending" n'est employé que
    // conjointement à `pending_activation`, or Calendly est bel et bien actif.
    // 🟢 2026-09-21 — **LE DPA EST ACCEPTÉ**, le 2026-08-28, confirmé par Will.
    // Ce champ portait `auto_signable_dashboard` : « acceptable en un clic »,
    // pas « accepté ». `_AUDIT/DPA-REGISTER.md` portait pourtant la bonne
    // information — et sa DATE — depuis le 2026-08-28 :
    //
    //   | 16 | Calendly LLC | … | accepté | SCC | ✅ DPA accepté 2026-08-28 |
    //
    // 🔑 DEUXIÈME occurrence de la même divergence en deux jours, après
    // Cloudflare (#1124) : le registre interne disait vrai, la notice
    // PUBLIQUE disait moins. L'écart joue contre l'organisme — il est en
    // règle et son propre site l'infirme. Rien ne relie ces deux sources :
    // aucune garde ne compare `dpaStatus` à la cellule Statut du registre,
    // et c'est ce qui laisse les deux dériver l'une de l'autre.
    dpaStatus: "signed",
    transferFramework: "scc",
    category: "communications",
    activationStatus: "active",
    documentationUrl: "https://calendly.com/dpa",
  },
  {
    // 🛑 DÉCISION DE WILL, 2026-09-01 : « supprime tout enregistrement ».
    //
    // Le Notetaker de Calendly enregistre et transcrit les réunions en ligne.
    // Il était activé au niveau du COMPTE et réglé pour rejoindre celles qui
    // comptent des personnes extérieures. Le jour où le lieu « Google Meet » a
    // été ajouté, il est donc devenu capable d'enregistrer des rendez-vous
    // prospects — sans que personne en soit informé.
    //
    // Will a tranché pour la désactivation complète, et c'est la seule voie qui
    // ne demandait rien d'autre : enregistrer les paroles d'une personne à son
    // insu au cours d'un entretien privé est un délit (art. 226-1 du Code
    // pénal), et Calendly n'offre AUCUN réglage de durée de conservation — ses
    // comptes rendus restent « aussi longtemps que le compte existe ».
    //
    // 🔑 CETTE LIGNE RESTE, et ce n'est pas un oubli. Elle enregistre qu'un
    // traitement possible a été EXAMINÉ puis ÉCARTÉ. La retirer effacerait la
    // trace de l'examen, et la question se reposerait à neuf au prochain
    // réglage Calendly modifié par inadvertance.
    //
    // ⚠️ Le réglage étant au niveau du compte, sa désactivation vaut pour TOUTE
    // réunion en ligne avec une personne extérieure, pas seulement les
    // rendez-vous prospects.
    //
    // ── Contexte d'origine, conservé ──────────────────────────────────────
    // 🔴 DÉCLARÉ LE 2026-08-31 — ET IL DEMANDE UNE DÉCISION AVANT LA VISIO.
    //
    // Le « Notetaker » de Calendly est activé au niveau du COMPTE et réglé pour
    // rejoindre automatiquement les réunions avec des personnes extérieures. Il
    // enregistre et transcrit ce qui s'y dit. C'est une ligne à part, et non une
    // mention ajoutée à la ligne Calendly ci-dessus, parce qu'il ne traite pas
    // les mêmes données : l'un traite des coordonnées, l'autre la PAROLE des
    // gens.
    //
    // ⚠️ Ce n'est pas une formalité. Enregistrer une personne suppose de l'en
    // informer et, en pratique, de recueillir son accord. Tant que les
    // rendez-vous se tiennent par téléphone, aucune réunion en ligne n'existe et
    // le Notetaker ne rejoint rien. Le jour où le lieu « Google Meet » est
    // ajouté côté Calendly, il rejoindra les rendez-vous prospects — et il
    // faudra AVANT cela soit le désactiver, soit annoncer l'enregistrement dans
    // la description de l'event-type et recueillir l'accord.
    //
    // Cette ligne existe pour que la question ne se découvre pas après coup.
    //
    // 🔁 2026-09-29 (chantier visio, PR 8) : l'enregistrement des visios se fait
    // désormais par l'extension interne d'Axion-IA, avec l'accord oral des
    // participants — voir `src/content/visio-annonce-textes.ts` et la ligne « OpenAI,
    // LLC (comptes rendus de rendez-vous) ». Le robot Calendly, lui, RESTE
    // désactivé : cette ligne ne change pas de statut.
    name: "Calendly LLC (Notetaker)",
    location: "Atlanta, États-Unis",
    serversLocation: "États-Unis",
    purposeFr:
      "Assistant d'enregistrement et de transcription proposé par Calendly. Désactivé : aucun assistant Calendly ne rejoint nos réunions.",
    purposeEn:
      "Recording and transcription assistant offered by Calendly. Disabled: no Calendly assistant joins our meetings.",
    dataCategoriesFr: "Aucune donnée traitée : l'assistant est désactivé.",
    dataCategoriesEn: "No data processed: the assistant is disabled.",
    // 🔴 CONSENTEMENT, et non 6.1.b. Tenir un rendez-vous relève des mesures
    // précontractuelles ; l'ENREGISTRER n'en relève pas — le rendez-vous se
    // tient parfaitement sans. C'est un traitement distinct, qui suppose l'accord
    // de la personne. Écrire 6.1.b ici serait s'accorder à soi-même une
    // permission qu'on n'a pas demandée.
    legalBasis: "6.1.a_consent",
    dpaStatus: "signed",
    transferFramework: "scc",
    category: "communications",
    // Reste NON ACTIVÉ, désormais par décision et non plus par circonstance :
    // le Notetaker est désactivé côté Calendly. Le repasser en `active`
    // supposerait de rouvrir la décision du 2026-09-01, pas seulement de
    // modifier un champ.
    activationStatus: "pending_activation",
    documentationUrl: "https://calendly.com/dpa",
  },
  {
    // Ajouté le 2026-08-26, EN MÊME TEMPS que l'intégration — c'est tout
    // l'intérêt de la garde `sous-traitants-serveur.spec.ts` : elle a refusé la
    // branche tant que `GOOGLE_CALENDAR_PRIVATE_KEY` n'était rattachée à rien.
    // Calendly, lui, avait mis quatorze mois à figurer ici (cf. l'en-tête).
    name: "Google Ireland Limited (Google Agenda)",
    location: "Dublin, Irlande",
    serversLocation: "Union européenne et États-Unis",
    purposeFr:
      "Lecture et écriture de l'agenda professionnel depuis la console d'administration : afficher les rendez-vous à venir et poser des plages d'indisponibilité. L'agenda est le pivot de la disponibilité — Calendly y inscrit ses réservations, et un événement posé ici ferme le créneau correspondant.",
    purposeEn:
      "Reading and writing the business calendar from the admin console: displaying upcoming appointments and blocking unavailable periods. The calendar is the single source of availability — Calendly writes its bookings there, and an event created here closes the matching slot.",
    // 🔴 « Aucune donnée nouvelle ne lui est transmise » ÉTAIT FAUX, et
    // corrigé le 2026-08-28. La phrase datait du jour où la console ne savait
    // que poser des plages d'indisponibilité — celles-là ne portent en effet
    // aucune donnée personnelle. Depuis, la console sait AJOUTER et MODIFIER un
    // rendez-vous, avec le nom et le téléphone du contact. Une notice publiée
    // qui minimise un flux réel est plus grave qu'une notice absente : elle
    // affirme.
    dataCategoriesFr:
      "Nom et coordonnées des personnes ayant réservé un rendez-vous, tels qu'ils figurent déjà dans l'agenda ; intitulés, horaires et lieux des rendez-vous. La console écrit dans cet agenda : les plages d'indisponibilité ne portent aucune donnée personnelle, mais un rendez-vous ajouté ou modifié depuis la console y inscrit le nom et le numéro de téléphone du contact.",
    dataCategoriesEn:
      "Names and contact details of people who booked an appointment, as already present in the calendar; appointment titles, times and locations. The console writes to this calendar: unavailability blocks carry no personal data, but an appointment added or edited from the console records the contact's name and phone number there.",
    // 6.1.b comme Calendly, et pour la même raison : gérer les rendez-vous de
    // découverte relève des mesures précontractuelles. Ce n'est pas un intérêt
    // légitime distinct — c'est la suite du même traitement, vue depuis l'autre
    // bout du tuyau.
    legalBasis: "6.1.b_contract",
    // 🔴 « pending » EST ICI UN CONSTAT, PAS UNE FORMALITÉ EN ATTENTE.
    // L'agenda visé est un compte Gmail GRAND PUBLIC. Les conditions
    // consommateur de Google ne comportent pas d'accord de sous-traitance au
    // sens de l'art. 28 : un DPA n'existe que sur Google Workspace. Tant que
    // l'agenda professionnel vit sur un compte personnel, ce sous-traitant est
    // déclaré SANS contrat de sous-traitance — la ligne 19 du registre le dit
    // aussi, et la sortie est de basculer l'agenda sur Workspace.
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "communications",
    // 🔴 PASSÉ À `active` LE 2026-08-28. Le statut disait `pending_activation`
    // — « le code est livré, les variables ne sont pas posées, aucun flux réel
    // n'existe ». C'était vrai à l'écriture, et faux depuis le 2026-08-27 :
    // l'intégration a été mise en service et MESURÉE ce jour-là, événement
    // témoin à l'appui — un événement écrit depuis la console ferme le créneau
    // correspondant chez Calendly en 11 secondes. Un flux qui ferme un créneau
    // en 11 secondes est un flux réel.
    //
    // ⚠️ Ce n'est pas une formalité d'affichage. Tant que ce sous-traitant était
    // déclaré « non activé », son absence de DPA (compte Gmail grand public, cf.
    // `dpaStatus` ci-dessus) pouvait se lire comme théorique. Elle ne l'est plus :
    // des coordonnées de prospects transitent par cet agenda, sans contrat de
    // sous-traitance au sens de l'art. 28. La sortie reste la bascule vers
    // Google Workspace.
    activationStatus: "active",
    documentationUrl: "https://policies.google.com/privacy",
  },
  {
    // Ajouté le 2026-08-31, EN MÊME TEMPS que le code qui rend la visio
    // possible — et AVANT qu'un seul flux existe. C'est délibéré : déclarer
    // après le premier rendez-vous, c'est déclarer en retard.
    name: "Google Ireland Limited (Google Meet)",
    location: "Dublin, Irlande",
    serversLocation: "Union européenne et États-Unis",
    purposeFr:
      "Tenue des rendez-vous de découverte en visioconférence. Le lien de réunion est créé par Calendly au moment de la réservation ; nous ne créons ni n'hébergeons la réunion nous-mêmes.",
    purposeEn:
      "Holding discovery appointments by video conference. The meeting link is created by Calendly at booking time; we neither create nor host the meeting ourselves.",
    // Chantier visio (PR 8, T13) — la phrase bascule avec l'annonce
    // (`src/server/visio/visio-annonce.ts`) : « rien n'est enregistré » tant que
    // l'enregistrement n'est pas annoncé, « le son peut être enregistré par
    // Axion-IA avec l'accord des participants » ensuite.
    dataCategoriesFr: donneesMeet("fr"),
    dataCategoriesEn: donneesMeet("en"),
    // Même base que l'agenda et que Calendly, et pour la même raison : tenir un
    // rendez-vous de découverte relève des mesures précontractuelles.
    legalBasis: "6.1.b_contract",
    // Même constat que la ligne Google Agenda : le compte est un compte Gmail
    // grand public, dont les conditions consommateur ne comportent pas d'accord
    // de sous-traitance au sens de l'art. 28. La sortie est la même — la bascule
    // vers Workspace, décidée par Will pour janvier 2027.
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "communications",
    // 🔴 PASSÉ À `active` LE 2026-09-01 — le lieu EXISTE, constaté à l'écran.
    //
    // Cette entrée est née la veille en `pending_activation`, sur une mesure
    // exacte à l'heure où elle a été écrite : l'event-type ne proposait qu'un
    // lieu, et les 19 réservations de la base portaient toutes un appel
    // téléphonique. Le lieu « Google Meet » a été ajouté depuis, et le
    // formulaire public de réservation propose désormais les deux.
    //
    // 🔑 CE QUI COMPTE ICI N'EST PAS QU'UNE VISIO AIT DÉJÀ EU LIEU, mais qu'un
    // prospect PUISSE en réserver une. Attendre la première pour déclarer,
    // c'est déclarer après coup — exactement ce que ce fichier reproche à
    // l'entrée Calendly, restée absente quatorze mois après sa mise en service.
    //
    // ⚠️ La base compte encore 0 visio au moment où cette ligne est écrite.
    // Ce n'est pas une contradiction : c'est la différence entre un flux
    // possible et un flux constaté. On déclare le possible.
    activationStatus: "active",
    documentationUrl: "https://policies.google.com/privacy",
  },
  {
    // Ajouté le 2026-09-20, dans la PR QUI ANNONCE ZOOM — pas après.
    //
    // 🔴 CE QUE CETTE LIGNE RÉPARE. La décision de Will du 2026-09-19 fait de
    // Zoom l'outil des formations à distance. La même livraison l'écrit sur des
    // pages publiques (`transversal.ts`, `/formations/entreprise`) et
    // l'IMPRIME sur la convocation remise au stagiaire — pendant que
    // `/sous-processeurs` se déclare « liste exhaustive […] dans le cadre de
    // ses prestations ». Sans cette entrée, cette page devenait fausse le jour
    // du déploiement : image, voix, adresse IP et horaires de connexion d'un
    // stagiaire partent chez un destinataire hors UE que rien ne déclarait.
    // C'est exactement la faute reprochée plus haut à Calendly, absent
    // quatorze mois — et, comme elle, elle se serait découverte en audit.
    //
    // La ligne Google Meet ci-dessus dit la doctrine : on déclare le POSSIBLE,
    // pas le constaté.
    name: "Zoom Communications, Inc.",
    location: "San José, Californie, États-Unis",
    // Zoom permet de restreindre les régions de traitement depuis la console
    // d'administration. Tant qu'aucun compte n'existe, aucun réglage n'a été
    // fait : on déclare le cas par défaut, le plus large.
    serversLocation: "Union européenne et États-Unis",
    purposeFr:
      "Tenue des sessions de formation à distance en visioconférence, et relevé de connexion des stagiaires. Le lien de réunion est créé par Axion-IA et transmis au stagiaire ; le « rapport des participants » (heures d'entrée et de sortie, durée) est exporté de Zoom puis importé dans la console comme preuve d'assiduité. Aucune API ne relie la console à Zoom.",
    purposeEn:
      "Running remote training sessions by video conference, and recording trainee attendance times. The meeting link is created by Axion-IA and sent to the trainee; the participant report (join and leave times, duration) is exported from Zoom and imported into the console as proof of attendance. No API connects the console to Zoom.",
    // 🔴 Rédigé une première fois « seule donnée que nous conservons : les heures
    // d'entrée et de sortie ». FAUX, relevé par la lentille sécurité AVANT la
    // fusion : le rapport importé est archivé TEL QUEL cinq ans
    // (`ReleveConnexionImport.fichierOriginalPath`, obligation du cahier des
    // charges) et il porte le nom et l'adresse e-mail de chaque participant ;
    // les participants non rapprochés sont en outre stockés en base
    // (`unmatched : [{ nom, email, dureeMin }]`). L'archivage est légitime —
    // c'est la preuve d'assiduité ; le taire en promettant l'inverse ne l'était
    // pas. « Une notice qui minimise un flux réel est plus grave qu'une notice
    // absente » est écrit plus haut dans ce fichier : ça vaut contre nous aussi.
    dataCategoriesFr:
      "Flux audio et vidéo de la session, nom affiché, adresse email du stagiaire, adresse IP et données de connexion. La session n'est ni enregistrée ni transcrite. Ce que nous conservons ensuite : le rapport des participants tel que Zoom l'exporte — nom, adresse email, heures d'entrée et de sortie, durée — conservé comme preuve d'assiduité tant que la relation dure, puis le temps des délais légaux de réclamation, ainsi que les heures de connexion rattachées à chaque stagiaire.",
    dataCategoriesEn:
      "Audio and video streams of the session, display name, trainee email address, IP address and connection data. Sessions are neither recorded nor transcribed. What we then retain: the participant report exactly as Zoom exports it — name, email address, join and leave times, duration — kept as proof of attendance for as long as the relationship lasts, then for the statutory limitation periods for claims, together with the connection times matched to each trainee.",
    // Suivre une formation à distance, c'est l'exécution du contrat de
    // formation lui-même : la visioconférence EST la prestation vendue.
    legalBasis: "6.1.b_contract",
    // ⛔ RESTE À WILL. Aucun compte Zoom n'existe à ce jour : P-19 § 5.3 prévoit
    // l'abonnement Pro « avant la première session à distance ». Le DPA de Zoom
    // s'accepte en ligne au moment de la souscription — à faire LE JOUR MÊME,
    // et à repasser ici en `signed`. L'entité contractante et le cadre de
    // transfert réels se lisent alors dans le contrat signé : ils sont déclarés
    // ici au plus conservateur (entité américaine, clauses contractuelles
    // types), jamais au plus flatteur.
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "communications",
    // `pending_activation` au sens strict : aucun flux n'est possible
    // aujourd'hui, faute de compte — et aucune session à distance n'est vendue.
    //
    // ⚠️ À repasser à `active` EN MÊME TEMPS que la souscription de
    // l'abonnement Pro, pas à la première session : entre les deux, la visio
    // est déjà possible. Attendre la première session, ce serait déclarer
    // après coup.
    activationStatus: "pending_activation",
    documentationUrl: "https://www.zoom.com/en/trust/gdpr/",
  },
  {
    // Ajouté le 2026-11-14. Le Studio du fondateur passe par l'API de Zernio pour lire les
    // commentaires Facebook / Instagram sous les publications de la page, y répondre
    // publiquement et envoyer des messages privés (parcours « mot → guide »).
    //
    // Faits officiels lus le 2026-11-14 : exploitant ZERNIO SOFTWARE SL (Espagne), pages
    // https://zernio.com/legal-disclosure, /privacy-policy, /dpa, /tos (section 5) et /subprocessors.
    // Détail et points à vérifier : `_AUDIT/DPA-REGISTER.md`, fiche 7nonies.
    name: "Zernio (zernio.com)",
    location: "Espagne",
    serversLocation:
      "Royaume-Uni et UE (via ses sous-traitants) ; certains sous-traitants aux États-Unis",
    purposeFr:
      "Réponses aux commentaires et messages privés sur les réseaux sociaux de la page : lecture des commentaires Facebook / Instagram sous nos publications, réponse publique et envoi d'un message privé à la personne qui a commenté un mot-clé pour obtenir un guide. Zernio est l'interface de gestion des réseaux sociaux par laquelle passent ces échanges.",
    purposeEn:
      "Replies to comments and private messages on the page's social networks: reading Facebook / Instagram comments under our posts, replying publicly and sending a private message to the person who commented a keyword to get a guide. Zernio is the social-media management interface these exchanges go through.",
    dataCategoriesFr:
      "Identifiant et nom du compte de la personne qui commente, texte du commentaire, contenu des messages privés échangés et, si la personne la saisit dans le message privé, son adresse e-mail.",
    dataCategoriesEn:
      "Account identifier and name of the person who comments, comment text, content of the private messages exchanged and, if the person types it in the private message, their email address.",
    // Intérêt légitime (6.1.f) : répondre à une demande faite en commentaire.
    legalBasis: "6.1.f_legitimate_interest",
    // DPA de Zernio (version du 19/10/2026) intégré aux CGU : il s'applique à l'acceptation des
    // CGU, sans signature séparée (https://zernio.com/dpa, https://zernio.com/tos section 5).
    // `signed` = DPA en vigueur ; copie signée facultative (PDF de https://zernio.com/dpa à remplir et signer, sans renvoi).
    dpaStatus: "signed",
    // Le type n'a qu'une valeur couvrant les transferts hors EEE : `scc`, comme pour les autres
    // fournisseurs mixtes. Zernio : clauses contractuelles types par défaut (DPA §11.1), et
    // EU-US Data Privacy Framework pour les sous-traitants certifiés ; Royaume-Uni : adéquation.
    transferFramework: "scc",
    category: "communications",
    activationStatus: "active",
    documentationUrl: "https://zernio.com/dpa",
  },
  {
    name: "OpenStreetMap Foundation (Nominatim)",
    location: "Cambridge, Royaume-Uni",
    serversLocation: "UE et Royaume-Uni",
    purposeFr: "Géocodage des villes saisies par les visiteurs pour calcul buffer trajet.",
    purposeEn: "City geocoding submitted by visitors, used to compute travel buffer.",
    dataCategoriesFr: "Nom de ville en clair + code pays (pas d'IP visiteur transmise).",
    dataCategoriesEn: "City name in plain text + country code (no visitor IP transmitted).",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "self_hosted_no_dpa",
    transferFramework: "adequacy_decision",
    category: "communications",
    activationStatus: "active",
    documentationUrl: "https://wiki.osmfoundation.org/wiki/Privacy_Policy",
  },
  // ───────────────────────────── analytics & observabilité
  {
    name: "Sentry (Functional Software Inc.)",
    location: "San Francisco, USA",
    serversLocation: "UE (Frankfurt) — option configurée",
    purposeFr:
      "Surveillance technique des erreurs applicatives (PII scrubbing actif côté serveur).",
    purposeEn: "Application error monitoring (server-side PII scrubbing active).",
    dataCategoriesFr:
      "Stack traces, URLs, identifiants techniques (pseudonymisés). Emails et corps de requête masqués.",
    dataCategoriesEn:
      "Stack traces, URLs, technical identifiers (pseudonymised). Emails and request bodies redacted.",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "auto_signable_dashboard",
    transferFramework: "scc",
    category: "analytics_obs",
    activationStatus: "active",
    documentationUrl: "https://sentry.io/legal/dpa/",
  },
  {
    name: "Plausible Community (self-hosted)",
    location: "Hébergement Hetzner Allemagne (UE)",
    serversLocation: "Frankfurt, Allemagne (UE)",
    purposeFr:
      "Analytics agrégés sans cookie. Pas de tracking individuel. Auto-hébergé sur notre infrastructure.",
    purposeEn:
      "Aggregate analytics without cookies. No individual tracking. Self-hosted on our infra.",
    dataCategoriesFr: "Vues de pages anonymisées, referrers, navigateur agrégé.",
    dataCategoriesEn: "Anonymous page views, referrers, aggregated browser stats.",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "self_hosted_no_dpa",
    transferFramework: "self_hosted_eu",
    category: "analytics_obs",
    activationStatus: "active",
  },
  {
    name: "Microsoft Clarity (Microsoft Corporation)",
    location: "Redmond, Washington, USA",
    serversLocation: "USA (Azure global)",
    purposeFr:
      "Analytics qualitatifs UX — heatmaps clics/scroll, session replay anonymisé (masquage automatique des champs de formulaire), détection de frustration (rage clicks, dead clicks, quick backs). Gating consent CMP obligatoire (`CookieConsent` banner). Plausible self-hosted couvre l'analytics quantitatif sans cookie en parallèle.",
    purposeEn:
      "Qualitative UX analytics — click/scroll heatmaps, anonymised session replay (automatic form field masking), frustration detection (rage clicks, dead clicks, quick backs). Mandatory CMP consent gating (`CookieConsent` banner). Plausible self-hosted handles quantitative cookie-less analytics in parallel.",
    dataCategoriesFr:
      "Cookies `_clck` (1 an, identifiant visiteur unique) + `_clsk` (1 jour, identifiant session). Adresse IP, user-agent, URL visitées, comportement de navigation (clics, scroll, mouvement souris, focus formulaire avec masquage des valeurs). Pas de PII en clair grâce au masquage Clarity par défaut.",
    dataCategoriesEn:
      "Cookies `_clck` (1 year, unique visitor ID) + `_clsk` (1 day, session ID). IP address, user-agent, URLs visited, navigation behavior (clicks, scroll, mouse movement, form focus with value masking). No cleartext PII thanks to Clarity default masking.",
    legalBasis: "6.1.a_consent",
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "analytics_obs",
    activationStatus: "pending_activation",
    documentationUrl:
      "https://www.microsoft.com/licensing/docs/view/Microsoft-Products-and-Services-Data-Protection-Addendum-DPA",
  },
  // ───────────────────────────── LinkedIn Insight Tag (2026-08-20)
  // Intégré (`src/components/analytics/LinkedInInsight.tsx`) mais INACTIF :
  // `NEXT_PUBLIC_LINKEDIN_PARTNER_ID` n'est pas défini en production, aucun
  // compte LinkedIn Campaign Manager n'existe. Le composant rend `null` →
  // aucune requête, aucun cookie. Passera à `active` le jour où l'ID est posé
  // dans Coolify — et pas avant.
  {
    name: "LinkedIn Ireland Unlimited Company (Microsoft)",
    location: "Dublin, Irlande",
    serversLocation: "Irlande (UE) + USA (infrastructure Microsoft)",
    purposeFr:
      "Insight Tag — constitution d'audiences de reciblage publicitaire LinkedIn à partir des visiteurs du site, et mesure des conversions des campagnes payantes. Ne sert PAS à la mesure d'audience (Plausible auto-hébergé, sans cookie) ni à l'attribution des réservations (UTM lus côté serveur sur `/appel`). Gating consentement CMP obligatoire ; le pixel `<noscript>` du snippet officiel est délibérément omis car il contournerait ce consentement.",
    purposeEn:
      "Insight Tag — building LinkedIn advertising retargeting audiences from site visitors, and measuring paid campaign conversions. NOT used for audience measurement (self-hosted cookie-less Plausible) nor booking attribution (server-side UTM parsing on `/appel`). Mandatory CMP consent gating; the official snippet's `<noscript>` pixel is deliberately omitted as it would bypass that consent.",
    dataCategoriesFr:
      "Cookies `li_sugr`, `bcookie`, `bscookie`, `lidc`, `UserMatchHistory` (durées de 1 jour à 12 mois selon le cookie). Adresse IP, user-agent, URL visitées, horodatage. Appariement possible avec un compte LinkedIn connecté — c'est la finalité même du reciblage.",
    dataCategoriesEn:
      "Cookies `li_sugr`, `bcookie`, `bscookie`, `lidc`, `UserMatchHistory` (lifetimes from 1 day to 12 months depending on the cookie). IP address, user-agent, URLs visited, timestamps. Matching against a logged-in LinkedIn account is possible — that is the very purpose of retargeting.",
    legalBasis: "6.1.a_consent",
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "analytics_obs",
    activationStatus: "pending_activation",
    documentationUrl: "https://www.linkedin.com/legal/l/dpa",
  },
  // ───────────────────────────── Pixel Meta + API Conversions (2026-09-03)
  // Intégré (`src/components/analytics/MetaPixel.tsx`, `src/server/meta/
  // conversions-api.ts`) mais INACTIF tant que `NEXT_PUBLIC_META_PIXEL_ID`
  // n'est pas posé dans Coolify. Chargé UNIQUEMENT sur les pages du tunnel
  // Facebook apporteurs (`/apporteur-affaires`, `/apporteur-affaires/merci`) et UNIQUEMENT après
  // acceptation de la bannière, qui le nomme sur ces pages. Passera à
  // `active` le jour où l'identifiant est posé — et pas avant.
  {
    name: "Meta Platforms Ireland Limited",
    location: "Dublin, Irlande",
    serversLocation: "Irlande (UE) + USA",
    purposeFr:
      "Pixel Meta et API Conversions — mesure des candidatures d'apporteurs d'affaires issues des campagnes Facebook / Instagram, optimisation de la diffusion sur l'événement « Lead », et reciblage des visiteurs de la landing /apporteur-affaires. Ne sert PAS à la mesure d'audience (Plausible) ni à la source de vérité des candidatures (table submissions). Limité aux pages du tunnel Facebook ; gating consentement CMP obligatoire ; le pixel `<noscript>` du snippet officiel est omis. L'API Conversions ne part que si le visiteur a consenti, avec e-mail, téléphone, prénom et ville HACHÉS (SHA-256).",
    purposeEn:
      "Meta pixel and Conversions API — measuring business-introducer applications coming from Facebook / Instagram campaigns, optimising delivery on the “Lead” event, and retargeting visitors of the /apporteur-affaires landing page. NOT used for audience measurement (Plausible) nor as the source of truth for applications (submissions table). Limited to the Facebook funnel pages; mandatory CMP consent gating; the official snippet's `<noscript>` pixel is omitted. The Conversions API only fires if the visitor consented, with email, phone, first name and city HASHED (SHA-256).",
    dataCategoriesFr:
      "Cookies `_fbp` (90 jours, identifiant navigateur) et `_fbc` (90 jours, présent si l'arrivée porte un `fbclid`). Adresse IP, user-agent, URL visitées, horodatage. Lors d'une candidature et avec consentement : e-mail, téléphone, prénom et ville hachés SHA-256, pour l'appariement avec un compte Meta.",
    dataCategoriesEn:
      "Cookies `_fbp` (90 days, browser identifier) and `_fbc` (90 days, present when the landing URL carries an `fbclid`). IP address, user-agent, URLs visited, timestamps. On application and with consent: SHA-256 hashed email, phone, first name and city, for matching against a Meta account.",
    legalBasis: "6.1.a_consent",
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "analytics_obs",
    activationStatus: "pending_activation",
    documentationUrl: "https://www.facebook.com/legal/terms/dataprocessing",
  },
  // ───────────────────────────── content-gen IA (audit B5 2026-05-15)
  // Code intégré (`src/server/content-gen/providers/*.ts`) — clés API non
  // encore présentes dans Coolify env → `pending_activation` jusqu'à
  // signature DPA + ajout `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` /
  // `PERPLEXITY_API_KEY` / `UNSPLASH_ACCESS_KEY` / `VOYAGE_API_KEY`.
  {
    name: "OpenAI, LLC",
    location: "San Francisco, USA",
    serversLocation: "USA (option EU data residency Tier 4+ Enterprise)",
    purposeFr:
      "Génération de contenu éditorial (GPT-4o text + GPT-image-1 V2) pour les articles signés Williams Jullin. Prompts éditoriaux uniquement — aucune donnée client n'est transmise dans les prompts (cf. doctrine § 0.5 master prompt content-gen + helper `pii-safe.ts`). Option Zero Data Retention (ZDR) activée en prod.",
    purposeEn:
      "Editorial content generation (GPT-4o text + GPT-image-1 V2) for articles signed by Williams Jullin. Editorial prompts only — no client data sent in prompts (master prompt § 0.5 + `pii-safe.ts` helper). Zero Data Retention (ZDR) enabled in prod.",
    dataCategoriesFr:
      "Prompts éditoriaux (titre, intent SEO, ville/région cible) + chunks KB `public` uniquement. Refus dur sur chunks `confidential`/`secret` (`EmbeddingConfidentialityRefusal`).",
    dataCategoriesEn:
      "Editorial prompts (title, SEO intent, target city/region) + `public` KB chunks only. Hard refusal on `confidential`/`secret` chunks.",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "content_gen_ai",
    activationStatus: "pending_activation",
    documentationUrl: "https://openai.com/policies/data-processing-addendum",
  },
  // ───────────────────────────── IA des comptes rendus de rendez-vous (chantier visio, PR 6)
  // Entrée DISTINCTE de l'entrée éditoriale ci-dessus : autre finalité, autres
  // données (le son et la parole des rendez-vous), autre base légale.
  // `activationStatus` suit l'interrupteur de la notice (variable
  // `COMPTES_RENDUS_VISIO_ETAT`, `visio-annonce.ts`) : `pending_activation` tant
  // qu'elle ne vaut pas exactement `active` (garde
  // `la-notice-ne-retarde-pas-sur-la-visio.spec.ts`). Les pages qui l'affichent
  // sont calculées à chaque visite.
  {
    name: "OpenAI, LLC (comptes rendus de rendez-vous)",
    location: "San Francisco, USA",
    serversLocation: "USA",
    purposeFr:
      "Transcription du son des rendez-vous en visioconférence enregistrés avec l'accord oral des participants (consentement, art. 6.1.a), puis aide à la rédaction du compte rendu interne relu et validé par Williams. Également : transcription et analyse du résumé que Williams dicte seul après un rendez-vous téléphonique (l'appel lui-même n'est jamais enregistré), sur l'intérêt légitime d'Axion-IA à tenir un dossier fidèle de ses échanges (art. 6.1.f), avec droit d'opposition. Aucune donnée n'est utilisée pour entraîner les modèles. Le son envoyé pour la transcription n'est pas conservé par OpenAI ; le texte analysé pour la rédaction est gardé au plus 30 jours dans les journaux de surveillance des abus d'OpenAI, puis supprimé (aucune autre conservation : option « store: false »).",
    purposeEn:
      "Transcription of the audio of video-conference meetings recorded with the participants' oral consent (consent, art. 6.1.a), then help drafting the internal meeting summary reviewed and approved by Williams. Also: transcription and analysis of the summary Williams dictates alone after a phone appointment (the call itself is never recorded), on Axion-IA's legitimate interest in keeping an accurate record of its exchanges (art. 6.1.f), with a right to object. No data is used to train models. Audio sent for transcription is not retained by OpenAI; the text analysed for drafting is kept for at most 30 days in OpenAI's abuse-monitoring logs, then deleted (no other retention: \u201cstore: false\u201d).",
    dataCategoriesFr:
      "Son des visioconférences (piste du client et piste d'Axion-IA), son de la dictée de Williams, texte transcrit, informations professionnelles dites pendant le rendez-vous (besoins, projet, budget, calendrier).",
    dataCategoriesEn:
      "Video-conference audio (client and Axion-IA tracks), audio of Williams's dictation, transcribed text, business information said during the meeting (needs, project, budget, schedule).",
    legalBasis: "6.1.a_consent",
    // « signed » seulement quand l'interrupteur est actif (geste de Will : DPA signé avant).
    dpaStatus: ETAT_COMPTES_RENDUS_VISIO === "active" ? "signed" : "pending",
    transferFramework: "scc",
    category: "meeting_ai",
    activationStatus: ETAT_COMPTES_RENDUS_VISIO,
    documentationUrl: "https://openai.com/policies/data-processing-addendum",
  },
  {
    name: "Anthropic PBC",
    location: "San Francisco, USA",
    serversLocation: "USA (option AWS Bedrock EU `eu-central-1` à l'étude)",
    purposeFr:
      "Génération de contenu éditorial via Claude (Sonnet/Opus/Haiku) — fallback OpenAI + multi-modèles V2 + prompt caching. Opt-out training par défaut (Commercial DPA).",
    purposeEn:
      "Editorial content generation via Claude (Sonnet/Opus/Haiku) — fallback OpenAI + multi-model V2 + prompt caching. Default opt-out training (Commercial DPA).",
    dataCategoriesFr:
      "Idem OpenAI : prompts éditoriaux uniquement, pas de PII client. Chunks KB `public` only.",
    dataCategoriesEn:
      "Same as OpenAI: editorial prompts only, no client PII. `public` KB chunks only.",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "content_gen_ai",
    activationStatus: "pending_activation",
    documentationUrl: "https://www.anthropic.com/legal/commercial-dpa",
  },
  {
    name: "Perplexity AI, Inc.",
    location: "San Francisco, USA",
    serversLocation: "USA",
    purposeFr:
      "Recherche temps-réel et citations sources via Sonar API pour fact-checking et veille RSS éditoriale (sans PII visiteur).",
    purposeEn:
      "Real-time search and source citations via Sonar API for fact-checking and editorial RSS curation (no visitor PII).",
    dataCategoriesFr: "Queries de recherche éditoriales (villes, secteurs, intent SEO).",
    dataCategoriesEn: "Editorial search queries (cities, sectors, SEO intent).",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "content_gen_ai",
    activationStatus: "pending_activation",
    documentationUrl: "https://www.perplexity.ai/hub/legal/data-processing-addendum",
  },
  {
    name: "Unsplash Inc.",
    location: "Montréal, Canada",
    serversLocation: "Canada + USA (CDN global)",
    purposeFr:
      "Recherche d'images stock libres de droits (attribution photographe) pour illustrations Articles. Aucune donnée visiteur transmise — uniquement les mots-clés de recherche image.",
    purposeEn:
      "Royalty-free stock image search (photographer attribution) for article illustrations. No visitor data transmitted — only image search keywords.",
    dataCategoriesFr: "Mots-clés de recherche image (FR/EN).",
    dataCategoriesEn: "Image search keywords (FR/EN).",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "pending",
    transferFramework: "adequacy_decision", // Canada : décision d'adéquation UE 2001
    category: "content_gen_ai",
    activationStatus: "pending_activation",
    documentationUrl: "https://unsplash.com/privacy",
  },
  {
    name: "Voyage AI, Inc.",
    location: "Palo Alto, USA",
    serversLocation: "USA",
    purposeFr:
      "Embeddings vectoriels (`voyage-3-lite`, 1024 dim) pour la base de connaissances éditoriale Axion-IA (recherche hybride dedup factory). Hard gate code : seules les entrées `public` sont envoyées — refus dur sur `confidential`/`secret`.",
    purposeEn:
      "Vector embeddings (`voyage-3-lite`, 1024 dim) for the Axion-IA editorial knowledge base (hybrid dedup factory search). Code hard gate: only `public` entries are sent — hard refusal on `confidential`/`secret`.",
    dataCategoriesFr: "Texte éditorial public à embedder (jamais de PII client, hard gate).",
    dataCategoriesEn: "Public editorial text to embed (never client PII, hard gate).",
    legalBasis: "6.1.f_legitimate_interest",
    dpaStatus: "pending",
    transferFramework: "scc",
    category: "content_gen_ai",
    activationStatus: "pending_activation",
    documentationUrl: "https://www.voyageai.com/privacy",
  },
];
