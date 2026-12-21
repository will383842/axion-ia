// E-mails à l'APPORTEUR sous contrat autour de la RÉSERVATION d'une entreprise (lot 2 de la déclaration).
// Trois gabarits, un seul fichier (même châssis, mêmes règles) :
//   · `apporteur-declaration-accuse`    — « {Entreprise} vous est réservée jusqu'au {date} » ;
//   · `apporteur-reservation-j10`       — rappel unique, 10 jours avant le terme ;
//   · `apporteur-reservation-terminee`  — « la réservation est terminée. Ce n'est jamais un manquement. »
//
// La date vient TOUJOURS de la base (`PresentationReservation.reserveeJusquAt`), formatée par l'émetteur :
// jamais recalculée ici. Vocabulaire : « Axion-IA.com », aucun prix, aucun point d'exclamation, aucune
// obligation (rien n'est attendu de l'apporteur). Famille B. Aucun module serveur importé : le gabarit est
// atteint par le worker.

import { Text } from "@react-email/components";

import { PHRASE_REPOS_TRENTE_JOURS } from "../../../features/apporteurs-reseau/phrase-repos-trente-jours";
import { objetCompose } from "../objet-email";
import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  contactName?: string;
  entreprise?: string;
  /** Dernier jour de la réservation, formaté en heure de Paris : « 24 janvier 2027 ». */
  dateFin?: string;
  /** Terme : dernier jour de la réservation terminée (le nouveau contact doit être daté APRÈS). */
  dateTerme?: string;
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const texteOuNull = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim().slice(0, 200) : "";
  return s === "" ? null : s;
};
const prenomDe = (p: Payload): string =>
  texteOuNull(p.prenom) ?? (texteOuNull(p.contactName) ?? "").split(/\s+/)[0] ?? "";
const entrepriseDe = (p: Payload): string => texteOuNull(p.entreprise) ?? "L'entreprise";

export const COPY_RESERVATION = {
  accuse: {
    // Court (≤ 45 caractères) : le nom de l'entreprise et la date complète sont dans le corps.
    subject: (_e: string, d: string | null) =>
      d ? objetCompose("Réservée jusqu'au", d) : "Entreprise réservée",
    preview: "Ce qui se passe ensuite.",
    title: "Déclaration reçue",
    corps: (e: string, d: string | null) =>
      d
        ? `${e} vous est réservée jusqu'au ${d}.`
        : `${e} vous est réservée pendant la durée prévue au contrat.`,
    suite:
      "Si un rendez-vous avec Axion-IA.com est réservé d'ici là, la réservation se poursuit. Rien d'autre n'est attendu de vous.",
  },
  j10: {
    subject: (e: string) => objetCompose("Réservation, point :", e),
    preview: "Un simple point, rien n'est attendu de vous.",
    title: "Point sur la réservation",
    corps: (e: string, d: string | null) =>
      `${e} : ${d ? `réservée jusqu'au ${d}` : "réservation en cours"}. Aucun rendez-vous réservé pour l'instant. Rien n'est attendu de vous.`,
  },
  terminee: {
    subject: (e: string) => objetCompose("Réservation terminée :", e),
    preview: "Ce n'est jamais un manquement.",
    title: "Réservation terminée",
    corps: (e: string, d: string | null) =>
      `${e} : la réservation est terminée. Ce n'est jamais un manquement. Vous pourrez la déclarer à nouveau après un nouveau contact${d ? ` daté après le ${d}` : " avec elle, daté après le terme"}.`,
    repos: PHRASE_REPOS_TRENTE_JOURS,
  },
} as const;

export const apporteurDeclarationAccuseSubject = (
  _l: Locale,
  payload?: Record<string, unknown>,
): string =>
  COPY_RESERVATION.accuse.subject(
    entrepriseDe((payload ?? {}) as Payload),
    texteOuNull((payload as Payload | undefined)?.dateFin),
  );
export const apporteurReservationJ10Subject = (
  _l: Locale,
  payload?: Record<string, unknown>,
): string => COPY_RESERVATION.j10.subject(entrepriseDe((payload ?? {}) as Payload));
export const apporteurReservationTermineeSubject = (
  _l: Locale,
  payload?: Record<string, unknown>,
): string => COPY_RESERVATION.terminee.subject(entrepriseDe((payload ?? {}) as Payload));

function Cadre({
  locale,
  payload,
  cle,
  paragraphes,
}: Props & { cle: keyof typeof COPY_RESERVATION; paragraphes: (p: Payload) => string[] }) {
  const p = payload as Payload;
  const t = COPY_RESERVATION[cle];
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      {paragraphes(p).map((l, i) => (
        <Text key={l} style={emailStyles.paragraphStyle}>
          {/* La salutation et l'information sur la MÊME ligne (résumés de la boîte de réception). */}
          {i === 0 ? `${salutation({ prenom: prenomDe(p) }, "fr")} ${l}` : l}
        </Text>
      ))}
    </EmailLayout>
  );
}

export function ApporteurDeclarationAccuseEmail(props: Props) {
  return (
    <Cadre
      {...props}
      cle="accuse"
      paragraphes={(p) => [
        COPY_RESERVATION.accuse.corps(entrepriseDe(p), texteOuNull(p.dateFin)),
        COPY_RESERVATION.accuse.suite,
      ]}
    />
  );
}

export function ApporteurReservationJ10Email(props: Props) {
  return (
    <Cadre
      {...props}
      cle="j10"
      paragraphes={(p) => [COPY_RESERVATION.j10.corps(entrepriseDe(p), texteOuNull(p.dateFin))]}
    />
  );
}

export function ApporteurReservationTermineeEmail(props: Props) {
  return (
    <Cadre
      {...props}
      cle="terminee"
      paragraphes={(p) => [
        COPY_RESERVATION.terminee.corps(entrepriseDe(p), texteOuNull(p.dateTerme)),
        // La même phrase que l'espace (« Comment ça se passe ») : trente jours de repos.
        COPY_RESERVATION.terminee.repos,
      ]}
    />
  );
}
