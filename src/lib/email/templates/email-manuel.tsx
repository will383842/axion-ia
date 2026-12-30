/**
 * E-mail — MESSAGE ÉCRIT À LA MAIN depuis la console (chantier e-mails, lot 1 : gabarit seul).
 *
 * Émis par la console (interrupteur éteint). Le texte est celui que la personne a saisi puis relu dans
 * l'aperçu : aucun LLM, aucune réécriture. Famille C (sobre) : le corps EST le message ; le
 * châssis ajoute la soupape « répondez à cet e-mail » et, quand le destinataire est connu du
 * rendu, son lien d'opposition signé.
 *
 * `premierContact: true` ajoute le bloc « Pourquoi vous recevez ce message » (information des
 * personnes dont l'adresse n'a pas été donnée par elles). Sans origine de l'adresse, le rendu
 * échoue : une origine ne s'invente jamais.
 *
 * Tous les champs de la charge sont facultatifs : un worker ou un aperçu qui ne les a pas
 * rend un message neutre plutôt que « undefined ».
 */

import { Section, Text } from "@react-email/components";

import { BASE_URL, EmailLayout, emailStyles } from "./_layout";
import { paragraphes, rendreParagraphe } from "./_markdown-leger";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** Objet saisi : il devient aussi le titre du message. */
  objet?: string;
  /** Corps en markdown léger, salutation comprise. */
  bodyMarkdown?: string;
  /** Signature (une ligne, ou plusieurs séparées par un retour à la ligne). */
  signature?: string;
  /** Premier message à une personne : ajoute le bloc d'information. */
  premierContact?: boolean;
  /** D'où vient l'adresse, saisi par la personne qui écrit ; requis si `premierContact`. */
  origineAdresse?: string;
}

/**
 * Nombre d'adresses DISTINCTES que le corps saisi peut porter sans dépasser le budget de liens
 * de la famille C (4). Le châssis en consomme déjà deux (contact du pied de page, lien
 * d'opposition) et le bloc du premier contact une (politique de confidentialité).
 */
export const LIENS_MAX_CORPS = 1;
/** Sans le bloc du premier contact, un lien de plus tient dans le même budget. */
export const LIENS_MAX_CORPS_SUITE = 2;

/** Longueur maximale de l'origine de l'adresse. */
export const ORIGINE_ADRESSE_MAX = 200;

const OBJET_PAR_DEFAUT = { fr: "Un message de notre équipe", en: "A message from our team" };
const SIGNATURE_PAR_DEFAUT = {
  fr: "L'équipe Axion-IA.com",
  en: "The Axion-IA.com team",
};

const BLOC = {
  fr: {
    titre: "Pourquoi vous recevez ce message",
    qui: "Qui nous sommes : Axion-IA.com. Nous accompagnons les organisations dans leur transformation ; l'IA et les automatisations en sont des moyens.",
    pourquoi:
      "Pourquoi nous vous écrivons : vous proposer un échange sur ce que nous pourrions améliorer avec vous. Nous nous appuyons sur notre intérêt légitime à faire connaître nos services aux organisations.",
    origine: "D'où vient votre adresse : ",
    conservation:
      "Combien de temps : vos coordonnées sont conservées pour suivre nos échanges ; elles ne sont pas supprimées automatiquement, sauf si vous nous demandez de les retirer.",
    opposition:
      "Vos droits : vous pouvez à tout moment vous opposer à nos messages, en répondant à cet e-mail ou avec le lien en bas de ce message.",
    droits:
      "Vous pouvez aussi demander l'accès, la rectification ou l'effacement de vos données, et saisir la CNIL. Tout est détaillé dans notre ",
    politique: "politique de confidentialité",
    chemin: "/fr/politique-confidentialite",
  },
  en: {
    titre: "Why you are receiving this message",
    qui: "Who we are: Axion-IA.com. We help organisations transform; AI and automation are means to that end.",
    pourquoi:
      "Why we are writing: to suggest a conversation about what we could improve with you. We rely on our legitimate interest in presenting our services to organisations.",
    origine: "Where we got your address: ",
    conservation:
      "How long: your contact details are kept to follow our exchanges; they are not deleted automatically unless you ask us to remove them.",
    opposition:
      "Your rights: you can object to our messages at any time, by replying to this email or with the link at the bottom.",
    droits:
      "You may also ask for access, correction or erasure of your data, and complain to the CNIL. Full details in our ",
    politique: "privacy policy",
    chemin: "/en/privacy-policy",
  },
} as const;

function texte(valeur: unknown): string {
  return typeof valeur === "string" ? valeur.trim() : "";
}

export const emailManuelSubject = (locale: Locale, payload: Record<string, unknown>): string =>
  texte((payload as Payload).objet) || OBJET_PAR_DEFAUT[locale];

/** Origine de l'adresse, ou erreur : on n'en invente jamais une. */
function origineExigee(p: Payload): string {
  const origine = texte(p.origineAdresse);
  if (!origine) {
    throw new Error("email-manuel : origine de l'adresse requise pour un premier contact.");
  }
  if (origine.length > ORIGINE_ADRESSE_MAX) {
    throw new Error(
      `email-manuel : origine de l'adresse trop longue (${ORIGINE_ADRESSE_MAX} caractères au plus).`,
    );
  }
  return origine;
}

export function EmailManuelEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const objet = emailManuelSubject(locale, payload);
  const [nomSignature, ...resteSignature] = (
    texte(p.signature) || SIGNATURE_PAR_DEFAUT[locale]
  ).split("\n");
  const corps = paragraphes(texte(p.bodyMarkdown));
  const information = p.premierContact === true ? origineExigee(p) : null;
  const bloc = BLOC[locale];
  const styleBloc = {
    ...emailStyles.paragraphStyle,
    fontSize: "13px",
    color: emailStyles.COLORS.textMuted,
    margin: "6px 0",
  };

  return (
    <EmailLayout
      famille="C"
      // Pré-en-tête neutre : le début du texte saisi est une salutation.
      preview={
        locale === "fr"
          ? "Un message de l'équipe Axion-IA.com."
          : "A message from the Axion-IA.com team."
      }
      title={objet}
      locale={locale}
      eyebrow="Axion-IA.com"
    >
      {corps.map((paragraphe, i) => (
        <Text key={i} style={emailStyles.paragraphStyle}>
          {rendreParagraphe(paragraphe)}
        </Text>
      ))}

      <Text
        style={{
          ...emailStyles.signatureStyle,
          margin: "28px 0 0 0",
          fontWeight: 600,
          fontFamily: emailStyles.POLICE_TEXTE,
        }}
      >
        {nomSignature}
      </Text>
      {resteSignature.length > 0 && (
        <Text
          style={{
            ...emailStyles.signatureStyle,
            margin: "2px 0 0 0",
            color: emailStyles.COLORS.textMuted,
          }}
        >
          {resteSignature.join(" · ")}
        </Text>
      )}

      {information !== null && (
        <Section
          data-information="premier-contact"
          style={{
            margin: "28px 0 0 0",
            paddingTop: "12px",
            borderTop: `1px solid ${emailStyles.COLORS.border}`,
          }}
        >
          <Text style={{ ...styleBloc, fontWeight: 700 }}>{bloc.titre}</Text>
          <Text style={styleBloc}>{bloc.qui}</Text>
          <Text style={styleBloc}>{bloc.pourquoi}</Text>
          <Text style={styleBloc}>
            {bloc.origine}
            {information}
          </Text>
          <Text style={styleBloc}>{bloc.conservation}</Text>
          <Text style={styleBloc}>{bloc.opposition}</Text>
          <Text style={styleBloc}>
            {bloc.droits}
            <a
              href={`${BASE_URL}${bloc.chemin}`}
              style={{ color: emailStyles.COLORS.accent, textDecoration: "underline" }}
            >
              {bloc.politique}
            </a>
            .
          </Text>
        </Section>
      )}
    </EmailLayout>
  );
}
