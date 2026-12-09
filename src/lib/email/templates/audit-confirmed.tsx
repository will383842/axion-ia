// Email — confirmation demande audit (Sprint 15 / M8 step 4).

import { DELAI_AU_DEVIS_FR } from "@/content/faits-reference";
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
  auditType?: string;
  size?: string;
  industry?: string;
  submissionId: string;
}

const COPY = {
  fr: {
    title: "Demande d'audit reçue",
    preview: "Nous revenons vers vous avec un calendrier de mission.",
    body: (a: string | undefined, s: string | undefined, i: string | undefined) =>
      `Nous avons bien reçu votre demande d'audit${a ? ` (${a})` : ""}${s ? ` pour entreprise ${s}` : ""}${i ? ` — secteur ${i}` : ""}. Notre équipe revient vers vous avec un calendrier de mission.`,
    next: `Audit : ${DELAI_AU_DEVIS_FR}. Vous recevrez un rapport actionnable avec quick-wins chiffrés et un plan d'action 90 jours.`,
    cta: "Méthodologie d'audit",
    refRow: (id: string) => `Référence : ${id}`,
  },
  en: {
    title: "Audit request received",
    preview: "We will get back to you with a mission calendar.",
    body: (a: string | undefined, s: string | undefined, i: string | undefined) =>
      `We received your audit request${a ? ` (${a})` : ""}${s ? ` for ${s} company` : ""}${i ? ` — ${i} sector` : ""}. Our team gets back to you with a mission calendar.`,
    next: "The audit lead time is specified in the quote. You'll receive an actionable report with quantified quick-wins and a 90-day action plan.",
    cta: "Audit methodology",
    refRow: (id: string) => `Reference: ${id}`,
  },
} as const;

export const auditConfirmedSubject = (locale: Locale, _p: Record<string, unknown>): string =>
  locale === "fr" ? "Demande d'audit reçue" : "Audit request received";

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
      title={t.title}
      cta={{ label: t.cta, href: `${baseUrl}/${locale}/methodologie` }}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>{t.body(p.auditType, p.size, p.industry)}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {salutation(p, locale)}
        <br />
        {t.next}
      </Text>
      <PiecesJointesRecues locale={locale} payload={payload} />
      <Text style={{ ...emailStyles.paragraphStyle, color: emailStyles.COLORS.textMuted }}>
        {t.refRow(p.submissionId)}
      </Text>
    </EmailLayout>
  );
}
