// E-mail à l'AUTEUR d'un avis non publié : le motif du refus, en clair (chantier « Avis », lot L8 ;
// obligation de transparence, plan §3.9). Transactionnel : réponse à un acte de la personne (famille A,
// aucun lien d'opposition). Automatique, jamais de corbeille.
//
// Charge : `{ prenom?, motif, publicCible?, lien? }` — `motif` est un code de la liste fermée
// (`src/lib/reviews/motifs-refus.ts`) ; un code inconnu rend le texte générique, jamais un code brut.
// `lien` (facultatif) : nouveau lien pour redéposer, quand l'invitation le permet.

import { Text } from "@react-email/components";

import { estMotifRefus, libelleMotifRefus } from "@/lib/reviews/motifs-refus";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  motif?: string;
  lien?: string;
}

export const COPY_AVIS_REFUSE = {
  subject: "Votre avis n'a pas été publié",
  preview: "Voici pourquoi, et comment en déposer un nouveau.",
  title: "Votre avis n'a pas pu être publié",
  // Pas de « Bonjour » dans le corps : la règle du châssis exige que la salutation soit posée par
  // l'ouverture, pas par le gabarit. Le prénom ouvre la première phrase.
  tete: (n: string, phrase: string) =>
    n ? n.concat(", ", phrase.charAt(0).toLowerCase(), phrase.slice(1)) : phrase,
  intro:
    "Merci d'avoir pris le temps d'écrire. Après relecture, nous n'avons pas pu publier votre avis.",
  motifIntro: "Le motif :",
  motifGenerique: "Il ne respecte pas les règles de publication de nos avis.",
  suite:
    "Ce n'est pas un jugement sur votre opinion : seuls les avis vérifiables et respectueux sont publiés, qu'ils soient positifs ou critiques.",
  avecLien:
    "Vous pouvez en déposer un nouveau, ou répondre à ce message si vous pensez à une erreur.",
  sansLien:
    "Pour en déposer un nouveau, répondez à ce message. Répondez aussi si vous pensez à une erreur.",
  cta: "Déposer un nouvel avis",
} as const;

export const avisRefuseSubject = (): string => COPY_AVIS_REFUSE.subject;

export function AvisRefuseEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const t = COPY_AVIS_REFUSE;
  const prenom = typeof p.prenom === "string" ? p.prenom.trim() : "";
  const motif = estMotifRefus(p.motif) ? libelleMotifRefus(p.motif) : t.motifGenerique;
  const lien = typeof p.lien === "string" && p.lien ? p.lien : null;
  return (
    <EmailLayout
      famille="A"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(lien ? { cta: { label: t.cta, href: lien }, ctaSecret: true } : {})}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{t.tete(prenom, t.intro)}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {t.motifIntro} {motif}
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        {t.suite} {lien ? t.avecLien : t.sansLien}
      </Text>
    </EmailLayout>
  );
}
