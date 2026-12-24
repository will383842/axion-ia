// Email — accuse reception contact (Sprint 15 / M8 step 4).

import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { PiecesJointesRecues } from "./_pieces-jointes-recues";
import { salutation } from "../salutation";
import { libelleDemande } from "../../contact/libelle-demande";
import {
  UNIFIED_CONTACT_TYPES,
  type UnifiedContactType,
} from "../../schemas/unified-contact-schema";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** Hérité, jamais utilisé pour saluer (voir `salutation`). */
  contactName?: string;
  civilite?: string;
  prenom?: string;
  nomFamille?: string;
  submissionId: string;
  /** Type de la demande (liste fermée) et sous-type (jamais recopié, voir `libelleDemande`). */
  type?: unknown;
  subType?: unknown;
  /** [E2] Demande venue de la page d'un collaborateur : accusé fusionné (champ facultatif). */
  equipe?: EquipePayload;
  /** [Règle « appel réel », C1] Accusé qui annonce qui rappelle (champ facultatif ; absent : rendu d'avant, à l'octet). */
  appel?: AppelPayload;
}

/** C1. `v: 1` exigée : une autre version, ou une forme illisible, est ignorée (le rendu d'avant, vrai, est gardé). */
interface AppelPayload {
  v: 1;
  /** Une offre est ouverte : un collaborateur indépendant peut rappeler. Sinon : l'équipe seule. */
  offreOuverte: boolean;
  /** Prénom du collaborateur ; requis si `offreOuverte`. */
  prenom?: string;
  /** Heure promise, déjà en heure de Paris : « 18 h », « demain 12 h », « jeudi 17 décembre 12 h ». Absente ou illisible : « rapidement ». */
  promesse?: string;
}

/** Heure promise : lettres, chiffres, apostrophes, espaces, puis « 18 h » ou « 18 h 30 ». Insérée telle quelle. */
const PROMESSE_APPEL = /^[\p{L}0-9' ]{0,50}\d{1,2} h( \d{2})?$/u;

/** Lecture défensive de `appel` (jamais de confiance à la charge) : `null` = rendu d'avant. */
function lireAppel(v: unknown): AppelPayload | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  if (a["v"] !== 1 || typeof a["offreOuverte"] !== "boolean") return null;
  const prenom =
    typeof a["prenom"] === "string" ? a["prenom"].replace(/\s+/g, " ").trim().slice(0, 80) : "";
  // Offre ouverte sans prénom : on ne sait pas qui rappelle, on ne l'invente pas : rendu d'avant.
  if (a["offreOuverte"] && !prenom) return null;
  const promesse =
    typeof a["promesse"] === "string" && PROMESSE_APPEL.test(a["promesse"].trim())
      ? a["promesse"].trim()
      : undefined;
  return {
    v: 1,
    offreOuverte: a["offreOuverte"],
    ...(prenom ? { prenom } : {}),
    ...(promesse ? { promesse } : {}),
  };
}

/** Textes de C1 (règle « appel réel »). */
export const COPY_APPEL_CLIENT = {
  objet: "Votre demande est bien arrivée",
  recu: "Votre demande est bien arrivée.",
  qui: (a: AppelPayload): string => {
    const quand = a.promesse ? `d'ici ${a.promesse}` : "rapidement";
    return a.offreOuverte
      ? `${a.prenom}, collaborateur d'Axion-IA.com, ou notre équipe vous contacte ${quand}.`
      : `Notre équipe vous contacte ${quand}.`;
  },
  reponse: "Vous pouvez aussi répondre à cet e-mail.",
} as const;

interface EquipePayload {
  prenom: string;
  accord?: "f" | "m";
  informe: boolean;
  rappelSouhaite: boolean;
  /** Chaîne complète, ex. `equipe-marie-lyon-email`. */
  depuis: string;
  /** [DEM-1g] Jour de Paris où Axion-IA.com rappelle, ex. `lundi 7 décembre` (facultatif). */
  rappelLe?: string;
  /**
   * [L5, régime garde] Heure promise au client, déjà en heure de Paris : « aujourd'hui à 19 h »,
   * « jeudi 17 décembre à 12 h ». Présente, l'accusé prend le texte validé du régime garde ; absente,
   * texte inchangé (un worker antérieur ignore le champ).
   */
  promesse?: string;
  /** Accord du client (« f » : appelée, « m » : appelé) ; absent : « appelé(e) ». */
  accordClient?: "f" | "m";
}

/** Heure promise : lettres, chiffres, apostrophes et espaces, puis « à 19 h » ou « à 19 h 30 ». */
const PROMESSE = /^[\p{L}0-9' ]{3,50} à \d{1,2} h( \d{2})?$/u;

/** Jour + quantième + mois, rien d'autre : la valeur est insérée telle quelle dans l'e-mail. */
const JOUR_RAPPEL =
  /^(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) (1er|[1-9]|[12]\d|3[01]) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)$/;

/** Lecture défensive du champ `equipe` (jamais de confiance à la charge). */
function lireEquipe(v: unknown): EquipePayload | null {
  if (!v || typeof v !== "object") return null;
  const e = v as Record<string, unknown>;
  if (typeof e.prenom !== "string" || e.prenom === "") return null;
  if (typeof e.depuis !== "string" || e.depuis === "") return null;
  return {
    prenom: e.prenom,
    ...(e.accord === "f" || e.accord === "m" ? { accord: e.accord } : {}),
    informe: e.informe === true,
    rappelSouhaite: e.rappelSouhaite === true,
    depuis: e.depuis,
    ...(typeof e.rappelLe === "string" && JOUR_RAPPEL.test(e.rappelLe)
      ? { rappelLe: e.rappelLe }
      : {}),
    ...(typeof e.promesse === "string" && PROMESSE.test(e.promesse)
      ? { promesse: e.promesse }
      : {}),
    ...(e.accordClient === "f" || e.accordClient === "m" ? { accordClient: e.accordClient } : {}),
  };
}

/** Textes de l'accusé fusionné (§14.3, #13). */
const EQUIPE_FR = {
  objet: "Axion-IA.com a bien reçu votre message",
  recu: "Axion-IA.com a bien reçu votre message et vous répond.",
  informe: (prenom: string, accord: "f" | "m" | undefined) =>
    accord === "f"
      ? `${prenom}, collaboratrice Axion-IA.com, en est informée.`
      : accord === "m"
        ? `${prenom}, collaborateur Axion-IA.com, en est informé.`
        : `${prenom}, de l'équipe Axion-IA.com, pourra en prendre connaissance.`,
  rappel: (prenom: string, accord: "f" | "m" | undefined, rappelLe?: string) =>
    `Vous avez indiqué souhaiter, si possible, être rappelé par ${prenom} : ${prenom} est ${accord === "f" ? "informée" : accord === "m" ? "informé" : "informé(e)"} de votre souhait. ${rappelLe ? EQUIPE_FR.rappelLe(rappelLe) : "Axion-IA.com vous rappelle."}`,
  /** [DEM-1g] Phrase F2 de l'e-mail : Axion-IA.com seule, toujours une date. */
  rappelLe: (jour: string) => `Vous êtes rappelé le ${jour}.`,
  question: "Une simple question ? Répondez à cet e-mail.",
  cta: "Réserver un appel (gratuit)",
  /** [L5] Textes validés du régime garde (axion-plans-prive, demandes-garde/emails.md, n° 9). */
  garde: {
    recu: "Votre message à Axion-IA.com est bien arrivé.",
    /** Jamais d'heure : seul le jour de la promesse est dit (« aujourd'hui », « demain » ou « le jeudi 17 décembre »). */
    appele: (promesse: string) => {
      const jour = promesse.replace(/ à \d{1,2} h( \d{2})?$/, "").trim();
      if (!jour) return "Axion-IA.com vous rappelle.";
      return /^(aujourd'hui|demain)$/i.test(jour)
        ? `Vous êtes rappelé ${jour}.`
        : `Vous êtes rappelé le ${jour}.`;
    },
    personne: (a: "f" | "m" | undefined) =>
      `Personne ne vous a ${a === "f" ? "rappelée" : a === "m" ? "rappelé" : "rappelé(e)"} ? Répondez à cet e-mail.`,
    cta: "Écrire à Axion-IA.com",
  },
} as const;

const COPY = {
  fr: {
    title: "Message bien reçu",
    // Pré-en-tête (§3.5) : il PROLONGE l'objet au lieu de le répéter. L'objet dit
    // que le message est arrivé ; celui-ci rappelle que la référence de la demande
    // est dans le message. Aucun délai de réponse n'est promis (décision du 11/11/2026).
    preview: "Message bien reçu — la référence de votre demande est dans le message.",
    cta: "Réserver un appel",
    // Lot L3b : un accusé automatique tombe parfois dans les indésirables.
    indesirables: "Si vous ne voyez pas notre réponse, vérifiez vos indésirables.",
    // Ajout du 2026-11-06 (ordre de Will) : le formulaire accepte n'importe quelle
    // adresse ; si quelqu'un a saisi celle d'un tiers, ce tiers sait quoi faire.
    pasVous:
      "Si vous n'êtes pas à l'origine de ce message, ignorez-le ou répondez-nous : nous effaçons vos données.",
    refRow: (id: string) => `Référence : ${id}`,
  },
  en: {
    title: "Message received",
    preview: "Message received — your request reference is in the message.",
    cta: "Book a call",
    indesirables: "If you do not see our reply, please check your spam folder.",
    pasVous:
      "If you did not send this message, please ignore it or reply to us: we will erase your data.",
    refRow: (id: string) => `Reference: ${id}`,
  },
} as const;

/**
 * Fiche L1 : un accusé qui parle de SA demande. Ni délai, ni identifiant, ni texte saisi.
 * `audit`, `implementation` et `devis` ont leur gabarit : reçus ici (charge d'une application
 * ancienne, accusé fusionné ignoré en anglais), ils prennent la variante `general`.
 */
type Variante = Exclude<UnifiedContactType, "audit" | "implementation" | "devis"> | "general";

interface TexteVariante {
  /** Objet de l'e-mail et titre. */
  objet: string;
  preview: string;
  surtitre: string;
  /** Suit la salutation, sur la même ligne. */
  recu: (libelle: string | null) => string;
  suite: string;
}

const VARIANTES: Record<"fr" | "en", Record<Variante, TexteVariante>> = {
  fr: {
    journee_ia: {
      objet: "Votre demande de Journée IA est bien reçue",
      preview: "Un premier échange, puis nous choisissons la date avec vous.",
      surtitre: "Demande de Journée IA",
      recu: () => "nous avons bien reçu votre demande de Journée IA.",
      suite:
        "Nous revenons vers vous pour un premier échange : votre activité, vos outils et ce que vous voulez améliorer. Nous choisissons ensuite la date avec vous.",
    },
    formation: {
      objet: "Votre demande de formation est bien reçue",
      preview: "Un premier échange pour adapter la formation à votre équipe.",
      surtitre: "Demande de formation",
      recu: (l) =>
        l
          ? `nous avons bien reçu votre demande de formation «\u00a0${l}\u00a0».`
          : "nous avons bien reçu votre demande de formation.",
      suite:
        "Nous allons vous contacter pour un premier échange : votre équipe, ce qu'elle fait aujourd'hui et ce que vous attendez de la formation. C'est à partir de cet échange que nous vous proposons un programme, des dates et un devis.",
    },
    un_a_un: {
      objet: "Votre demande de coaching est bien reçue",
      preview: "Un premier échange pour définir ce que vous voulez travailler.",
      surtitre: "Demande de coaching",
      recu: () => "nous avons bien reçu votre demande de coaching individuel.",
      suite:
        "Nous allons vous contacter pour un premier échange : vos outils, vos priorités et ce que vous voulez obtenir. Nous vous proposons ensuite un format et des dates.",
    },
    presse: {
      objet: "Votre demande presse est bien reçue",
      preview: "Nous revenons vers vous ; l'espace presse est déjà en ligne.",
      surtitre: "Demande presse",
      recu: () => "nous avons bien reçu votre demande presse.",
      suite:
        "Nous revenons vers vous pour convenir du format : interview, informations ou visuels. Si votre sujet a une date de bouclage, indiquez-la-nous : nous en tiendrons compte.",
    },
    recrutement: {
      objet: "Votre candidature est bien reçue",
      preview: "Elle est enregistrée ; nous vous recontactons si un besoin correspond.",
      surtitre: "Candidature",
      recu: () => "nous avons bien reçu votre candidature.",
      suite:
        "Elle est enregistrée avec les autres candidatures. Si un besoin correspond à votre profil, nous vous recontactons pour en parler.",
    },
    investisseur: {
      objet: "Votre prise de contact est bien reçue",
      preview: "Votre message est transmis à notre fondateur, qui le lit personnellement.",
      surtitre: "Prise de contact investisseur",
      recu: () =>
        "nous avons bien reçu votre message au sujet d'un investissement ou d'un rapprochement.",
      suite:
        "Il est transmis à notre fondateur, qui le lit personnellement. S'il y a lieu d'aller plus loin, il revient vers vous pour convenir d'un échange.",
    },
    speaker: {
      objet: "Votre invitation est bien reçue",
      preview: "Nous regardons la date, le public et le format de votre événement.",
      surtitre: "Invitation à intervenir",
      recu: () => "nous avons bien reçu votre invitation à intervenir lors de votre événement.",
      suite:
        "Nous regardons la date, le public et le format proposés, puis nous revenons vers vous pour en parler. Si certains éléments manquent encore (date, lieu, durée, public attendu), vous pouvez nous les transmettre.",
    },
    support_client: {
      objet: "Votre demande d'assistance est bien reçue",
      preview: "Elle est rattachée à votre dossier ; nous revenons vers vous.",
      surtitre: "Demande d'assistance",
      recu: () => "nous avons bien reçu votre demande d'assistance.",
      suite:
        "Elle est rattachée à votre dossier et nous revenons vers vous pour la résoudre. Si un élément nouveau apparaît d'ici là (message d'erreur, capture d'écran), vous pouvez nous l'envoyer : il rejoindra votre demande.",
    },
    partenariat: {
      objet: "Votre proposition est bien reçue",
      preview: "Nous l'étudions, puis nous revenons vers vous pour en parler.",
      surtitre: "Proposition de partenariat",
      recu: () => "nous avons bien reçu votre proposition de partenariat.",
      suite:
        "Nous l'étudions pour voir comment elle s'articule avec ce que nous faisons pour nos clients, puis nous revenons vers vous pour en parler.",
    },
    autre: {
      objet: "Votre message est bien reçu",
      preview: "Il est lu par notre équipe, qui revient vers vous.",
      surtitre: "Message",
      recu: () => "nous avons bien reçu votre message.",
      suite: "Il est lu par notre équipe, et nous revenons vers vous.",
    },
    general: {
      objet: "Votre demande est bien reçue",
      preview: "Elle est lue par notre équipe, qui revient vers vous.",
      surtitre: "Demande",
      recu: () => "nous avons bien reçu votre demande.",
      suite: "Elle est lue par notre équipe, et nous revenons vers vous.",
    },
  },
  en: {
    journee_ia: {
      objet: "Your AI Day request has been received",
      preview: "A first conversation, then we choose the date together.",
      surtitre: "AI Day request",
      recu: () => "we have received your AI Day request.",
      suite:
        "We will get back to you for a first conversation: your business, your tools and what you want to improve. We then choose the date with you.",
    },
    formation: {
      objet: "Your training request has been received",
      preview: "A first conversation to tailor the training to your team.",
      surtitre: "Training request",
      recu: (l) =>
        l
          ? `we have received your training request “${l}”.`
          : "we have received your training request.",
      suite:
        "We will contact you for a first conversation: your team, how it works today and what you expect from the training. From that conversation we propose a programme, dates and a quote.",
    },
    un_a_un: {
      objet: "Your coaching request has been received",
      preview: "A first conversation to define what you want to work on.",
      surtitre: "Coaching request",
      recu: () => "we have received your one-to-one coaching request.",
      suite:
        "We will contact you for a first conversation: your tools, your priorities and what you want to achieve. We then propose a format and dates.",
    },
    presse: {
      objet: "Your press request has been received",
      preview: "We will get back to you; our press area is already online.",
      surtitre: "Press request",
      recu: () => "we have received your press request.",
      suite:
        "We will get back to you to agree on the format: interview, information or visuals. If your piece has a deadline, let us know and we will take it into account.",
    },
    recrutement: {
      objet: "Your application has been received",
      preview: "It is on file; we will contact you if a need matches your profile.",
      surtitre: "Application",
      recu: () => "we have received your application.",
      suite:
        "It is on file with the other applications. If a need matches your profile, we will contact you to talk about it.",
    },
    investisseur: {
      objet: "Your message has been received",
      preview: "Your message goes to our founder, who reads it personally.",
      surtitre: "Investor enquiry",
      recu: () => "we have received your message about an investment or a merger.",
      suite:
        "It goes to our founder, who reads it personally. If there is a case for going further, he will get back to you to arrange a conversation.",
    },
    speaker: {
      objet: "Your invitation has been received",
      preview: "We are looking at the date, audience and format of your event.",
      surtitre: "Speaking invitation",
      recu: () => "we have received your invitation to speak at your event.",
      suite:
        "We are looking at the proposed date, audience and format, and will get back to you to discuss it. If some details are still missing (date, venue, length, expected audience), feel free to send them to us.",
    },
    support_client: {
      objet: "Your support request has been received",
      preview: "It is attached to your file; we will get back to you.",
      surtitre: "Support request",
      recu: () => "we have received your support request.",
      suite:
        "It is attached to your file and we will get back to you to resolve it. If anything new comes up in the meantime (error message, screenshot), send it to us and it will be added to your request.",
    },
    partenariat: {
      objet: "Your proposal has been received",
      preview: "We are reviewing it and will get back to you to discuss it.",
      surtitre: "Partnership proposal",
      recu: () => "we have received your partnership proposal.",
      suite:
        "We are reviewing how it fits with what we do for our clients, and will get back to you to discuss it.",
    },
    autre: {
      objet: "Your message has been received",
      preview: "Our team reads it and will get back to you.",
      surtitre: "Message",
      recu: () => "we have received your message.",
      suite: "Our team reads it, and we will get back to you.",
    },
    general: {
      objet: "Your request has been received",
      preview: "Our team reads it and will get back to you.",
      surtitre: "Request",
      recu: () => "we have received your request, thank you.",
      suite: "Our team reads it, and we will get back to you.",
    },
  },
};

/** La variante d'une charge : valeur hors liste fermée (ou absente) = « general ». */
function varianteDe(type: unknown): Variante {
  const connu = UNIFIED_CONTACT_TYPES.find((t) => t === type);
  if (!connu || connu === "audit" || connu === "implementation" || connu === "devis") {
    return "general";
  }
  return connu;
}

export const contactConfirmedSubject = (locale: Locale, p: Record<string, unknown>): string => {
  if (locale === "fr") {
    if (lireAppel(p["appel"])) return COPY_APPEL_CLIENT.objet;
    const equipe = lireEquipe(p["equipe"]);
    if (equipe) return equipe.promesse ? "Votre demande est bien arrivée" : EQUIPE_FR.objet;
  }
  return VARIANTES[locale][varianteDe(p["type"])].objet;
};

export function ContactConfirmedEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const t = COPY[locale];
  // EN désactivé (AGENTS.md) : l'accusé fusionné n'existe qu'en français, l'anglais garde son texte.
  const equipe = locale === "fr" ? lireEquipe(p.equipe) : null;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const garde = equipe?.promesse ? equipe : null;
  // [C1] `appel` prime sur le régime garde : même accusé, une phrase de plus qui dit qui rappelle. Français seul.
  const appel = locale === "fr" ? lireAppel(p.appel) : null;
  if (appel) {
    const a = COPY_APPEL_CLIENT;
    return (
      <EmailLayout
        famille="B"
        signature="equipe"
        preview={t.preview}
        title={t.title}
        locale={locale}
      >
        <Text style={emailStyles.paragraphStyle}>{`${a.recu} ${a.qui(appel)} ${a.reponse}`}</Text>
        <PiecesJointesRecues locale={locale} payload={payload} />
        <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
          {t.refRow(p.submissionId)}
        </Text>
        <Text style={emailStyles.paragraphStyle}>{t.indesirables}</Text>
        <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
          {t.pasVous}
        </Text>
      </EmailLayout>
    );
  }
  if (garde?.promesse) {
    const g = EQUIPE_FR.garde;
    return (
      <EmailLayout
        famille="B"
        signature="equipe"
        preview={t.preview}
        title={t.title}
        cta={{
          label: g.cta,
          href: `${baseUrl}/fr/contact?depuis=${garde.depuis}`,
        }}
        locale={locale}
      >
        <Text style={emailStyles.paragraphStyle}>{salutation(p, locale)}</Text>
        <Text style={emailStyles.paragraphStyle}>{g.recu}</Text>
        <Text style={emailStyles.paragraphStyle}>{g.appele(garde.promesse)}</Text>
        <Text style={emailStyles.paragraphStyle}>{g.personne(garde.accordClient)}</Text>
      </EmailLayout>
    );
  }
  if (!equipe) {
    const type = varianteDe(p.type);
    const v = VARIANTES[locale][type];
    const libelle = libelleDemande(type, p.subType, locale);
    return (
      <EmailLayout
        famille="B"
        signature="equipe"
        preview={v.preview}
        title={v.objet}
        eyebrow={v.surtitre}
        ouverture={`${salutation(p, locale)} ${v.recu(libelle)}`}
        cta={{
          label: t.cta,
          href: `${baseUrl}/${locale === "en" ? "en/book-a-call" : "fr/appel"}?depuis=email-contact`,
        }}
        locale={locale}
      >
        <Text style={emailStyles.paragraphStyle}>{v.suite}</Text>
        <PiecesJointesRecues locale={locale} payload={payload} />
        <Text style={emailStyles.paragraphStyle}>{t.indesirables}</Text>
        <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
          {t.pasVous}
        </Text>
      </EmailLayout>
    );
  }
  return (
    <EmailLayout
      famille="B"
      signature="equipe"
      preview={t.preview}
      title={t.title}
      // 🔴 Corrigé le 2026-08-16 : le bouton « Voir le calendrier » pointait sur
      // `/interventions`, une page de présentation des prestations — pas un
      // calendrier. Un destinataire qui suivait la promesse du texte (« passez
      // directement par notre calendrier de réservation ») atterrissait sur
      // autre chose. La page de réservation du site est `/appel`.
      cta={{
        label: garde ? EQUIPE_FR.garde.cta : EQUIPE_FR.cta,
        href: garde
          ? `${baseUrl}/fr/contact?depuis=${equipe.depuis}`
          : `${baseUrl}/fr/appel?depuis=${equipe.depuis}`,
      }}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>{salutation(p, locale)}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {equipe.informe
          ? `${EQUIPE_FR.recu} ${EQUIPE_FR.informe(equipe.prenom, equipe.accord)}`
          : EQUIPE_FR.recu}
      </Text>
      {equipe.informe && equipe.rappelSouhaite ? (
        <Text style={emailStyles.paragraphStyle}>
          {EQUIPE_FR.rappel(equipe.prenom, equipe.accord, equipe.rappelLe)}
        </Text>
      ) : equipe.rappelLe ? (
        <Text style={emailStyles.paragraphStyle}>{EQUIPE_FR.rappelLe(equipe.rappelLe)}</Text>
      ) : null}
      <PiecesJointesRecues locale={locale} payload={payload} />
      <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
        {t.refRow(p.submissionId)}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{t.indesirables}</Text>
      <Text style={emailStyles.paragraphStyle}>{EQUIPE_FR.question}</Text>
      <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
        {t.pasVous}
      </Text>
    </EmailLayout>
  );
}
