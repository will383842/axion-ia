/**
 * Garde du référentiel e-mail — les règles qui doivent ROUGIR si elles cassent.
 *
 * ── POURQUOI CETTE SUITE EXISTE ─────────────────────────────────────────────
 *
 * Le 2026-08-31, un audit des 44 gabarits face au « Référentiel e-mail AXION IA
 * v1.0 » a relevé des défauts qu'aucun test ne voyait, parce qu'aucun test ne
 * les regardait :
 *
 *   • 24 gabarits sur 44 passaient `preview={t.title}` — le pré-en-tête
 *     répétait l'objet mot pour mot, c'est-à-dire n'existait pas (§3.5) ;
 *   • 27 gabarits ouvraient leur corps par « Bonjour {prénom}, » isolé, ce qui
 *     donne aux résumés d'Apple Intelligence / Gemini / Copilot une salutation
 *     à résumer et rien d'autre (§3.6) ;
 *   • tous les objets portaient le suffixe « — Axion-IA », déjà présent dans le
 *     nom d'expéditeur, qui consommait 11 des 45 caractères lisibles (§3.4) ;
 *   • `payment-receipt` — un REÇU — portait un bloc de demande d'avis et quatre
 *     liens sociaux, interdits en famille A (§5.1 règle 3).
 *
 * Chacun de ces défauts est individuellement mineur et collectivement décisif :
 * ils portent sur ce que le destinataire voit dans la première seconde et demie.
 * Et chacun revient dès qu'on écrit un 45ᵉ gabarit sans y penser.
 *
 * ── CE QUE CETTE SUITE NE FAIT PAS ──────────────────────────────────────────
 *
 * Elle ne porte PAS sa propre liste de gabarits ni sa propre table des
 * familles. Elle lit `EMAIL_TEMPLATE_NAMES` (le registre réel) et DÉDUIT la
 * famille du HTML rendu. Une garde qui recopie la liste qu'elle surveille finit
 * par surveiller sa copie : le gabarit ajouté hier n'y figure pas, et la suite
 * reste verte en ne regardant rien.
 */

import { texteAvenantExemple } from "@/server/email/apercu/payloads-exemple";
import { famille2027 } from "../v2027/familles";
import { SITE_URL } from "@/lib/site-url";
import { describe, it, expect } from "vitest";
import { renderEmailTemplate, EMAIL_TEMPLATE_NAMES, familleDuHtml } from "./index";
import { REGIME_FAMILLE, type FamilleEmail } from "./_layout";
import { OBJET_MAX } from "../objet-email";
import { EMAIL_LEGAL } from "../legal-footer";
import { GROUPES, PREHEADER_DEPUIS_TEXTE_LIBRE } from "./__tests__/cliquets";
import {
  corpsParagraphes,
  ouvertureParagraphes,
  fautePreEnTete,
  lignesSalutationIsolee,
} from "./__tests__/regles-chassis";

/**
 * Charge d'essai. L'intitulé de formation est VOLONTAIREMENT long (52
 * caractères) : c'est la variable qui faisait exploser les objets, et un test
 * qui la choisit courte mesure une situation qui n'arrive pas. Le vrai
 * catalogue porte « Prompt engineering et automatisations métier » et plus long
 * encore.
 */
const TITRE_LONG = "Intelligence artificielle appliquée aux PME et ETI";

/**
 * Règle « appel réel » (lot S3) : ces gabarits EXIGENT une charge `v: 1` (échec franc sinon, pas de repli).
 * Ils ont leur charge à eux : `entreprise` dans la charge commune changerait l'objet d'autres gabarits.
 */
const PAYLOAD_APPEL: Record<string, unknown> = {
  v: 1,
  demandeId: "11111111-2222-4333-8444-555555555555",
  entreprise: "INVEST SUN",
  limite: "18 h 00",
  dateFin: "15 septembre 2026",
  question: "Quelle était la durée de l'appel ?",
  decision: "déclaration maintenue",
  motif: "durée cohérente avec l'historique",
};

const PAYLOAD: Record<string, unknown> = {
  // Espace client (L3) : le rendu refuse de partir sans son lien d'accès (jamais de repli).
  lienEspaceClient: `https://${new URL(SITE_URL).host}/fr/espace-client/acces/jeton-de-demonstration`,
  // Changement de session (L5d) : le rendu refuse de partir sans « cas » connu.
  cas: "modification",
  changements: ["dates"],
  // `apporteur-avenant-appel-enregistre` : la copie de l'avenant accepté (le rendu échoue sans elle).
  texteAvenant: texteAvenantExemple(),
  // E-mail 1 de changement de compte : exige https, l'hôte du site et le chemin de demande.
  lienConfirmer: `https://${new URL(SITE_URL).host}/apporteur/dossier/compte/demande/signature-a`,
  lienBloquer: `https://${new URL(SITE_URL).host}/apporteur/dossier/compte/demande/signature-b`,
  // Changement d'adresse e-mail (plan 2026-12-12) : liens signés d'un chemin propre, et la boîte qui reçoit.
  lienConfirmerEmail: `https://${new URL(SITE_URL).host}/apporteur/dossier/email/demande/signature-a`,
  lienOpposerEmail: `https://${new URL(SITE_URL).host}/apporteur/dossier/email/demande/signature-b`,
  pourAdresse: "ancienne",
  nouveauMasque: "n***@exemple.invalid",
  contactName: "Jean Dupont",
  stagiairePrenomNom: "Marie Leroy",
  destinataireNom: "Sophie Martin",
  contactNom: "Paul Bernard",
  prenom: "Jean",
  nom: "Dupont",
  ville: "Grenoble",
  leaderName: "Claire Petit",
  companyName: "INVEST SUN",
  raisonSociale: "INVEST SUN",
  city: "Lyon",
  invoiceNumber: "F-2026-0001",
  numeroFacture: "F-2026-0001",
  numero: "AXI-FACT-2026-042",
  amountTtc: "1 200,00 €",
  montantDu: "1 200,00 €",
  montantLabel: "2 940,00 € TTC",
  savedEurPerYear: 48000,
  savedHoursPerYear: 1200,
  fteRecovered: 0.8,
  topTasks: [],
  sectorLabel: "industrie",
  headcount: 42,
  titreFormation: TITRE_LONG,
  intituleFormation: TITRE_LONG,
  libelleQuestionnaire: "questionnaire de satisfaction",
  slotTitre: "Programme de formation",
  interventionLabel: "Session Grenoble",
  familleLabel: "Supports",
  version: 3,
  typeDocument: "attestation",
  numeroSession: "S-2026-014",
  dateDebut: "14/09/2026",
  dateFin: "15/09/2026",
  dateDebutFormation: "14/09/2026",
  dateFinFormation: "15/09/2026",
  dateEcheance: "20/08/2026",
  dateEcheanceLabel: "20/08/2026",
  dateValiditeLabel: "30/09/2026",
  joursRetard: 11,
  lieu: "Grenoble",
  modalite: "présentiel",
  niveau: "critique",
  code: "FACTURE_IMPAYEE",
  // Titre d'alerte VOLONTAIREMENT long : avec « Facture impayée » (15
  // caractères), la garde ne voyait pas que `qualiopi-alerte-interne`
  // atteignait 87 caractères sur un cas réel. Une charge d'essai trop douce
  // mesure une situation qui n'arrive pas.
  titre: "Facture arrivée à échéance sans règlement",
  guichet: "Administration",
  date: "mardi 2 septembre",
  heure: "14:00",
  dureeMinutes: 30,
  moment: "confirmation",
  subject: "Votre demande",
  bodyMarkdown: "Bonjour,\n\nMerci de votre message.",
  signature: "Williams\nAxion-IA",
  telephone: "+33 6 12 34 56 78",
  paidAt: "13/05/2026",
  paymentType: "deposit",
  bookingId: "00000000-0000-0000-0000-000000000001",
  submissionId: "00000000-0000-0000-0000-000000000002",
  cadrageId: "00000000-0000-0000-0000-000000000003",
  expiresHours: 24,
  expiresAt: "15/09/2026",
  effectueLe: "31/08/2026",
  reference: "RGPD-2026-004",
  deposeeLe: "31/08/2026",
  type: "suppression",
  demandes: 2,
  newsletter: 1,
  demandesGuide: 1,
  conversations: 3,
  candidatures: 1,
  appels: 1,
  offre: "Commercial indépendant",
  dateCandidature: "12/08/2026",
  oppositionUrl: "https://axion-ia.com/fr/opposition/AAA",
  joursOpposition: 30,
  magicLink: "https://axion-ia.com/espace-formateur/connexion/AAA",
  signatureUrl: "https://axion-ia.com/fr/portail/signer/AAA",
  checkoutUrl: "https://checkout.stripe.com/c/pay/AAA",
  retryUrl: "https://checkout.stripe.com/c/pay/BBB",
  reportUrl: "https://axion-ia.com/fr/simulateur/rapport/AAA",
  lienPortail: "https://axion-ia.com/fr/portail/acces/AAA",
  lienQuestionnaire: "https://axion-ia.com/fr/portail/acces/AAA",
  lienEnquete: "https://axion-ia.com/fr/portail/acces/AAA",
  lienEmargement: "https://axion-ia.com/fr/portail/acces/BBB",
  lienPresence: "https://axion-ia.com/fr/portail/presence/CCC",
  lienFacture: "https://axion-ia.com/fr/portail/acces/CCC",
  interventionType: "essentielle",
  notes: "Alerte rouge météo.",
  refundPercentage: 50,
  contexte: "question",
  clientNom: "INVEST SUN",
  signataireNom: "Simone Blanc",
  auditType: "express",
  implType: "automatisation",
  rows: [],
  experiences: [],
};

const payloadDe = (name: string): Record<string, unknown> =>
  name.startsWith("demande-appel-") ? { ...PAYLOAD, ...PAYLOAD_APPEL } : PAYLOAD;

const LOCALES = ["fr", "en"] as const;

/**
 * Famille du gabarit, lue à sa SOURCE : l'estampille `data-famille` que le
 * châssis pose sur le `<body>`.
 *
 * 🔴 2026-09-21 — ce prédicat DEVINAIT la famille d'après le pied de page :
 * « si le HTML contient facebook.com, c'est B ; sinon C ». C'était déjà une
 * dérivation, et la prise `sansReseauxSociaux` (§5.4) l'a rendue FAUSSE : les
 * quatre gabarits du réseau d'apporteurs retirent la rangée sociale, donc ils
 * se retrouvaient classés **C** — budget de 4 liens au lieu de 9, et partage
 * interdit au lieu d'autorisé.
 *
 * Et la garde restait VERTE, par accident, à zéro marge : la charge d'essai de
 * ce fichier ne porte ni `dossierUrl` ni `calendlyUrl`, donc ces gabarits
 * rendent exactement 4 URL. `4 <= 4`. Le premier lien ajouté au corps — ou la
 * simple application de la doctrine écrite plus haut dans ce fichier, « une
 * charge d'essai trop douce mesure une situation qui n'arrive pas » — aurait
 * fait rougir « famille C, budget 4 », et envoyé alléger un corps qui tient
 * largement dans les 9 de sa vraie famille.
 *
 * On lit donc l'estampille, comme le fait déjà `lien-opposition.spec.tsx`. Un
 * HTML sans estampille n'est pas passé par le châssis : on LÈVE au lieu de
 * retomber sur une famille par défaut, qui redonnerait un verdict inventé.
 */
function familleDe(html: string): FamilleEmail {
  const famille = familleDuHtml(html);
  if (!famille) {
    throw new Error(
      "HTML sans estampille `data-famille` : ce gabarit n'est pas passé par `EmailLayout`.",
    );
  }
  return famille;
}

/** Normalise pour comparer deux libellés sans buter sur la casse ou l'accent. */
function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Décode les entités que React Email pose dans le HTML rendu.
 *
 * Sans ça, un pré-en-tête contenant une apostrophe arrive sous la forme
 * `l&#x27;objet` et ne peut PAS être comparé au libellé d'origine : la garde
 * passerait au vert sur une répétition parfaite, faute de savoir la lire.
 */
function decodeEntites(s: string): string {
  return s
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x2F;/g, "/");
}

/** Toutes les URL DISTINCTES du message (cf. `budgetLiens` dans `_layout`). */
function liensDistincts(html: string): Set<string> {
  return new Set((html.match(/href="([^"]+)"/g) ?? []).map((h) => h.slice(6, -1)));
}

/**
 * Lien d'INFORMATION imposé à un gabarit précis, hors budget : l'adresse EXACTE, pour ce gabarit seul. Tout
 * autre lien compte, et la limite de la famille ne bouge pas.
 *
 * `espace-client-invitation` (famille A) : la personne invitée n'a rien demandé ; l'e-mail lui dit ce qui est
 * gardé et renvoie à ses droits, avec un vrai lien vers la politique de confidentialité (REFONTE-461).
 */
const LIENS_D_INFORMATION_HORS_BUDGET: Record<string, RegExp> = {
  "espace-client-invitation": /^https?:\/\/[^/]+\/fr\/politique-confidentialite$/,
};

/**
 * Objets dont le dépassement de `OBJET_MAX` est DÉLIBÉRÉ, avec sa raison.
 *
 * 🔑 La liste porte un motif, pas seulement un nom. Une dérogation sans raison
 * écrite est une dérogation que personne ne saura rouvrir — et au premier
 * gabarit ajouté, la tentation sera d'y glisser le nouveau nom plutôt que de
 * raccourcir l'objet.
 */
const MOTIF_COMPTE =
  "Objet validé mot pour mot par le dirigeant (plan changement de compte bancaire, " +
  "section 12.3) : e-mail de sécurité dont l'objet doit dire clairement la situation. " +
  "Le début (« Votre demande de changement de compte… ») reste lisible une fois tronqué.";
const OBJETS_HORS_BORNE: Record<string, string> = {
  "apporteur-page-refusee":
    "objet imposé par Will (« Votre page : elle n'a pas été retenue en l'état », 47 caractères)",
  "apporteur-compte-demande-bloquee": MOTIF_COMPTE,
  "apporteur-compte-refuse": MOTIF_COMPTE,
  "apporteur-compte-expire": MOTIF_COMPTE,
  "apporteur-page-invitation":
    "Objets validés mot pour mot (pages des collaborateurs, e-mails #1, #2 et #5) : ils disent " +
    "« Votre page sur le site » dès le début, lisible une fois tronqué sur mobile.",
  "vivier-information":
    "Notice juridique dont le texte est validé (doctrine CNIL « CVthèque ») : " +
    "sa reformulation fabriquerait un second texte non validé, sur lequel " +
    "reposerait la licéité d'un traitement. Tronqué sur mobile, l'objet reste " +
    "compréhensible (« Votre candidature chez Axion-IA — conservatio… »).",
  "equipe-questionnaire-invitation":
    "Objet repris mot pour mot de l'envoi direct existant (« Votre page sur " +
    "Axion-IA.com : quelques questions », 48 caractères), avec « Axion-IA.com » exigé " +
    "partout dans ce chantier : le début (« Votre page sur Axion-IA.com ») reste lisible tronqué.",
  "apporteur-apres-echange":
    "Objets validés mot pour mot par le dirigeant (plan e-mail « après notre échange », 08/12/2026, " +
    "premier envoi et rappels J+3 / J+5) : chacun dit tout de suite de quoi il s'agit, et le début " +
    "(« Merci pour notre échange », « Rappel : votre contrat », « Dernier rappel ») reste lisible tronqué.",
  "garde-collaborateur-arrivee":
    "Objet validé mot pour mot par le dirigeant (demandes gardées, lot L5, e-mail n° 1) : il dit l'entreprise " +
    "et l'heure limite dès le début (« Atelier Démo vous a écrit · gardée pour vous jusqu'à 18 h 00 »), " +
    "lisible une fois tronqué sur mobile.",
  "demande-appel-rappeler":
    "Objet validé mot pour mot par le dirigeant (règle « appel réel », A5) : « [Entreprise] : vous pouvez " +
    "rappeler d'ici [heure] ». L'entreprise et l'action viennent dès le début, lisibles une fois tronqués.",
  "demande-appel-reservee":
    "Objet validé mot pour mot par le dirigeant (règle « appel réel », A7) : « [Entreprise] vous est " +
    "réservée jusqu'au [date] ». L'entreprise et l'état viennent dès le début, lisibles une fois tronqués.",
  "demande-appel-offre":
    "Objet validé mot pour mot par le dirigeant (règle « appel réel », A1) : « [Entreprise] a écrit : vous " +
    "pouvez prendre cette demande d'ici [heure] ». L'entreprise et l'événement viennent dès le début.",
  "candidature-commercial-recap":
    "E-mail INTERNE à l'équipe. Le préfixe « [CANDIDATURE COMMERCIAL] » est une " +
    "étiquette de filtrage de boîte, pas une accroche : il doit rester entier.",
};

describe("Référentiel e-mail — objet (§3.4)", () => {
  for (const name of EMAIL_TEMPLATE_NAMES) {
    for (const locale of LOCALES) {
      it(`${name} (${locale}) : objet ≤ ${OBJET_MAX} caractères`, async () => {
        const { subject } = await renderEmailTemplate(name, locale, payloadDe(name));
        const derogation = OBJETS_HORS_BORNE[name];
        if (derogation !== undefined) {
          expect(subject.length, `${name} : dérogation enregistrée — ${derogation}`).toBeLessThan(
            80,
          );
          return;
        }
        expect(
          subject.length,
          `Objet de ${subject.length} caractères : « ${subject} ». Au-delà de ` +
            `${OBJET_MAX}, il est tronqué sur mobile — et c'est sur ce qu'il en ` +
            `reste que le destinataire décide d'ouvrir. Composer l'objet avec ` +
            `objetCompose() plutôt que d'interpoler une variable libre.`,
        ).toBeLessThanOrEqual(OBJET_MAX);
      });

      it(`${name} (${locale}) : objet sans suffixe de marque ni majuscules criées`, async () => {
        const { subject } = await renderEmailTemplate(name, locale, payloadDe(name));
        // Le nom d'expéditeur porte déjà « Axion-IA » : le répéter dans l'objet
        // coûte 11 des 45 caractères lisibles sans rien apprendre à personne.
        expect(subject, `« ${subject} » : suffixe de marque redondant`).not.toMatch(
          /[—·-]\s*Axion-IA\s*$/,
        );
        // §3.4 : ni majuscules intégrales, ni point d'exclamation.
        expect(subject, `« ${subject} » : point d'exclamation en objet`).not.toContain("!");
      });
    }
  }
});

describe("Référentiel e-mail — pré-en-tête (§3.5)", () => {
  for (const name of EMAIL_TEMPLATE_NAMES) {
    for (const locale of LOCALES) {
      it(`${name} (${locale}) : pré-en-tête présent, distinct de l'objet ET du titre`, async () => {
        const { subject, html } = await renderEmailTemplate(name, locale, payloadDe(name));
        // React Email rend le pré-en-tête dans un bloc masqué en tête de <body>.
        const m = html.match(/data-skip-in-text="true"[^>]*>([^<]*)/);
        expect(m, `${name} : aucun bloc de pré-en-tête rendu`).not.toBeNull();
        const preview = decodeEntites((m?.[1] ?? "").trim());

        expect(
          preview.length,
          `${name} : pré-en-tête vide — Gmail affiche alors le début du HTML`,
        ).toBeGreaterThan(0);

        /*
         * 🔴 Cette garde ne comparait au départ qu'à l'OBJET, et CINQ gabarits
         * sont passés au travers : `payment-failed`, `qualiopi-convocation`,
         * `podcast-demande-recue`, `rgpd-effacement-confirme` et
         * `candidature-commercial-recap` ont un objet distinct du titre — mais
         * leur pré-en-tête recopiait le TITRE.
         *
         * Le défaut ne s'est vu qu'en regardant la console d'administration,
         * qui affiche l'aperçu tel qu'un client de messagerie le rendra. Une
         * garde qui ne compare qu'à une des deux chaînes laisse passer la
         * moitié des cas : on compare désormais aux deux.
         */
        const titre = decodeEntites(
          (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "").replace(/<[^>]+>/g, ""),
        ).trim();

        for (const [quoi, valeur] of [
          ["l'objet", subject],
          ["le titre", titre],
        ] as const) {
          if (valeur.trim() === "") continue;
          expect(
            norm(preview),
            `${name} : le pré-en-tête répète ${quoi} (« ${preview} »). Il le ` +
              `PROLONGE — l'objet dit quoi, le pré-en-tête dit l'échéance, le ` +
              `montant, le délai. Le répéter, c'est n'en avoir aucun.`,
          ).not.toBe(norm(valeur));
        }
      });
    }
  }
});

describe("Référentiel e-mail — régime de famille (§2.5, §5.1, §5.4)", () => {
  for (const name of EMAIL_TEMPLATE_NAMES) {
    it(`${name} (fr) : respecte le régime de sa famille`, async () => {
      const { html } = await renderEmailTemplate(name, "fr", payloadDe(name));
      const famille = familleDe(html);
      const regime = REGIME_FAMILLE[famille];

      // ── Budget de liens (§5.4) ──────────────────────────────────────────
      const liens = liensDistincts(html);
      const information = LIENS_D_INFORMATION_HORS_BUDGET[name];
      if (information) {
        const trouves = [...liens].filter((l) => information.test(l));
        // Contre-témoin : une exception qui ne sert plus rougit.
        expect(trouves, `${name} : lien d'information déclaré mais absent`).toHaveLength(1);
        liens.delete(trouves[0]!);
      }
      expect(
        liens.size,
        `${name} (famille ${famille}) : ${liens.size} liens distincts pour un ` +
          `budget de ${regime.budgetLiens}. Au-delà, deux effets mesurables — ` +
          `dilution de l'attention, et hausse du classement en spam (le ratio ` +
          `liens/texte est un critère de filtrage). Liens : ${[...liens].join(", ")}`,
      ).toBeLessThanOrEqual(regime.budgetLiens);

      // ── Partage et preuve sociale (§5.1 règle 3) ────────────────────────
      if (!regime.partage) {
        expect(html, `${name} : bloc de parrainage interdit en famille ${famille}`).not.toContain(
          "Partager sur LinkedIn",
        );
        expect(html, `${name} : demande d'avis interdite en famille ${famille}`).not.toContain(
          "Laisser un avis",
        );
      }

      // ── Réseaux sociaux (§2.5) ──────────────────────────────────────────
      if (regime.reseauxSociaux === "aucun") {
        expect(html, `${name} : aucun réseau social en famille A`).not.toContain("linkedin.com");
        expect(html, `${name} : aucun réseau social en famille A`).not.toContain("facebook.com");
      }

      // ── Soupape de réponse (§4.3) ───────────────────────────────────────
      // ⛔ Jamais en famille A : un e-mail de sécurité doit avoir exactement un
      // lien et zéro distraction. C'est ce dépouillement qu'on apprend aux gens
      // à reconnaître comme la marque d'un vrai message de sécurité.
      // 2026-09-29 (Will) : plus de variante tutoyée — tous les gabarits
      // vouvoient, tunnel apporteur compris.
      const soupape = /Répondez simplement à cet e-mail/;
      // S11 : une alerte interne (à l'équipe) ne demande pas de répondre.
      if (famille2027(name) === "alertes") {
        expect(html, `${name} : alerte interne sans soupape de réponse`).not.toMatch(soupape);
      } else if (regime.soupapeReponse) {
        expect(html, `${name} : soupape de réponse attendue en famille ${famille}`).toMatch(
          soupape,
        );
      } else {
        expect(html, `${name} : soupape de réponse interdite en famille A`).not.toMatch(soupape);
      }

      // ── Désabonnement (§2.5) ────────────────────────────────────────────
      // On ne se désabonne pas d'une facture ni d'une alerte de sécurité.
      if (famille === "A") {
        expect(html, `${name} : pas de désabonnement en famille A`).not.toContain("Se désabonner");
      }
    });
  }
});

describe("Référentiel e-mail — mentions légales et expéditeur", () => {
  for (const name of EMAIL_TEMPLATE_NAMES) {
    it(`${name} (fr) : identité légale complète en pied (LCEN art. 1-1)`, async () => {
      const { html } = await renderEmailTemplate(name, "fr", payloadDe(name));
      // 🔴 Ces trois valeurs venaient de `process.env.COMPANY_*`, dont le repli
      // était la CHAÎNE VIDE, filtrée en silence. Le worker qui rend et envoie
      // les e-mails est une application Coolify DISTINCTE, avec son propre
      // environnement : une identité correcte sur le site ne prouvait rien sur
      // ce que recevaient les destinataires.
      expect(html, `${name} : raison sociale absente du pied`).toContain(EMAIL_LEGAL.legalName);
      expect(html, `${name} : adresse du siège absente du pied`).toContain(EMAIL_LEGAL.address);
      expect(html, `${name} : complément de domiciliation affiché`).not.toMatch(
        /bo[îi]te\s*53|ELITE BUREAUX/i,
      );
      expect(html, `${name} : identifiant SIREN absent du pied`).toContain(EMAIL_LEGAL.siren);
    });

    it(`${name} (fr) : aucune adresse noreply@ visible (§3.2)`, async () => {
      const { html, text } = await renderEmailTemplate(name, "fr", payloadDe(name));
      for (const [ou, contenu] of [
        ["html", html],
        ["texte", text],
      ] as const) {
        expect(
          contenu.toLowerCase(),
          `${name} (${ou}) : « noreply@ » ferme la porte au destinataire au ` +
            `moment exact où il a besoin d'aide, et les fournisseurs de ` +
            `messagerie le lisent comme un signal négatif.`,
        ).not.toContain("noreply@");
      }
    });
  }
});

describe("Référentiel e-mail — poids du message (§8)", () => {
  /**
   * 100 Ko, la borne du §8.
   *
   * 🔑 Ce n'est pas une préoccupation de performance : c'est une question de
   * CONFORMITÉ. Gmail tronque un message au-delà d'environ 102 Ko et affiche
   * « Message tronqué » avec un lien « Afficher le message intégral ». Ce qu'il
   * coupe, c'est la FIN — donc le pied de page, donc les mentions légales de la
   * LCEN et le lien de désabonnement. Un e-mail trop lourd devient, pour la
   * plupart de ses destinataires, un e-mail sans mentions légales.
   */
  const POIDS_MAX_OCTETS = 100 * 1024;

  for (const name of EMAIL_TEMPLATE_NAMES) {
    it(`${name} (fr) : HTML sous 100 Ko`, async () => {
      const { html } = await renderEmailTemplate(name, "fr", payloadDe(name));
      const octets = Buffer.byteLength(html, "utf8");
      expect(
        octets,
        `${name} : ${(octets / 1024).toFixed(1)} Ko. Au-delà de 100 Ko, Gmail ` +
          `tronque le message — et ce qu'il coupe en premier, c'est le pied de ` +
          `page : mentions légales et désabonnement disparaissent.`,
      ).toBeLessThan(POIDS_MAX_OCTETS);
    });
  }
});

describe("Référentiel e-mail — première phrase optimisée pour les résumés IA (§3.6)", () => {
  // Apple Intelligence, Gmail/Gemini et Outlook Copilot résument l'e-mail dans la LISTE de la
  // boîte de réception, à partir des 100 premiers caractères du corps : la salutation y occupe
  // au plus 40 caractères, l'information au moins 60. Une salutation seule sur sa ligne est
  // interdite partout.
  //
  // 🔴 2026-11-17 — l'ancienne garde de ce bloc testait la devise du châssis, pas le corps. Elle
  // cherchait « la première ligne de plus de 12 caractères » du rendu texte ; or le pré-en-tête
  // est sauté de ce rendu (`data-skip-in-text`) et le logo est une image, si bien que cette ligne
  // était « Le partenaire IA de bout en bout des PME » (ou l'URL du logo), la même pour tous les
  // gabarits : verte quoi qu'écrive le corps. Preuve dans la description de la PR du lot S1.
  // La règle n'est pas affaiblie : elle est mesurée sur le CORPS réel (repères `data-bloc`),
  // refuse une salutation isolée n'importe où, et le pré-en-tête est gardé à part.
  //
  // Les gabarits non encore migrés (`data-destinataire` absent) sont couverts par le cliquet
  // `salutationHorsOuverture` de `__tests__/cliquets/` ; ils sortent de la liste à leur migration.
  const enDette = new Set(Object.values(GROUPES).flatMap((g) => g.dettes.salutationHorsOuverture));

  for (const name of EMAIL_TEMPLATE_NAMES) {
    it(`${name} (fr) : aucune salutation isolée dans le corps, pré-en-tête sans salutation`, async () => {
      const { html } = await renderEmailTemplate(name, "fr", payloadDe(name));
      // Le bloc ouverture n'a aucune dette : une salutation seule y est toujours refusée.
      expect(lignesSalutationIsolee(ouvertureParagraphes(html)), `${name} : ouverture`).toEqual([]);
      const isolees = lignesSalutationIsolee(corpsParagraphes(html));
      if (!enDette.has(name)) {
        expect(
          isolees,
          `${name} : le corps porte « ${isolees[0] ?? ""} » seul sur sa ligne. Les résumés ` +
            `affichés dans la boîte de réception se construisent sur les 100 premiers ` +
            `caractères : la salutation et l'information vont sur la MÊME ligne ` +
            `(« Bonjour Marie, votre place est réservée… »).`,
        ).toEqual([]);
      }
      if (!PREHEADER_DEPUIS_TEXTE_LIBRE.includes(name)) {
        expect(
          fautePreEnTete(html),
          `${name} : le pré-en-tête commence par une salutation.`,
        ).toBeNull();
      }
    });
  }
});

/**
 * Témoin de la LECTURE de famille (2026-09-21).
 *
 * Les quatre e-mails du réseau d'apporteurs sont les seuls de la famille B à
 * retirer la rangée sociale (`sansReseauxSociaux`, §5.4). Ils sont donc le seul
 * endroit du dépôt où un prédicat qui DEVINE la famille d'après le pied de page
 * se trompe. C'est arrivé : `familleDe()` les classait en C, et la garde du
 * budget juste au-dessus est restée VERTE parce qu'ils rendent exactement 4 URL
 * — le budget de la famille C. Un `4 <= 4` fortuit.
 *
 * Corriger le prédicat ne suffit pas : rien, dans la garde du budget, ne
 * distingue « lu correctement en B, budget 9 » de « deviné en C, budget 4 »
 * tant que ces gabarits restent sous 4 liens. Ce témoin fixe donc le résultat
 * lui-même, et il rougit si quelqu'un revient à une déduction par le contenu.
 */
const GABARITS_RESEAU_SANS_RANGEE_SOCIALE = [
  "lead-apporteur-recu",
  "lead-apporteur-relance",
  "candidature-commercial-confirmee",
  "apporteur-invitation-appel",
  "apporteur-invitation-relance",
  // 2026-12-08 — « après notre échange » et ses rappels J+3 / J+5.
  "apporteur-apres-echange",
  // 2026-09-28 — l'issue de l'échange (absent, retenu, non retenu).
  "apporteur-issue-absent",
  "apporteur-issue-retenu",
  "apporteur-issue-non-retenu",
] as const;

describe("Référentiel e-mail — la famille se LIT, elle ne se devine pas", () => {
  for (const name of GABARITS_RESEAU_SANS_RANGEE_SOCIALE) {
    for (const locale of LOCALES) {
      it(`${name} (${locale}) : famille B, sans porter un seul lien social`, async () => {
        const { html } = await renderEmailTemplate(name, locale, payloadDe(name));

        // La prémisse du témoin : ces gabarits retirent bien la rangée sociale.
        // Si elle tombe, le témoin ne prouve plus rien — il doit le dire.
        expect(
          html,
          `${name} : ce gabarit est censé retirer la rangée sociale ` +
            `(sansReseauxSociaux). S'il la porte de nouveau, ce témoin ne garde ` +
            `plus rien et le budget de liens est à recalculer.`,
        ).not.toContain("facebook.com");

        expect(
          familleDe(html),
          `${name} : famille lue dans le HTML. Un « C » ici signifie que la ` +
            `famille est DÉDUITE du pied de page au lieu d'être lue sur ` +
            `l'estampille data-famille — et que le budget appliqué est 4 au ` +
            `lieu de 9.`,
        ).toBe("B");

        expect(
          REGIME_FAMILLE[familleDe(html)].budgetLiens,
          `${name} : budget de la famille B`,
        ).toBe(9);
      });
    }
  }
});
