/**
 * E-mail — MESSAGE ÉCRIT À LA MAIN depuis la fiche d'un client, dans la console (parcours E1).
 *
 * Le texte est celui que l'administrateur a relu dans l'aperçu : aucun LLM, aucune réécriture.
 * Famille C (sobre) : le corps EST le message, pas de bandeau de certification ni de réseaux
 * sociaux. Le châssis ajoute seul la soupape « répondez à cet e-mail » et le lien d'opposition
 * (jeton propre au destinataire) quand le rendu reçoit l'adresse.
 *
 * Ce gabarit sert DEUX fois : à figer le rendu quand l'administrateur valide l'aperçu
 * (`server/email-manuel/geler.ts`), et à l'aperçu lui-même. Le worker n'a ensuite plus rien à
 * rendre : il envoie le HTML figé, tel que l'administrateur l'a vu.
 */

import { Text } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";
import { paragraphes, rendreParagraphe } from "./_markdown-leger";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** Objet saisi : il devient aussi le titre du message. */
  objet: string;
  /** Corps en markdown léger, salutation comprise. */
  bodyMarkdown: string;
  /** Signature (une ligne, ou deux séparées par un retour à la ligne). */
  signature?: string;
}

/** Repli seulement : le composeur refuse un objet vide, mais un gabarit ne doit jamais rendre un objet « undefined ». */
const OBJET_PAR_DEFAUT = "Un message de notre équipe";

export const emailManuelSubject = (_locale: Locale, payload: Record<string, unknown>): string => {
  const p = payload as unknown as Payload;
  return p.objet || OBJET_PAR_DEFAUT;
};

export function EmailManuelEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const signature = p.signature ?? "L'équipe Axion-IA";
  const [nomSignature, ...resteSignature] = signature.split("\n");
  const corps = paragraphes(p.bodyMarkdown ?? "");

  return (
    <EmailLayout
      famille="C"
      // Pré-en-tête neutre : le début du texte saisi est une salutation (garde G-preheader).
      preview="Un message de l'équipe Axion-IA.com."
      title={p.objet || OBJET_PAR_DEFAUT}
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
          fontFamily: emailStyles.SERIF,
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
    </EmailLayout>
  );
}
