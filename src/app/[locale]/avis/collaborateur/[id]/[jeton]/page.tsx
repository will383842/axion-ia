/**
 * Page /avis/collaborateur/<id>/<jeton> — avis d'un collaborateur d'Axion-IA.com (L5).
 *
 * Uniquement sur invitation. Page SERVEUR ; le formulaire (`FormulaireAvisCollaborateur`) fonctionne
 * aussi sans JavaScript (photo comprise) et garde la saisie après un refus. Prénom, rôle et mois de départ viennent de l'invitation.
 * `noindex`, `force-dynamic`, absente de tout sitemap. L'avis reste en attente de relecture.
 * Écrit dans sa propre table : jamais mêlé aux avis clients.
 */

import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { FormulaireAvisCollaborateur } from "@/components/reviews/FormulaireAvisCollaborateur";
import { donnerAvisCollaborateurAction } from "@/features/avis-collaborateurs/actions";
import { decryptPii } from "@/lib/pii-crypto";
import { lireInvitation, MESSAGES_ETAT } from "@/server/reviews/invitation-lecture";

export const dynamic = "force-dynamic";

const TITRE = "Donner votre avis de collaborateur · Axion-IA.com";

/** Page à jeton : jamais indexée ; la version 2027 coupe en plus l'en-tête Referer (le jeton est dans l'adresse). */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (await pageNouvelle("avis-collaborateur", locale)) {
    const { META_PAGE_A_JETON } = await import("../../../_v2027/meta-2027");
    return META_PAGE_A_JETON(TITRE);
  }
  return { title: TITRE, robots: { index: false, follow: false, nocache: true } };
}

interface Props {
  params: Promise<{ locale: string; id: string; jeton: string }>;
  searchParams: Promise<{ merci?: string }>;
}

export default async function AvisCollaborateurParLienPage({ params, searchParams }: Props) {
  const { locale, id, jeton } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { merci } = await searchParams;

  const lecture = await lireInvitation(id, jeton, "collaborateur");
  const nouvelle = await pageNouvelle("avis-collaborateur", locale);

  if (!lecture.ok) {
    const message = MESSAGES_ETAT[lecture.etat];
    const remercie = lecture.etat === "utilisee" && merci === "1";
    // Lien à refaire : le texte propose de nous écrire, le lien suit (même règle que `CorpsEtatJeton2027`).
    const aRefaire = lecture.etat === "invalide" || lecture.etat === "expiree";
    if (nouvelle) {
      const { CorpsEtatJeton2027 } = await import("../../../_v2027/CorpsDonner");
      return (
        <CorpsEtatJeton2027
          genre="collaborateur"
          etiquette="Avis des collaborateurs"
          etat={lecture.etat}
          titre={message.titre}
          texte={
            remercie
              ? "Votre avis est bien enregistré. Notre équipe le relit avant de le publier."
              : message.texte
          }
          merci={remercie}
        />
      );
    }
    return (
      <Section
        eyebrow="Avis des collaborateurs"
        title={remercie ? "Merci pour" : message.titre}
        titleEm={remercie ? "votre avis" : undefined}
        titleAs="h1"
        tone="halo-warm"
        description={
          remercie
            ? "Votre avis est bien enregistré. Notre équipe le relit avant de le publier."
            : message.texte
        }
      >
        {aRefaire ? (
          // Balise simple : la page suivante se charge en entier et ne reçoit pas l'adresse à jeton.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a
            href="/fr/contact"
            className="bg-terracotta text-paper hover:bg-terracotta-deep focus-visible:ring-terracotta inline-flex min-h-12 items-center rounded-full px-6 text-base font-semibold transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            Nous écrire
          </a>
        ) : null}
      </Section>
    );
  }

  const inv = lecture.invitation;
  const prenom = inv.prenomEnc ? decryptPii(inv.prenomEnc) : null;

  const formulaire = (
    <FormulaireAvisCollaborateur
      action={donnerAvisCollaborateurAction}
      invitationId={inv.id}
      jeton={jeton}
      locale={locale}
      prenom={prenom}
    />
  );

  if (nouvelle) {
    const { CorpsJeton2027 } = await import("../../../_v2027/CorpsJeton");
    return (
      <CorpsJeton2027
        genre="collaborateur"
        etiquette="Avis des collaborateurs"
        titre={{ avant: "Donnez votre ", accent: "avis" }}
        intro="Votre avis est libre. Il n'a aucun effet sur votre contrat ni sur vos commissions. Notre équipe le relit avant de le publier."
        introTel="Libre, sans effet sur votre contrat ni vos commissions."
      >
        {formulaire}
      </CorpsJeton2027>
    );
  }

  return (
    <>
      <Section
        eyebrow="Avis des collaborateurs"
        title="Donnez votre"
        titleEm="avis"
        titleAs="h1"
        tone="halo-warm"
        description="Votre avis est libre. Il n'a aucun effet sur votre contrat ni sur vos commissions. Notre équipe le relit avant de le publier."
      />
      <Section tone="canvas">{formulaire}</Section>
    </>
  );
}
