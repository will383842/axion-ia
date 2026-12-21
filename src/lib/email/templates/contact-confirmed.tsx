// Email — accuse reception contact (Sprint 15 / M8 step 4).

import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { PiecesJointesRecues } from "./_pieces-jointes-recues";
import { salutation } from "../salutation";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** Hérité, jamais utilisé pour saluer (voir `salutation`). */
  contactName?: string;
  civilite?: string;
  prenom?: string;
  nomFamille?: string;
  submissionId: string;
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
  cta: "Réserver un appel (45 min, gratuit)",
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
    // §12.2 question 2 : « La première phrase parle-t-elle de LUI plutôt que
    // de nous ? » « Nous avons bien reçu… » parlait de nous. La refonte du
    // 2026-08-31 avait corrigé l'ORDRE (l'info avant la politesse) sans
    // corriger la VOIX — deux choses distinctes.
    body: "Votre message est bien arrivé. Nous revenons vers vous.",
    // 🔴 Corrigé le 2026-08-16. Le texte promettait « notre calendrier de
    // réservation » et le bouton disait « Voir le calendrier » — alors que le
    // site n'expose pas de calendrier public, mais une page de réservation
    // d'appel. Changer la destination sans changer le libellé aurait laissé la
    // moitié du défaut : un bouton qui annonce autre chose que ce qu'il ouvre.
    next: "Pour les sujets urgents (intervention sous 7 jours), réservez directement un appel avec nous.",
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
    body: "Your message has arrived. We will get back to you.",
    next: "For urgent topics (session within 7 days), book a call with us directly.",
    cta: "Book a call",
    indesirables: "If you do not see our reply, please check your spam folder.",
    pasVous:
      "If you did not send this message, please ignore it or reply to us: we will erase your data.",
    refRow: (id: string) => `Reference: ${id}`,
  },
} as const;

export const contactConfirmedSubject = (locale: Locale, p: Record<string, unknown>): string =>
  locale === "fr"
    ? lireAppel(p["appel"])
      ? COPY_APPEL_CLIENT.objet
      : lireEquipe(p["equipe"])?.promesse
        ? "Votre demande est bien arrivée"
        : lireEquipe(p["equipe"])
          ? EQUIPE_FR.objet
          : "Message bien reçu"
    : "Message received";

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
        label: garde ? EQUIPE_FR.garde.cta : equipe ? EQUIPE_FR.cta : t.cta,
        href: garde
          ? `${baseUrl}/fr/contact?depuis=${equipe?.depuis ?? "email-contact"}`
          : equipe
            ? `${baseUrl}/fr/appel?depuis=${equipe.depuis}`
            : `${baseUrl}/${locale === "en" ? "en/book-a-call" : "fr/appel"}?depuis=email-contact`,
      }}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>{salutation(p, locale)}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {equipe
          ? equipe.informe
            ? `${EQUIPE_FR.recu} ${EQUIPE_FR.informe(equipe.prenom, equipe.accord)}`
            : EQUIPE_FR.recu
          : t.body}
      </Text>
      {equipe?.informe && equipe.rappelSouhaite ? (
        <Text style={emailStyles.paragraphStyle}>
          {EQUIPE_FR.rappel(equipe.prenom, equipe.accord, equipe.rappelLe)}
        </Text>
      ) : equipe?.rappelLe ? (
        <Text style={emailStyles.paragraphStyle}>{EQUIPE_FR.rappelLe(equipe.rappelLe)}</Text>
      ) : null}
      <PiecesJointesRecues locale={locale} payload={payload} />
      <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
        {t.refRow(p.submissionId)}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{t.indesirables}</Text>
      <Text style={emailStyles.paragraphStyle}>{equipe ? EQUIPE_FR.question : t.next}</Text>
      <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
        {t.pasVous}
      </Text>
    </EmailLayout>
  );
}
