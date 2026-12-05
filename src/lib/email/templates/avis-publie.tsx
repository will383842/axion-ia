// E-mail à l'AUTEUR d'un avis : « votre avis est publié » (chantier « Avis », lot L8, M23).
// Transactionnel (famille A, aucun lien d'opposition), automatique. Part à la publication.
//
// Charge : `{ prenom?, url?, publicCible? }`. `url` = page publique où l'avis paraît (clients) ;
// ABSENTE pour un avis collaborateur, qui n'a pas de page propre dans le hub des avis clients
// (jamais mêlé aux avis clients). Rappelle le droit de retrait, sans rien promettre d'autre.

import { Text } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  url?: string;
}

export const COPY_AVIS_PUBLIE = {
  subject: "Votre avis est publié",
  preview: "Merci : il est en ligne.",
  title: "Votre avis est publié",
  // Pas de « Bonjour » dans le corps : la règle du châssis exige que la salutation soit posée par
  // l'ouverture, pas par le gabarit. Le prénom ouvre la première phrase.
  tete: (n: string, phrase: string) =>
    n ? n.concat(", ", phrase.charAt(0).toLowerCase(), phrase.slice(1)) : phrase,
  corps:
    "Votre avis a été relu et il est désormais publié. Merci d'avoir pris le temps de l'écrire.",
  retrait:
    "Si vous souhaitez le modifier ou le retirer, répondez simplement à ce message : nous nous en occupons.",
  cta: "Voir mon avis",
} as const;

export const avisPublieSubject = (): string => COPY_AVIS_PUBLIE.subject;

export function AvisPublieEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const t = COPY_AVIS_PUBLIE;
  const prenom = typeof p.prenom === "string" ? p.prenom.trim() : "";
  const url = typeof p.url === "string" && p.url ? p.url : null;
  return (
    <EmailLayout
      famille="A"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(url ? { cta: { label: t.cta, href: url } } : {})}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{t.tete(prenom, t.corps)}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.retrait}</Text>
    </EmailLayout>
  );
}
