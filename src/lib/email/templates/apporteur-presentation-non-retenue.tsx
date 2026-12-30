// E-mail à l'APPORTEUR — l'entreprise qu'il a présentée n'a pas pu être retenue
// (statuts `dementie`, `deja_connue`, `hors_champ` posés depuis la console).
//
// Court, poli, factuel. Le motif est dit en mots simples ; le message ne dit JAMAIS qu'on a
// vérifié ou contrôlé l'apporteur, ne relance pas, ne fixe aucun objectif, ne promet aucun gain.
// Fichier À PART (une autre session travaille sur `apporteur-demarrage.tsx`).
// Envoi derrière `APPORTEURS_EMAIL_REFUS` (éteint par défaut) : voir `refus-annonce.ts`.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

export type MotifNonRetenue = "deja-connue" | "hors-champ" | "non-confirmee" | "appel-non-retenu";

interface Payload {
  /** « Claire Durand » : seul le prénom est dit. */
  contactName?: string;
  entreprise?: string;
  motif?: MotifNonRetenue;
  /** Motif « appel-non-retenu » : les faits, écrits pour l'apporteur et relus par l'équipe avant l'envoi. */
  faits?: string;
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

function texte(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export const COPY_NON_RETENUE = {
  subject: (e: string) => (e ? `${e} : présentation non retenue` : "Présentation non retenue"),
  title: "Cette entreprise n'a pas pu être retenue",
  preview: "Une entreprise que vous nous avez présentée n'a pas pu être retenue.",
  corps: (e: string) =>
    `Merci de nous avoir présenté ${e || "cette entreprise"}. Nous vous informons que ${e || "l'entreprise"} n'a pas pu être retenue.`,
  motif: {
    "deja-connue": "Elle est déjà en relation avec nous.",
    "hors-champ": "Son activité ne fait pas partie de celles que nous accompagnons.",
    // Sans le verbe « confirmer » : vrai aussi pour une présentation « Confirmée » puis démentie.
    "non-confirmee": "Cette mise en relation n'a finalement pas pu aboutir.",
  },
  // Démenti (contrat, art. 3.7) : la réservation s'éteint, la raison se donne sur demande, la personne peut contester.
  dementi:
    "L'entreprise ne vous est donc plus réservée (article 3.7 de votre contrat). Vous voulez savoir pourquoi, ou vous pensez qu'il y a une erreur ? Dites-le-nous : nous regarderons ensemble et nous vous répondrons dans les 30 jours. Cela ne change rien à vos autres entreprises.",
  fin: "Cette information ne demande aucune démarche de votre part.",
  // Appel déclaré que l'équipe ne retient pas : les faits, le droit de contester, le délai de réponse.
  appel: {
    title: "Votre appel n'a pas pu être retenu",
    preview: "Nous ne retenons pas l'appel que vous avez déclaré.",
    corps: (e: string) =>
      `Nous avons relu l'appel que vous avez déclaré pour ${e || "cette entreprise"}. Nous ne pouvons pas le retenir.`,
    faits: "Voici les faits sur lesquels repose cette décision :",
    contestation:
      "Vous pouvez contester cette décision par écrit, en nous répondant. Nous vous répondrons sous trente jours.",
  },
} as const;

function lireMotif(v: unknown): Exclude<MotifNonRetenue, "appel-non-retenu"> {
  return v === "deja-connue" || v === "hors-champ" ? v : "non-confirmee";
}

export const apporteurPresentationNonRetenueSubject = (
  _locale: Locale,
  payload: Record<string, unknown> = {},
): string =>
  (payload as Payload).motif === "appel-non-retenu"
    ? COPY_NON_RETENUE.appel.title
    : COPY_NON_RETENUE.subject(texte((payload as Payload).entreprise));

export function ApporteurPresentationNonRetenueEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const e = texte(p.entreprise);
  const prenom = texte(p.contactName).split(/\s+/)[0] ?? "";
  if (p.motif === "appel-non-retenu") {
    const faits = texte(p.faits);
    return (
      <EmailLayout
        famille="B"
        preview={COPY_NON_RETENUE.appel.preview}
        title={COPY_NON_RETENUE.appel.title}
        locale={locale === "fr" ? "fr" : "en"}
        sansReseauxSociaux
        signature="fondateur-court"
      >
        <Text style={emailStyles.paragraphStyle}>
          {salutation({ prenom }, locale)} {COPY_NON_RETENUE.appel.corps(e)}
        </Text>
        {faits ? (
          <>
            <Text style={emailStyles.paragraphStyle}>{COPY_NON_RETENUE.appel.faits}</Text>
            <Text style={{ ...emailStyles.paragraphStyle, whiteSpace: "pre-line" }}>{faits}</Text>
          </>
        ) : null}
        <Text style={emailStyles.paragraphStyle}>{COPY_NON_RETENUE.appel.contestation}</Text>
      </EmailLayout>
    );
  }
  return (
    <EmailLayout
      famille="B"
      preview={COPY_NON_RETENUE.preview}
      title={COPY_NON_RETENUE.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ prenom }, locale)} {COPY_NON_RETENUE.corps(e)}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{COPY_NON_RETENUE.motif[lireMotif(p.motif)]}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {lireMotif(p.motif) === "non-confirmee" ? COPY_NON_RETENUE.dementi : COPY_NON_RETENUE.fin}
      </Text>
    </EmailLayout>
  );
}
