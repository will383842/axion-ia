// E-mail au CLIENT : demande d'avis après la fin d'une prestation (chantier « Avis », lot L8).
//
// DÉCISION DE WILL (05/12, C10) : la demande part AUTOMATIQUEMENT, sans corbeille de validation.
// Sa validation à lui porte sur la PUBLICATION de l'avis. Deux étapes (champ `etape`) :
//   · `demande` — à J+3 de la fin de la prestation ;
//   · `relance` — UNE SEULE, à J+10, automatique aussi.
//
// C'est une sollicitation commerciale douce : famille B, donc le châssis ajoute LUI-MÊME le lien
// d'opposition (lot 1b) et le verdict d'envoi respecte les oppositions (M06 : le gabarit doit être
// listé dans `GABARITS_SOLLICITATION_SOUMIS_A_OPPOSITION`, cf. description de la PR).
//
// Aucune récompense, aucune condition de note, aucun mot qui oriente l'avis : « quelle que soit
// votre opinion ». Le lien porte son jeton : bouton `cta` sans recopie en clair (`ctaSecret`).

import { Text } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

export type EtapeDemandeAvisClient = "demande" | "relance";

interface Payload {
  prenom?: string;
  lien?: string;
  etape?: EtapeDemandeAvisClient;
  /** Libellé de la prestation (« la Journée IA », « la formation »…), facultatif. */
  prestation?: string;
}

export const COPY_DEMANDE_AVIS_CLIENT = {
  demande: {
    subject: "Votre avis sur notre intervention ?",
    preview: "Trois questions courtes, quelle que soit votre opinion.",
    title: "Votre avis nous aide",
    intro: (prestation: string) =>
      prestation
        ? `Votre prestation (${prestation}) est terminée. Nous aimerions connaître votre avis, quel qu'il soit.`
        : "Votre prestation est terminée. Nous aimerions connaître votre avis, quel qu'il soit.",
    corps:
      "Trois questions courtes : le problème de départ, ce qui a changé, et à qui vous la conseilleriez. Cela prend deux à trois minutes.",
  },
  relance: {
    subject: "Un dernier mot sur notre intervention ?",
    preview: "Un seul rappel, facultatif.",
    title: "Un dernier rappel",
    intro: (prestation: string) =>
      prestation
        ? `Nous vous avons proposé de donner votre avis sur ${prestation}. Si vous avez un instant, votre retour reste le bienvenu.`
        : "Nous vous avons proposé de donner votre avis. Si vous avez un instant, votre retour reste le bienvenu.",
    corps: "Ce message est le seul rappel que nous vous envoyons.",
  },
  garanties:
    "Votre avis est libre : aucune contrepartie, aucune condition sur la note. Il est relu avant publication ; vous pouvez le faire retirer à tout moment. Vous pouvez aussi ignorer ce message.",
  cta: "Donner mon avis",
  // Pas de « Bonjour » dans le corps : la règle du châssis exige que la salutation soit posée par
  // l'ouverture, pas par le gabarit. Le prénom ouvre la première phrase.
  tete: (n: string, phrase: string) =>
    n ? n.concat(", ", phrase.charAt(0).toLowerCase(), phrase.slice(1)) : phrase,
} as const;

export const avisDemandeClientSubject = (
  _locale: Locale,
  payload: Record<string, unknown>,
): string =>
  payload["etape"] === "relance"
    ? COPY_DEMANDE_AVIS_CLIENT.relance.subject
    : COPY_DEMANDE_AVIS_CLIENT.demande.subject;

export function AvisDemandeClientEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const t = COPY_DEMANDE_AVIS_CLIENT;
  const etape = p.etape === "relance" ? t.relance : t.demande;
  const prenom = typeof p.prenom === "string" ? p.prenom.trim() : "";
  const prestation = typeof p.prestation === "string" ? p.prestation.trim() : "";
  const lien = typeof p.lien === "string" && p.lien ? p.lien : null;
  return (
    <EmailLayout
      famille="B"
      preview={etape.preview}
      title={etape.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(lien ? { cta: { label: t.cta, href: lien }, ctaSecret: true } : {})}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>{t.tete(prenom, etape.intro(prestation))}</Text>
      <Text style={emailStyles.paragraphStyle}>{etape.corps}</Text>
      <Text
        style={{
          ...emailStyles.paragraphStyle,
          fontSize: "13px",
          color: emailStyles.COLORS.textMuted,
        }}
      >
        {t.garanties}
      </Text>
    </EmailLayout>
  );
}
