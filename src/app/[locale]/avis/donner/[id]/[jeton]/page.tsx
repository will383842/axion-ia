/**
 * Page /avis/donner/<id>/<jeton> — arrivée par le lien reçu dans la demande d'avis (L4).
 *
 * Page SERVEUR ; le formulaire (`FormulaireAvisClient`) fonctionne aussi sans JavaScript (photo
 * comprise) et garde la saisie après un refus. Le jeton authentifie la personne : pas de captcha, l'e-mail n'est pas redemandé,
 * la prestation, le mois, le prénom et l'entreprise sont pré-remplis (modifiables).
 *
 * `noindex`, `force-dynamic`, absente de tout sitemap. L'avis reste en attente de relecture.
 */

import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { FormulaireAvisClient } from "@/components/reviews/FormulaireAvisClient";
import { BoutonGoogleAvis } from "@/components/reviews/BoutonGoogleAvis";
import { donnerAvisParInvitationAction } from "@/features/review-submission/actions-invitation";
import { decryptPii } from "@/lib/pii-crypto";
import { lireInvitation, MESSAGES_ETAT } from "@/server/reviews/invitation-lecture";
import { lireLienGoogle } from "@/server/reviews/lien-google";

export const dynamic = "force-dynamic";

const TITRE = "Donner votre avis · Axion-IA.com";

/** Page à jeton : jamais indexée ; la version 2027 coupe en plus l'en-tête Referer (le jeton est dans l'adresse). */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (await pageNouvelle("avis-donner", locale)) {
    const { META_PAGE_A_JETON } = await import("../../../_v2027/meta-2027");
    return META_PAGE_A_JETON(TITRE);
  }
  return { title: TITRE, robots: { index: false, follow: false, nocache: true } };
}

interface Props {
  params: Promise<{ locale: string; id: string; jeton: string }>;
  searchParams: Promise<{ merci?: string }>;
}

export default async function DonnerAvisParLienPage({ params, searchParams }: Props) {
  const { locale, id, jeton } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { merci } = await searchParams;

  const lecture = await lireInvitation(id, jeton, "client");
  const nouvelle = await pageNouvelle("avis-donner", locale);

  if (!lecture.ok) {
    const message = MESSAGES_ETAT[lecture.etat];
    const remercie = lecture.etat === "utilisee" && merci === "1";
    // Lien à refaire : le texte propose de nous écrire, le lien suit (même règle que `CorpsEtatJeton2027`).
    const aRefaire = lecture.etat === "invalide" || lecture.etat === "expiree";
    if (nouvelle) {
      const { CorpsEtatJeton2027 } = await import("../../../_v2027/CorpsDonner");
      return (
        <CorpsEtatJeton2027
          etiquette="Avis clients"
          etat={lecture.etat}
          titre={message.titre}
          texte={
            remercie
              ? "Votre avis est bien enregistré. Notre équipe le relit avant de le publier."
              : message.texte
          }
          merci={remercie}
        >
          {remercie ? <BoutonGoogleAvis lien={await lireLienGoogle()} /> : null}
        </CorpsEtatJeton2027>
      );
    }
    return (
      <Section
        eyebrow="Avis clients"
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
        {remercie ? <BoutonGoogleAvis lien={await lireLienGoogle()} /> : null}
      </Section>
    );
  }

  const inv = lecture.invitation;
  const prenom = inv.prenomEnc ? decryptPii(inv.prenomEnc) : null;
  const date = inv.dateExperience;

  const formulaire = (
    <FormulaireAvisClient
      action={donnerAvisParInvitationAction}
      invitationId={inv.id}
      jeton={jeton}
      locale={locale}
      replie={nouvelle}
      valeurs={{
        offre: inv.offre,
        mois: date ? date.getUTCMonth() + 1 : null,
        annee: date ? date.getUTCFullYear() : null,
        prenom,
        entreprise: inv.entreprise,
      }}
    />
  );

  if (nouvelle) {
    const { CorpsJeton2027 } = await import("../../../_v2027/CorpsJeton");
    return (
      <CorpsJeton2027
        etiquette="Avis clients"
        titre={{ avant: "Donnez votre ", accent: "avis" }}
        intro="Quelques minutes suffisent. Votre avis est relu par notre équipe avant d'être publié, qu'il soit positif ou non."
        introTel="Relu avant publication, positif ou non."
      >
        {formulaire}
      </CorpsJeton2027>
    );
  }

  return (
    <>
      <Section
        eyebrow="Avis clients"
        title="Donnez votre"
        titleEm="avis"
        titleAs="h1"
        tone="halo-warm"
        description="Quelques minutes suffisent. Votre avis est relu par notre équipe avant d'être publié, qu'il soit positif ou non."
      />
      <Section tone="canvas">{formulaire}</Section>
    </>
  );
}
