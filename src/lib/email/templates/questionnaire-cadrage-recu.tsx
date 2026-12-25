// E-mail CLIENT — accusé de réception du questionnaire de cadrage en ligne (L5c, temps 1).
//
// Émis par l'action de la page publique (`app/questionnaire/[id]/[jeton]/actions.ts`), au seul
// contact désigné du questionnaire.
//
// ⛔ AUCUNE réponse du visiteur dans ce message (elles sont chiffrées en base), ni le titre du
// projet. La charge ne sert qu'à saluer. Aucun délai, aucune promesse.

import { Text } from "@react-email/components";

import { EmailLayout, emailStyles } from "./_layout";
import { ouvertureSaluee } from "../salutation";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  civilite?: string;
  prenom?: string;
  nomFamille?: string;
}

export const questionnaireCadrageRecuSubject = (
  _locale: Locale,
  _payload: Record<string, unknown>,
): string => "Nous avons bien reçu vos réponses";

export function QuestionnaireCadrageRecuEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as Payload;
  return (
    <EmailLayout
      famille="B"
      signature="fondateur-court"
      sansReseauxSociaux
      preview="Merci d'avoir pris le temps de répondre à nos questions."
      title="Merci, vos réponses sont bien arrivées"
      ouverture={ouvertureSaluee(
        { civilite: p.civilite, prenom: p.prenom, nomFamille: p.nomFamille },
        "Merci pour le temps que vous avez consacré à notre questionnaire.",
      )}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>
        Axion-IA.com a bien reçu vos réponses. Elles vont nous servir à préparer la suite de votre
        projet.
      </Text>
    </EmailLayout>
  );
}
