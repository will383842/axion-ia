// Email — confirmation demande audit (Sprint 15 / M8 step 4).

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
    objet: "Votre demande d'audit IA est bien reçue",
    preview: "Un premier échange pour cadrer l'audit : activité, outils, priorités.",
    surtitre: "Demande d'audit IA",
    recu: "nous avons bien reçu votre demande d'audit IA.",
    suite:
      "Nous allons vous contacter pour un premier échange : votre activité, vos outils et ce qui vous prend du temps. C'est à partir de cet échange que nous vous proposons le périmètre de l'audit et un devis.",
    cta: "Méthodologie d'audit",
  },
  en: {
    objet: "Your AI audit request has been received",
    preview: "A first conversation to scope the audit: business, tools, priorities.",
    surtitre: "AI audit request",
    recu: "we have received your AI audit request.",
    suite:
      "We will contact you for a first conversation: your business, your tools and what takes up your time. From that conversation we propose the scope of the audit and a quote.",
    cta: "Audit methodology",
  },
} as const;

export const auditConfirmedSubject = (locale: Locale, _p: Record<string, unknown>): string =>
  COPY[locale].objet;

export function AuditConfirmedEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const t = COPY[locale];
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  return (
    <EmailLayout
      famille="B"
      signature
      preview={t.preview}
      title={t.objet}
      eyebrow={t.surtitre}
      ouverture={`${salutation(p, locale)} ${t.recu}`}
      cta={{ label: t.cta, href: `${baseUrl}/${locale}/methodologie` }}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
      <PiecesJointesRecues locale={locale} payload={payload} />
    </EmailLayout>
  );
}
