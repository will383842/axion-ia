// E-mail à l'APPORTEUR — le jour où la résiliation de son contrat PREND EFFET
// (contrat 2.6, articles 11 et 12 ; plan « sept points », lot L1a).
//
// ⛔ Livré SANS ÉMETTEUR : aucun code n'enfile ce gabarit avant le lot L1b.
//
// Rappelle seulement ce que le contrat prévoit : les commandes signées avant la date d'effet
// restent commissionnées, les commissions acquises sont versées. Si de l'argent est en jeu
// (`argentEnJeu`), la page reste ouverte en mode restreint et `envoyer()` pose `lienEspace` : le texte le dit.
// Sinon le lien de l'espace est coupé à la fin du contrat.
// Notification, rien d'autre : aucune invitation à agir.

import { Text } from "@react-email/components";

import { carnetActif } from "@/features/apporteurs-reseau/interrupteur-carnet";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** Date de prise d'effet, déjà formatée (heure de Paris). */
  effetLe?: string;
  /** Vrai si une commission reste à facturer ou à verser. */
  argentEnJeu?: boolean;
  /** Lien de l'espace en mode restreint ; lu seulement si `argentEnJeu`. */
  lien?: string;
  /** Vrai si la page du collaborateur sur le site vient d'être retirée avec le contrat. Facultatif. */
  pageRetiree?: boolean;
  /** Vrai si les réservations et attributions en cours continuent jusqu'à leur terme. Facultatif. */
  reservationsMaintenues?: boolean;
  /** Vrai si ce maintien vient du seul engagement de la Société : l'article 12.1 bis n'est pas au contrat. Facultatif. */
  maintienParEngagement?: boolean;
}

/** Contrat, art. 7.9.6 : le message de fin de contrat rappelle le choix. Dit seulement si le carnet est allumé. */
export const CHOIX_CARNET_FIN_DE_CONTRAT =
  "Si vous avez utilisé le carnet de votre espace : à la fin du contrat, vous choisissez d'en recevoir une copie, de le faire effacer, ou les deux. Indiquez-le-nous par écrit, en répondant à cet e-mail, et nous le faisons dans le délai d'un mois. Tant que vous n'avez pas choisi, nous le gardons fermé et nous ne l'utilisons pas.";

export const COPY_RESILIATION_EFFECTIVE = {
  subject: "Fin de votre contrat d'apporteur",
  title: "Fin de votre contrat d'apporteur d'affaires",
  preview: "La résiliation de votre contrat prend effet aujourd'hui.",
  effet: (d: string) =>
    d
      ? `La résiliation de votre contrat d'apporteur d'affaires, qui vous a été notifiée, prend effet ce jour (${d}).`
      : "La résiliation de votre contrat d'apporteur d'affaires, qui vous a été notifiée, prend effet ce jour.",
  commissions:
    "Les commandes signées avant cette date par les entreprises qui vous sont attribuées ou réservées restent commissionnées (article 12.3), et vos commissions acquises vous sont facturées et versées normalement (article 12.2).",
  maintenues:
    "Les entreprises qui vous sont réservées ou attribuées à la fin du contrat le restent jusqu'à leur terme. Une commande signée d'ici là ouvre aussi droit à commission (article 12.1 bis).",
  maintenuesParEngagement:
    "Les entreprises qui vous sont réservées ou attribuées à la fin du contrat le restent jusqu'à leur terme. Une commande signée d'ici là ouvre aussi droit à commission. C'est l'engagement que nous avons pris dans l'avenant n° 2, quelle que soit votre réponse à cet avenant.",
  espace: "Votre accès à l'espace prend fin avec votre contrat.",
  // De l'argent reste dû : la page reste ouverte en mode restreint, et le bouton « Ouvrir mon espace » est là.
  // Elle n'y montre que le dépôt des attestations (espace actuel) : ne pas promettre le suivi des commissions.
  espaceArgentDu:
    "Vous ne pouvez plus présenter d'entreprise. Votre espace reste ouvert tant que des commissions vous restent dues : si nous vous demandons des attestations, vous les y déposez.",
  page: "Votre page sur le site d'Axion-IA.com est retirée ce jour, et votre photo n'y est plus visible. Son adresse mène désormais à la liste des collaborateurs.",
  documents:
    "Vous continuerez de recevoir par e-mail vos autofactures, vos avoirs et vos décomptes, ainsi que le motif de tout blocage, jusqu'à l'extinction de vos droits (article 12.3).",
  fin: "Nous vous remercions de votre collaboration.",
} as const;

export const apporteurResiliationEffectiveSubject = (): string =>
  COPY_RESILIATION_EFFECTIVE.subject;

export function ApporteurResiliationEffectiveEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const prenom = typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
  // Posé par `envoyer()` seulement si la page reste ouverte (de l'argent est dû) : le châssis montre alors le bouton.
  const espaceOuvert = typeof payload["lienEspace"] === "string";
  const effet = typeof p.effetLe === "string" ? p.effetLe.trim() : "";
  return (
    <EmailLayout
      famille="B"
      preview={COPY_RESILIATION_EFFECTIVE.preview}
      title={COPY_RESILIATION_EFFECTIVE.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>
        {`${salutation({ prenom }, locale)} ${COPY_RESILIATION_EFFECTIVE.effet(effet)}`}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{COPY_RESILIATION_EFFECTIVE.commissions}</Text>
      {p.reservationsMaintenues === true ? (
        <Text style={emailStyles.paragraphStyle}>
          {p.maintienParEngagement === true
            ? COPY_RESILIATION_EFFECTIVE.maintenuesParEngagement
            : COPY_RESILIATION_EFFECTIVE.maintenues}
        </Text>
      ) : null}
      <Text style={emailStyles.paragraphStyle}>
        {espaceOuvert
          ? COPY_RESILIATION_EFFECTIVE.espaceArgentDu
          : COPY_RESILIATION_EFFECTIVE.espace}
      </Text>
      {p.pageRetiree === true ? (
        <Text style={emailStyles.paragraphStyle}>{COPY_RESILIATION_EFFECTIVE.page}</Text>
      ) : null}
      <Text style={emailStyles.paragraphStyle}>{COPY_RESILIATION_EFFECTIVE.documents}</Text>
      {carnetActif() ? (
        <Text style={emailStyles.paragraphStyle}>{CHOIX_CARNET_FIN_DE_CONTRAT}</Text>
      ) : null}
      <Text style={emailStyles.paragraphStyle}>{COPY_RESILIATION_EFFECTIVE.fin}</Text>
    </EmailLayout>
  );
}
