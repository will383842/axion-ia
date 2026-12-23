/**
 * Page /avis/donner/<id>/<jeton> — arrivée par le lien reçu dans la demande d'avis (L4).
 *
 * Page SERVEUR, sans JavaScript client : le formulaire fonctionne avec `<form action>` (envoi de
 * photo compris). Le jeton authentifie la personne : pas de captcha, l'e-mail n'est pas redemandé,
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
import { HoneypotField } from "@/components/forms/HoneypotField";
import { ChampsAvisClient } from "@/components/reviews/ChampsAvisClient";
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
  searchParams: Promise<{ merci?: string; erreur?: string }>;
}

const ERREURS: Readonly<Record<string, string>> = {
  champs: "Certains champs sont à corriger. Votre avis doit faire au moins 60 caractères.",
  consentement: "Merci de cocher la case de consentement.",
  photo: "La photo n'a pas pu être envoyée (JPG, PNG, WebP ou HEIC, 5 Mo au plus).",
  "trop-de-tentatives": "Trop de tentatives. Réessayez dans une heure.",
  erreur: "Une erreur est survenue. Réessayez.",
};

export default async function DonnerAvisParLienPage({ params, searchParams }: Props) {
  const { locale, id, jeton } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { merci, erreur } = await searchParams;

  const lecture = await lireInvitation(id, jeton, "client");
  const nouvelle = await pageNouvelle("avis-donner", locale);

  if (!lecture.ok) {
    const message = MESSAGES_ETAT[lecture.etat];
    const remercie = lecture.etat === "utilisee" && merci === "1";
    if (nouvelle) {
      const { CorpsEtatJeton2027 } = await import("../../../_v2027/CorpsDonner");
      return (
        <CorpsEtatJeton2027
          etiquette="Avis clients"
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
        {remercie ? <BoutonGoogleAvis lien={await lireLienGoogle()} /> : null}
      </Section>
    );
  }

  const inv = lecture.invitation;
  const prenom = inv.prenomEnc ? decryptPii(inv.prenomEnc) : null;
  const date = inv.dateExperience;

  const formulaire = (
    <form
      action={donnerAvisParInvitationAction}
      encType="multipart/form-data"
      className="mx-auto max-w-2xl space-y-8"
    >
      <input type="hidden" name="invitationId" value={inv.id} />
      <input type="hidden" name="jeton" value={jeton} />
      <input type="hidden" name="locale" value={locale} />
      <HoneypotField />
      <ChampsAvisClient
        avecEmail={false}
        replie={nouvelle}
        valeurs={{
          offre: inv.offre,
          mois: date ? date.getUTCMonth() + 1 : null,
          annee: date ? date.getUTCFullYear() : null,
          prenom,
          entreprise: inv.entreprise,
        }}
      />
      {erreur && ERREURS[erreur] ? (
        <p role="alert" className="text-error text-sm font-medium">
          {ERREURS[erreur]}
        </p>
      ) : null}
      <button
        type="submit"
        className="bg-terracotta hover:bg-terracotta-deep shadow-card inline-flex h-12 items-center rounded-full px-8 text-base font-semibold text-white"
      >
        Envoyer mon avis
      </button>
      <p className="text-fg-muted text-xs">Notre équipe relit votre avis avant de le publier.</p>
    </form>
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
