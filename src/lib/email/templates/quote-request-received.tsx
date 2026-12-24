// Email — accusé de réception demande devis (Sprint X.5bis / Booking V1).
//
// Parcours B (D44) : visiteur soumet une demande de devis → submission
// qualifiée → accusé de réception.
//
// ── Deux corrections du 2026-08-13 ───────────────────────────────────────
// 1. Ce gabarit était écrit, déclaré… et APPELÉ NULLE PART. Les demandes de
//    devis retombaient sur `contact-confirmed`, l'accusé générique. Il est
//    désormais branché sur le type `devis` du contact unifié.
// 2. Aucun délai de réponse n'est promis (décision de Williams, 11/11/2026).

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
}

const COPY = {
  fr: {
    objet: "Votre demande de devis est bien reçue",
    preview: "Un premier échange d'abord, pour chiffrer juste.",
    surtitre: "Demande de devis",
    recu: "nous avons bien reçu votre demande de devis.",
    suite:
      "Avant de chiffrer, nous vous contactons pour un premier échange : ce que vous voulez obtenir, vos contraintes et votre calendrier. Le devis suit cet échange.",
  },
  en: {
    objet: "Your quote request has been received",
    preview: "A first conversation, so the quote is accurate.",
    surtitre: "Quote request",
    recu: "we have received your quote request.",
    suite:
      "Before quoting, we will contact you for a first conversation: what you want to achieve, your constraints and your timeline. The quote follows that conversation.",
  },
} as const;

export const quoteRequestReceivedSubject = (locale: Locale, _p: Record<string, unknown>): string =>
  COPY[locale].objet;

export function QuoteRequestReceivedEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const t = COPY[locale];
  return (
    <EmailLayout
      famille="B"
      signature="equipe"
      preview={t.preview}
      title={t.objet}
      eyebrow={t.surtitre}
      ouverture={`${salutation(p, locale)} ${t.recu}`}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
      <PiecesJointesRecues locale={locale} payload={payload} />
    </EmailLayout>
  );
}
