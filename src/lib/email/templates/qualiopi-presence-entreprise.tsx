// Email — INFORMATION DE L'ENTREPRISE (QNC NC6, P-12 étape 4).
//
// Part seul, automatiquement, à J-1 entre 12 h et 19 h (Paris), quand le
// stagiaire n'a pas confirmé sa présence (décision de Will, 19/10).
//
// 🔴 CONTENU LIMITÉ, ET C'EST VOLONTAIRE : le nom du contact, la raison sociale,
// le prénom et le nom du ou des stagiaires (un e-mail par entreprise, lot L5f), le titre de la formation, la date, et UNE
// phrase. Jamais de motif, jamais de donnée de santé, jamais d'aménagement :
// l'entreprise n'a pas à connaître la raison d'une absence ou d'un silence.
// Le payload ne porte d'ailleurs aucun champ qui permettrait de l'y glisser.

import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { salutation } from "../salutation";
import { objetCompose } from "../objet-email";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  contactNom?: string;
  /** Facultatifs (anciennes charges : absents, on écrit « Bonjour, »). */
  civilite?: string;
  prenom?: string;
  nomFamille?: string;
  raisonSociale?: string;
  stagiairePrenomNom?: string;
  /** Lot L5f : les stagiaires d'une même entreprise. Absent (anciennes charges) ou un seul : singulier. */
  stagiaires?: string[];
  titreFormation?: string;
  /** Date de J, déjà formatée en toutes lettres. */
  dateDebutFormation?: string;
}

export const qualiopiPresenceEntrepriseSubject = (
  _locale: Locale,
  payload: Record<string, unknown>,
): string => {
  const p = payload as Payload;
  return objetCompose("Présence à confirmer —", p.titreFormation ?? "votre formation");
};

export function QualiopiPresenceEntrepriseEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  const pluriel = (p.stagiaires?.length ?? 0) > 1;
  return (
    <EmailLayout
      famille="B"
      preview={
        pluriel
          ? "Des participants n'ont pas encore confirmé leur présence."
          : "Un participant n'a pas encore confirmé sa présence."
      }
      title={pluriel ? "Des présences restent à confirmer" : "Une présence reste à confirmer"}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ civilite: p.civilite, nomFamille: p.nomFamille, prenom: p.prenom }, "fr")} la
        formation <strong>{p.titreFormation}</strong>
        {p.raisonSociale ? ` pour ${p.raisonSociale}` : ""} débute le {p.dateDebutFormation}.
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        {pluriel ? (
          <>{p.stagiairePrenomNom} n&apos;ont pas confirmé leur présence à ce jour.</>
        ) : (
          <>
            {p.stagiairePrenomNom ?? "Le participant"} n&apos;a pas confirmé sa présence à ce jour.
          </>
        )}
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        {pluriel
          ? "Si vous le pouvez, un mot à vos collaborateurs nous aidera à préparer la session."
          : "Si vous le pouvez, un mot à votre collaborateur nous aidera à préparer la session."}
      </Text>
    </EmailLayout>
  );
}
