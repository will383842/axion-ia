// E-mail à l'APPORTEUR — son adresse e-mail a été corrigée par l'équipe depuis la console.
// Un seul gabarit pour les DEUX envois : l'ancienne adresse (`pourAdresse: "ancienne"`) et la
// nouvelle (`pourAdresse: "nouvelle"`).
//
// Règles (même famille que les e-mails de sécurité du compte bancaire, `apporteur-compte.tsx`) :
//  - jamais l'adresse en clair de « l'autre » boîte : la charge porte une version MASQUÉE
//    (`j***@exemple.fr`), reprise telle quelle ; le gabarit la masque une seconde fois par sécurité ;
//  - aucun lien personnel de l'espace (`GABARITS_SANS_LIEN_ESPACE`, index.tsx) ;
//  - aucun gabarit de repli, voulu : un repli neutre dirait faux (voir le plan §6.1 du changement d'IBAN).

import { Text } from "@react-email/components";

import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  prenom?: string;
  /** « ancienne » : reçu sur l'adresse quittée ; « nouvelle » : reçu sur l'adresse désormais enregistrée. */
  pourAdresse?: string;
  /** L'AUTRE adresse, déjà masquée. */
  autreAdresse?: string;
  /** Une demande de changement de compte bancaire était en cours : elle est annulée. */
  demandeCompteAnnulee?: boolean;
}

export const COPY_COORDONNEES = {
  subject: "Vos coordonnées ont été changées",
  title: "Vos coordonnées ont été changées",
  preview: "Un administrateur a corrigé les coordonnées de votre dossier.",
  ancienne: (autre: string) =>
    `Un administrateur d'Axion-IA.com a corrigé l'adresse e-mail de votre dossier. Votre nouvelle adresse est ${autre}. Nous ne vous écrirons donc plus sur celle-ci.`,
  nouvelle: (autre: string) =>
    `Un administrateur d'Axion-IA.com a corrigé l'adresse e-mail de votre dossier. C'est maintenant cette adresse qui est enregistrée. Votre ancienne adresse était ${autre}.`,
  telephone:
    "Un administrateur d'Axion-IA.com a corrigé le numéro de téléphone de votre dossier. C'est ce numéro que nous appellerons désormais pour vous joindre.",
  compteAnnule:
    "Par sécurité, toute demande de changement de compte bancaire qui était en cours a été annulée. Si vous en aviez fait une, refaites-la depuis votre espace.",
  pasVous: "Vous n'êtes pas à l'origine de ce changement ?",
  repondez: "Répondez tout de suite à cet e-mail ou appelez-nous : nous vérifierons ensemble.",
} as const;

export const apporteurCoordonneesSubject = (): string => COPY_COORDONNEES.subject;

/** Masque une adresse : première lettre, puis ***, puis le domaine (`j***@exemple.fr`). */
export function masquerAdresse(v: string): string {
  const [local, domaine] = v.trim().split("@");
  if (!local || !domaine) return "***";
  return `${local.slice(0, 1)}***@${domaine}`;
}

function prenomDe(p: Payload): string {
  return typeof p.prenom === "string" ? (p.prenom.trim().split(/\s+/)[0] ?? "") : "";
}

interface Props {
  locale: Locale;
  payload: Record<string, unknown>;
}

const para = emailStyles.paragraphStyle;

export function ApporteurCoordonneesCorrigeesEmail({ locale, payload }: Props) {
  const p = payload as Payload;
  const c = COPY_COORDONNEES;
  const autre = masquerAdresse(typeof p.autreAdresse === "string" ? p.autreAdresse : "");
  const corps =
    p.pourAdresse === "telephone"
      ? c.telephone
      : p.pourAdresse === "ancienne"
        ? c.ancienne(autre)
        : c.nouvelle(autre);
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={para}>{`${salutation({ prenom: prenomDe(p) }, locale)} ${corps}`}</Text>
      {p.demandeCompteAnnulee ? <Text style={para}>{c.compteAnnule}</Text> : null}
      <Text style={para}>{`${c.pasVous} ${c.repondez}`}</Text>
    </EmailLayout>
  );
}
