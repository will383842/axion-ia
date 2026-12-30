// E-mail d'ACCUEIL de l'apporteur, une semaine après la contresignature (lot 11-C1, W-P1-15a).
//
// Un SEUL message d'information, à date fixe, le même pour tous : aucune condition d'activité,
// aucun objectif, aucun montant, aucune promesse de gain. Il ne porte aucun lien de dossier :
// seul le lien « Ouvrir mon espace » du pied, commun à tous les e-mails apporteurs, y figure.
//
// Livré au worker AVANT son émetteur (lot 11-C2, interrupteur éteint). Sans `gabaritRepli` :
// aucun gabarit ancien ne dit ce message ; un worker qui ne connaît pas ce nom reporte, puis échoue.
//
// L'attribution et la durée suivent le contrat signé (2.11 : tout part de la RÉSERVATION du
// rendez-vous) : la phrase ne le dit que pour ce contrat, sinon « selon votre contrat ».

import { Text } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";
import { lireDepart } from "@/features/apporteurs-reseau/depart-six-mois";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  contactName?: string;
  /** « 3 mars 2027 », déjà formaté en heure de Paris. */
  dateContreSignature?: string;
  /** `DepartSixMois` du contrat signé. */
  departSixMois?: string;
}

// ⚠️ À VALIDER PAR LE FONDATEUR avant l'allumage.
export const COPY_ACCUEIL_APPORTEUR = {
  subject: "Votre première semaine : les repères utiles",
  preview: "Déclarer une entreprise, retrouver vos documents, poser une question.",
  title: "Quelques repères",
  intro: (date: string | null) =>
    date
      ? "Votre contrat d'apporteur avec Axion-IA.com est signé des deux côtés depuis le ".concat(
          date,
          ". Voici les repères utiles. Rien n'est attendu de vous : vous avancez à votre rythme.",
        )
      : "Votre contrat d'apporteur avec Axion-IA.com est signé des deux côtés. Voici les repères utiles. Rien n'est attendu de vous : vous avancez à votre rythme.",
  presenter:
    "Vous connaissez une entreprise qui a un besoin ? Dans votre espace, le formulaire « Déclarer une entreprise » suffit.",
  attributionReservation:
    "L'entreprise déclarée vous est réservée 60 jours. Elle vous est attribuée dès qu'un premier rendez-vous avec nous est réservé pendant ces 60 jours, même s'il a lieu plus tard, ou dès qu'elle signe une commande pendant ces 60 jours. La période de commissionnement de 6 mois part de cette réservation ou de cette commande.",
  attributionContrat:
    "La réservation d'une entreprise, son attribution et la période de commissionnement suivent les règles écrites dans votre contrat.",
  documents:
    "Votre contrat et vos documents sont réunis dans votre espace, rubrique « Mes documents ».",
  unique: "C'est le seul message d'accueil que nous vous envoyons après la signature.",
  bonjour: (n: string) => (n ? "Bonjour ".concat(n, ",") : "Bonjour,"),
} as const;

export const apporteurAccueilSubject = (_locale: Locale): string => COPY_ACCUEIL_APPORTEUR.subject;

export function ApporteurAccueilEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const t = COPY_ACCUEIL_APPORTEUR;
  const prenom = (typeof p.contactName === "string" ? p.contactName : "").trim().split(/\s+/)[0];
  const date = typeof p.dateContreSignature === "string" ? p.dateContreSignature.trim() : "";
  const attribution =
    lireDepart(p.departSixMois) === "reservation" ? t.attributionReservation : t.attributionContrat;
  return (
    <EmailLayout
      famille="B"
      preview={t.preview}
      title={t.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>
        {t.bonjour(prenom ?? "")} {t.intro(date || null)}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{t.presenter}</Text>
      <Text style={emailStyles.paragraphStyle}>{attribution}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.documents}</Text>
      <Text style={emailStyles.paragraphStyle}>{t.unique}</Text>
    </EmailLayout>
  );
}
