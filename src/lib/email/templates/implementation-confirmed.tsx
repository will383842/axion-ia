// Email — confirmation demande implementation (Sprint 15 / M8 step 4).

import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { PiecesJointesRecues } from "./_pieces-jointes-recues";
import { salutation } from "../salutation";
import { libelleDemande } from "../../contact/libelle-demande";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** Hérité, jamais utilisé pour saluer (voir `salutation`). */
  contactName?: string;
  civilite?: string;
  prenom?: string;
  nomFamille?: string;
  /** Jamais recopié : voir `libelleDemande`. */
  subType?: unknown;
}

const COPY = {
  fr: {
    objet: "Demande de mise en place bien reçue",
    preview: "Un premier échange pour comprendre votre besoin, avant toute proposition.",
    surtitre: "Demande de mise en place",
    recu: (l: string | null) =>
      `nous avons bien reçu votre demande de mise en place de l'IA dans votre entreprise${l ? ` («\u00a0${l}\u00a0»)` : ""}.`,
    suite:
      "Nous allons vous contacter pour un premier échange : vos outils, vos données et ce que vous voulez automatiser. Nous vous proposons ensuite une solution et un devis, et nous nous occupons de la mise en place.",
    cta: "Cas concrets",
  },
  en: {
    objet: "Your integration request has been received",
    preview: "A first conversation to understand your needs, before any proposal.",
    surtitre: "Integration request",
    recu: (l: string | null) =>
      `we have received your request to integrate AI into your business${l ? ` (“${l}”)` : ""}.`,
    suite:
      "We will contact you for a first conversation: your tools, your data and what you want to automate. We then propose a solution and a quote, and we take care of the set-up.",
    cta: "Case studies",
  },
} as const;

export const implementationConfirmedSubject = (
  locale: Locale,
  _p: Record<string, unknown>,
): string => COPY[locale].objet;

export function ImplementationConfirmedEmail({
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
      ouverture={`${salutation(p, locale)} ${t.recu(libelleDemande("implementation", p.subType, locale))}`}
      cta={
        CAS_CONCRETS_AFFICHES
          ? { label: t.cta, href: `${baseUrl}/${locale}/cas-concrets` }
          : {
              label: locale === "fr" ? "Notre méthode" : "Our method",
              href: `${baseUrl}/${locale}/methodologie`,
            }
      }
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>{t.suite}</Text>
      <PiecesJointesRecues locale={locale} payload={payload} />
    </EmailLayout>
  );
}
