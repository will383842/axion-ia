// Email — lien d'accès à l'espace stagiaire.
//
// DEUX provenances, et le corps du message en dépend :
//
//  · **re-demande self-service** — le participant a cliqué « j'ai perdu mon
//    lien » depuis /portail/demander-acces. C'est le cas d'origine.
//  · **ouverture par l'admin** — quelqu'un de l'organisme a créé l'accès pour
//    lui. Le stagiaire n'a rien demandé.
//
// 🔴 POURQUOI CE BRANCHEMENT EXISTE. Le 15/08, le questionnaire de
// positionnement partait via ce template : la stagiaire recevait « vous avez
// demandé un nouveau lien […] si vous n'êtes pas à l'origine de cette demande,
// vous pouvez ignorer cet email » — pour une pièce qu'elle devait précisément
// NE PAS ignorer. Un gabarit employé hors de sa finalité ment à son
// destinataire.
//
// La leçon n'est pas « ne jamais partager un gabarit » : c'est « ne jamais lui
// faire dire ce qui est faux ». Ici l'objet est le même (un lien d'accès au
// même espace, même CTA, même durée), seule la PROVENANCE change — et le corps
// la reflète explicitement au lieu de la supposer. Un second template
// dupliquerait la maintenance de tout le reste pour un paragraphe.
//
// ⚠️ Aucune mention de financement public (règle CONTRAT-T15).

import { Text } from "@react-email/components";
import { EmailLayout, emailStyles } from "./_layout";
import { salutation } from "../salutation";
import type { Locale } from "../../../../prisma/generated/client";

interface Payload {
  stagiairePrenomNom: string;
  /** Facultatif (anciennes charges : absent, on écrit « Bonjour, »). */
  prenom?: string;
  lienPortail: string;
  /**
   * `true` quand l'accès a été ouvert par l'organisme et non demandé par le
   * stagiaire. Absent = re-demande self-service (comportement historique).
   */
  ouvertParOrganisme?: boolean;
  /** Durée réelle du lien, en jours. Facultatif (anciennes charges : 90). */
  joursValidite?: number;
}

export const qualiopiPortailAccesSubject = (locale: Locale): string =>
  locale === "fr" ? "Votre lien d'accès à votre espace" : "Your access link to your space";

export function QualiopiPortailAccesEmail({
  locale,
  payload,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
}) {
  const p = payload as unknown as Payload;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const ctaHref = p.lienPortail ?? `${baseUrl}/fr/portail/mon-espace`;
  const parOrganisme = p.ouvertParOrganisme === true;
  const jours =
    typeof p.joursValidite === "number" && Number.isInteger(p.joursValidite) && p.joursValidite > 0
      ? p.joursValidite
      : 90;
  const duree = `${jours} ${jours === 1 ? "jour" : "jours"}`;
  return (
    <EmailLayout
      famille="A"
      preview={`Personnel, valable ${duree} : vos attestations et vos questionnaires.`}
      title="Votre lien d'accès"
      cta={{ label: "Accéder à mon espace", href: ctaHref }}
      /* Accès personnel : on ne le recopie pas en clair. */
      ctaSecret
      piedNeutre={parOrganisme}
      locale={locale}
    >
      {parOrganisme ? (
        <>
          <Text style={emailStyles.paragraphStyle}>
            {salutation({ prenom: p.prenom }, "fr")} nous vous avons ouvert un accès à votre espace
            stagiaire, où vous retrouvez vos <strong>attestations</strong> et vos{" "}
            <strong>questionnaires</strong>.
          </Text>
          <Text style={emailStyles.paragraphStyle}>
            Ce lien est personnel et valable {duree}. Conservez-le : il vous servira tout au long de
            votre parcours.
          </Text>
        </>
      ) : (
        <>
          <Text style={emailStyles.paragraphStyle}>
            {salutation({ prenom: p.prenom }, "fr")} vous avez demandé un nouveau lien d&apos;accès
            à votre espace stagiaire, où vous retrouvez vos <strong>attestations</strong> et vos{" "}
            <strong>questionnaires</strong>.
          </Text>
          <Text style={emailStyles.paragraphStyle}>
            Ce lien est personnel et valable {duree}. Si vous n&apos;êtes pas à l&apos;origine de
            cette demande, vous pouvez ignorer cet e-mail.
          </Text>
        </>
      )}
    </EmailLayout>
  );
}
