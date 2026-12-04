// E-mail à l'APPORTEUR — un rendez-vous qui nous est parvenu n'a pas été retenu pour
// l'entreprise qu'il a présentée (geste « Ce n'est pas lui » de la console). Le motif saisi
// par le dirigeant est transmis en clair, comme le veut l'obligation d'information écrite et
// motivée. Court et factuel : il informe, ne relance pas, ne fixe aucun objectif et ne promet
// aucun gain.
//
// Livré selon la méthode L1a : le gabarit d'abord (ce fichier, inscrit au registre), puis
// l'émetteur (`ecart-annonce.ts`) qui l'enfile après que la proposition a été écartée.

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  /** « Claire Durand » : seul le prénom est dit. */
  contactName?: string;
  entreprise?: string;
  /** Motif écrit par le dirigeant, transmis tel quel (texte court). */
  motif?: string;
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

function texte(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export const COPY_PROPOSITION_ECARTEE = {
  subject: (e: string) =>
    e ? `${e} : un rendez-vous n'a pas été retenu` : "Un rendez-vous n'a pas été retenu",
  title: "Un rendez-vous n'a pas été retenu",
  preview: "Un rendez-vous qui nous est parvenu n'a pas été retenu pour votre présentation.",
  corps: (e: string) =>
    `Un rendez-vous nous est parvenu pour ${e || "l'entreprise que vous nous avez présentée"}. Il n'a pas été retenu pour votre présentation.`,
  motif: (m: string) => `Motif : ${m}`,
  fin: "Cette information ne demande aucune démarche de votre part.",
} as const;

export const apporteurPropositionEcarteSubject = (
  _locale: Locale,
  payload: Record<string, unknown> = {},
): string => COPY_PROPOSITION_ECARTEE.subject(texte((payload as Payload).entreprise));

export function ApporteurPropositionEcarteEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const e = texte(p.entreprise);
  const prenom = texte(p.contactName).split(/\s+/)[0] ?? "";
  const motif = texte(p.motif);
  return (
    <EmailLayout
      famille="B"
      preview={COPY_PROPOSITION_ECARTEE.preview}
      title={COPY_PROPOSITION_ECARTEE.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ prenom }, locale)} {COPY_PROPOSITION_ECARTEE.corps(e)}
      </Text>
      {motif ? (
        <Text style={emailStyles.paragraphStyle}>{COPY_PROPOSITION_ECARTEE.motif(motif)}</Text>
      ) : null}
      <Text style={emailStyles.paragraphStyle}>{COPY_PROPOSITION_ECARTEE.fin}</Text>
    </EmailLayout>
  );
}
