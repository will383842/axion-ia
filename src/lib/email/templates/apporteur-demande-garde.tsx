// E-mail au COLLABORATEUR — régime « garde » des demandes (lot L3), deux étapes d'un même gabarit :
//   · `etape: "rappel"`  — une heure avant l'heure limite : « gardée pour vous jusqu'à 18 h 00 » ;
//   · `etape: "reprise"` — l'heure limite est passée sans clic : Axion-IA.com a repris la demande.
// Textes : `demandes-garde/emails.md`, e-mails n° 2 et n° 3 (à faire lire par Will avant tout allumage ; l'émetteur
// est derrière l'interrupteur `equipe.garde_demandes`, éteint par défaut).
//
// Aucune coordonnée du client dans la charge : seulement le nom de l'entreprise, des libellés d'heure et de date déjà
// formatés. Aucun `gabaritRepli` : aucun gabarit ancien n'est vrai pour une garde (comme `apporteur-demande-via-page`).
// Le worker doit être en ligne sur un commit qui contient ce gabarit AVANT le premier émetteur (AGENTS.md, lot S3).
//
// Un seul bouton, vers l'espace du collaborateur (`lienEspace`, posé par `envoyer()`) : aucun clic d'e-mail n'écrit.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  etape?: string;
  entreprise?: string;
  /** Heure limite déjà formatée, heure de Paris : « 18 h 00 » ou « jeudi 17 décembre à 11 h 00 ». */
  limite?: string;
  /** Date déjà formatée à partir de laquelle l'entreprise est de nouveau déclarable (étape « reprise »). */
  declarableDes?: string;
  demandeId?: string;
  lienEspace?: string;
}

export const COPY_DEMANDE_GARDE = {
  rappel: {
    // ≤ 45 caractères (référentiel e-mail § 3.4) : le nom de l'entreprise est dans le corps, pas dans l'objet.
    subject: (limite: string) =>
      `Gardée pour vous jusqu'à ${limite}`.length <= 45
        ? `Gardée pour vous jusqu'à ${limite}`
        : "Demande gardée pour vous",
    title: "Gardée pour vous",
    preview: "Un clic suffit pour la réserver.",
    corps: (entreprise: string) =>
      `Vous avez appelé ${entreprise || "l'entreprise"} ? Un clic suffit pour la réserver.`,
    gardee: (limite: string) => `Gardée pour vous jusqu'à ${limite}.`,
    bouton: "Ouvrir la demande",
  },
  reprise: {
    subject: "Axion-IA.com prend le relais",
    title: "Axion-IA.com prend le relais",
    preview: "L'heure limite est passée.",
    corps: (entreprise: string, limite: string) =>
      `Pas de clic avant ${limite} : Axion-IA.com appelle ${entreprise || "l'entreprise"}.`,
    sansCommission: (declarableDes: string) =>
      `Pas de commission sur cette entreprise, et elle n'est pas déclarable avant le ${declarableDes}.`,
    sansDate:
      "Pas de commission sur cette entreprise, et elle n'est pas déclarable pendant la période prévue.",
    erreur:
      "Un problème de notre côté vous a empêché de cliquer ? Répondez à cet e-mail aujourd'hui.",
    bouton: "Voir la demande",
  },
} as const;

function txt(v: unknown, max = 200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export const apporteurDemandeGardeSubject = (
  _locale: Locale,
  payload: Record<string, unknown>,
): string => {
  const p = payload as Payload;
  return p.etape === "reprise"
    ? COPY_DEMANDE_GARDE.reprise.subject
    : COPY_DEMANDE_GARDE.rappel.subject(txt(p.limite, 80) || "l'heure limite");
};

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const para = emailStyles.paragraphStyle;

export function ApporteurDemandeGardeEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const entreprise = txt(p.entreprise, 120);
  const limite = txt(p.limite, 80);
  const href = txt(p.lienEspace, 600);
  const salut = salutation({ prenom: txt(p.prenom, 80).split(/\s+/)[0] ?? "" }, locale);
  const reprise = p.etape === "reprise";
  const c = reprise ? COPY_DEMANDE_GARDE.reprise : COPY_DEMANDE_GARDE.rappel;
  const declarableDes = txt(p.declarableDes, 40);

  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
      {...(href ? { cta: { label: c.bouton, href }, ctaSecret: true } : {})}
    >
      {reprise ? (
        <>
          <Text style={para}>
            {`${salut} ${COPY_DEMANDE_GARDE.reprise.corps(entreprise, limite || "l'heure limite")}`}
          </Text>
          <Text style={para}>
            {declarableDes
              ? COPY_DEMANDE_GARDE.reprise.sansCommission(declarableDes)
              : COPY_DEMANDE_GARDE.reprise.sansDate}
          </Text>
          <Text style={para}>{COPY_DEMANDE_GARDE.reprise.erreur}</Text>
        </>
      ) : (
        <>
          <Text style={para}>{`${salut} ${COPY_DEMANDE_GARDE.rappel.corps(entreprise)}`}</Text>
          <Text style={para}>{COPY_DEMANDE_GARDE.rappel.gardee(limite || "l'heure limite")}</Text>
        </>
      )}
    </EmailLayout>
  );
}
