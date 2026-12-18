// E-mail COLLABORATEUR — invitation FACULTATIVE à répondre au questionnaire avant audit
// (PR 1b, 2026-12-18).
//
// Décision de Will du 18/12/2026 : le dirigeant déclare son équipe sur la page du questionnaire ;
// chaque collaborateur reçoit cette invitation. ⛔ Jamais envoyée sans validation de Will : elle est
// enfilée UNIQUEMENT par `features/questionnaire-preaudit/equipe.ts`, avec `exigerValidation`
// (retenue dans « E-mails à valider »). Le gabarit n'est PAS dans la liste « auto » de
// `outbox-policy.ts`.
//
// Contenu : répondre est FACULTATIF (« si vous le souhaitez »), environ 10 minutes ; notice
// d'information de l'article 14 du RGPD (la personne n'a pas donné elle-même son adresse : son
// dirigeant l'a fait) ; le lien d'opposition est celui du pied de page commun (famille C). Rien sur
// la santé, aucun prix. Lien à jeton : `ctaSecret`.
//
// ⛔ Jamais « J'aide », « Aucun gain garanti », « Grenoble » (ordres de Will).

import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { salutation } from "../salutation";
import {
  CONTACT_RGPD_DEFAUT,
  OBJET_COLLABORATEUR,
  TEXTE_CONSERVATION,
} from "@/features/questionnaire-preaudit/config";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** Prénom et nom du dirigeant qui invite (facultatif : repli neutre). */
  dirigeant?: string;
  societe?: string;
  /** Le lien PERSONNEL du collaborateur (porte son code). */
  lien?: string;
  conservation?: string;
  contactRgpd?: string;
}

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export const BOUTON_COLLABORATEUR = "Répondre au questionnaire";
export const NOTE_LIEN_COLLABORATEUR =
  "Ce lien vous est personnel : merci de ne pas le transférer.";

/** « Jean Dupont, de Société X » / « Votre dirigeant, de Société X » / « Votre dirigeant ». */
function invitant(p: Payload): string {
  const nom = texte(p.dirigeant);
  const societe = texte(p.societe);
  const qui = nom === "" ? "Votre dirigeant" : nom;
  return societe === "" ? qui : `${qui}, de ${societe},`;
}

/** Objet fixe (≤ 45 caractères, `config.ts`) : le nom du dirigeant est dans le corps. */
export const questionnaireAvantAuditCollaborateurSubject = (
  _locale: Locale,
  _payload: Record<string, unknown>,
): string => OBJET_COLLABORATEUR;

export function QuestionnaireAvantAuditCollaborateurEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const prenom = texte(p.prenom);
  const lien = texte(p.lien);
  const societe = texte(p.societe);
  const conservation = texte(p.conservation) || TEXTE_CONSERVATION;
  const contact = texte(p.contactRgpd) || CONTACT_RGPD_DEFAUT;
  return (
    <EmailLayout
      famille="C"
      preview="Si vous le souhaitez, vous pouvez répondre à un court questionnaire : c'est facultatif."
      title="Une invitation facultative"
      {...(lien ? { cta: { label: BOUTON_COLLABORATEUR, href: lien } } : {})}
      ctaSecret
      apresCta={
        <Text style={emailStyles.paragraphStyle}>
          Merci d&apos;avance,
          <br />
          Axion-IA.com
        </Text>
      }
      {...(lien ? { ctaNote: NOTE_LIEN_COLLABORATEUR } : {})}
      locale={locale}
    >
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ prenom }, locale)} {invitant(p)} nous a indiqué votre adresse pour que vous
        puissiez, si vous le souhaitez, nous aider à préparer l&apos;audit de l&apos;entreprise
        {societe ? "" : " dans laquelle vous travaillez"}.
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        Il s&apos;agit d&apos;un court questionnaire, environ 10 minutes. Y répondre est entièrement
        facultatif : vous êtes libre de ne pas répondre, sans aucune conséquence.
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        <strong>Comment vos données sont utilisées</strong>
        <br />
        Nous avons reçu votre adresse e-mail professionnelle de votre dirigeant. Axion-IA.com traite
        cette adresse, et vos réponses si vous en donnez, pour vous inviter à ce questionnaire et
        préparer l&apos;audit de votre entreprise. Ce traitement repose sur notre intérêt légitime à
        préparer un audit demandé par votre entreprise. Vos réponses sont conservées {conservation}.
        Vous pouvez demander à accéder à vos données, à les corriger, à les effacer ou à vous
        opposer à leur traitement en écrivant à {contact} ; le lien d&apos;opposition en bas de cet
        e-mail arrête aussi tout nouveau message de notre part.
      </Text>
    </EmailLayout>
  );
}
