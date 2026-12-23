// Email — suivi post-formation J+30 (T15).
// Envoyé 30 jours après dateFin pour chaque enrollment présent/planifié.
// ⚠️ Aucune mention de financement public dans cet email (règle CONTRAT-T15).

import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { salutation } from "../salutation";
import { objetCompose } from "../objet-email";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  stagiairePrenomNom: string;
  /** Facultatif (anciennes charges : absent, on écrit « Bonjour, »). */
  prenom?: string;
  titreFormation: string;
  dateFinFormation: string;
  lienPortail?: string;
  /** Facultatif : lien vers le questionnaire de suivi à froid ; à défaut, le portail. */
  lienQuestionnaire?: string;
  numeroSession: string;
}

export const qualiopiSuiviJ30Subject = (
  locale: Locale,
  payload: Record<string, unknown>,
): string => {
  const p = payload as unknown as Payload;
  if (locale === "fr") {
    return objetCompose("Questionnaire à froid —", p.titreFormation ?? "Formation");
  }
  return objetCompose("Cold questionnaire —", p.titreFormation ?? "Training");
};

export function QualiopiSuiviJ30Email({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const ctaHref = p.lienQuestionnaire ?? p.lienPortail ?? `${baseUrl}/fr/portail/mon-espace`;
  const ctaLabel = p.lienQuestionnaire ? "Répondre au questionnaire" : "Accéder à mon espace";
  return (
    <EmailLayout
      famille="B"
      preview="Votre questionnaire, un mois après la fin de la formation"
      title="Un mois après votre formation : votre avis"
      cta={{ label: ctaLabel, href: ctaHref }}
      locale={locale}
      trust
      /* §6.1 — le bloc signature existait dans le gabarit commun depuis la
         refonte, et AUCUN des 42 fichiers ne l'activait. Sa place est sur les
         messages qui ouvrent un dialogue : le §4.2 attend une réponse sur le
         suivi J+30. Un message qui demande « avez-vous pu mettre en pratique ? »
         doit porter le nom de celui qui le demande. */
      signature
    >
      <Text style={emailStyles.paragraphStyle}>
        Il y a maintenant un mois que vous avez suivi la formation{" "}
        <strong>{p.titreFormation}</strong> (fin le {p.dateFinFormation}).
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ prenom: p.prenom }, "fr")} avez-vous pu mettre en pratique les acquis ?
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        Retrouvez également vos documents (attestation, supports) dans votre espace stagiaire.
      </Text>
      <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
        Référence session : {p.numeroSession}
      </Text>
    </EmailLayout>
  );
}
