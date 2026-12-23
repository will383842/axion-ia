/**
 * Page /avis/collaborateur/<id>/<jeton> — avis d'un collaborateur d'Axion-IA.com (L5).
 *
 * Uniquement sur invitation. Page SERVEUR sans JavaScript client : le formulaire fonctionne avec
 * `<form action>` (photo comprise). Prénom, rôle et mois de départ viennent de l'invitation.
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
import { HoneypotField } from "@/components/forms/HoneypotField";
import { NoteEtoiles } from "@/components/reviews/NoteEtoiles";
import { ChampPhoto } from "@/components/reviews/ChampPhoto";
import { donnerAvisCollaborateurAction } from "@/features/avis-collaborateurs/actions";
import { decryptPii } from "@/lib/pii-crypto";
import { AVIS_COLLABORATEUR_COMMENT_MIN } from "@/lib/schemas/avis-collaborateur-schema";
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
  searchParams: Promise<{ merci?: string; erreur?: string }>;
}

const ERREURS: Readonly<Record<string, string>> = {
  champs: "Certains champs sont à corriger. Votre avis doit faire au moins 60 caractères.",
  consentement: "Merci de cocher la case de consentement.",
  photo: "La photo n'a pas pu être envoyée (JPG, PNG, WebP ou HEIC, 5 Mo au plus).",
  "trop-de-tentatives": "Trop de tentatives. Réessayez dans une heure.",
  erreur: "Une erreur est survenue. Réessayez.",
};

const CHAMP =
  "border-border-strong bg-paper focus:border-terracotta focus:ring-terracotta/25 w-full rounded-lg border px-3.5 py-2.5 text-[16px] sm:text-sm outline-none transition-colors focus:ring-4";
const LABEL = "text-fg mb-1.5 block text-sm font-medium";
const SECTION = "font-serif text-xl font-semibold border-l-4 border-terracotta pl-3 leading-tight";

export default async function AvisCollaborateurParLienPage({ params, searchParams }: Props) {
  const { locale, id, jeton } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { merci, erreur } = await searchParams;

  const lecture = await lireInvitation(id, jeton, "collaborateur");
  const nouvelle = await pageNouvelle("avis-collaborateur", locale);

  if (!lecture.ok) {
    const message = MESSAGES_ETAT[lecture.etat];
    const remercie = lecture.etat === "utilisee" && merci === "1";
    if (nouvelle) {
      const { CorpsEtatJeton2027 } = await import("../../../_v2027/CorpsDonner");
      return (
        <CorpsEtatJeton2027
          genre="collaborateur"
          etiquette="Avis des collaborateurs"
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
      />
    );
  }

  const inv = lecture.invitation;
  const prenom = inv.prenomEnc ? decryptPii(inv.prenomEnc) : null;

  const formulaire = (
    <form
      action={donnerAvisCollaborateurAction}
      encType="multipart/form-data"
      className="mx-auto max-w-2xl space-y-8"
    >
      <input type="hidden" name="invitationId" value={inv.id} />
      <input type="hidden" name="jeton" value={jeton} />
      <input type="hidden" name="locale" value={locale} />
      <HoneypotField />

      <fieldset className="min-w-0 space-y-4">
        <legend className={SECTION}>Votre avis sur la collaboration</legend>
        <NoteEtoiles />
        <div>
          <label htmlFor="comment" className={LABEL}>
            Votre avis *
          </label>
          <textarea
            id="comment"
            name="comment"
            required
            rows={6}
            minLength={AVIS_COLLABORATEUR_COMMENT_MIN}
            maxLength={1500}
            className={CHAMP}
            aria-describedby="comment-aide"
            placeholder={
              "Pourquoi nous avoir rejoints ?\nComment se passe la collaboration ?\nÀ qui la conseilleriez-vous ?"
            }
          />
          <p id="comment-aide" className="text-fg-muted mt-1 text-xs">
            {AVIS_COLLABORATEUR_COMMENT_MIN} caractères au minimum. Pour vous aider : pourquoi nous
            avoir rejoints ? Comment se passe la collaboration ? À qui la conseilleriez-vous ?
          </p>
        </div>
        <div>
          <label htmlFor="title" className={LABEL}>
            Titre (facultatif)
          </label>
          <input
            id="title"
            name="title"
            maxLength={160}
            className={CHAMP}
            placeholder="En quelques mots…"
          />
        </div>
      </fieldset>

      <fieldset className="min-w-0 space-y-4">
        <legend className={SECTION}>Vous</legend>
        <div className="grid gap-4 md:grid-cols-2">
          {prenom ? (
            <div>
              <span className={LABEL}>Prénom</span>
              <p className="text-fg py-2.5 text-sm font-medium">{prenom}</p>
            </div>
          ) : (
            <div>
              <label htmlFor="firstName" className={LABEL}>
                Prénom *
              </label>
              <input
                id="firstName"
                name="firstName"
                required
                maxLength={80}
                autoComplete="given-name"
                className={CHAMP}
              />
            </div>
          )}
          <div>
            <label htmlFor="lastName" className={LABEL}>
              Nom *
            </label>
            <input
              id="lastName"
              name="lastName"
              required
              maxLength={80}
              autoComplete="family-name"
              className={CHAMP}
            />
            <p className="text-fg-muted mt-1 text-xs">
              Seule l&apos;initiale sera affichée (par exemple « Sami M. »).
            </p>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="city" className={LABEL}>
              Ville (facultatif)
            </label>
            <input
              id="city"
              name="city"
              maxLength={120}
              autoComplete="address-level2"
              className={CHAMP}
            />
          </div>
        </div>
      </fieldset>

      <ChampPhoto />

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4" />
        <span>
          Je suis collaborateur d&apos;Axion-IA.com. Cet avis est libre, sans contrepartie, et
          n&apos;a aucun effet sur mon contrat ni mes commissions.
        </span>
      </label>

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
