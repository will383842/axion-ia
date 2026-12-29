// Page candidature /carrieres/[slug]/postuler — formulaire pré-rempli par offre.
// noindex,follow (page formulaire). Server Component + JobApplicationForm (client).

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Section } from "@/components/layout/Section";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { buildProductMetadata } from "@/lib/seo";
import { getJobOfferBySlug, isOfferOpen } from "@/lib/careers/job-offers";
import { isVideoFreelanceOffer } from "@/lib/careers/video-editor-offer";
import { JobApplicationForm, type ScreeningQuestion } from "@/components/forms/JobApplicationForm";
import { FormulaireFormateurFreelance } from "@/components/forms/FormulaireFormateurFreelance";
import { estOffreIntervenant } from "@/lib/careers/etapes-intervenant";
import { PHRASE_VIVIER, estOffreVivier } from "@/lib/careers/offre-ouverte";
import { modeFormateurFreelance } from "@/lib/careers/formulaire-formateur-freelance";
import {
  lireEtatsEntree,
  lireEtatsFormateurs,
} from "@/server/qualiopi/formateurs-independants/etats-entree";
import { pageNouvelle } from "@/lib/refonte/choix";
import type { PageRefonte } from "@/lib/refonte/pages";

import { titreOngletOffre } from "../textes-offre";

/** Clé proposée, absente de `pages.ts` (réservé) : sans elle, la version 2027 ne se voit qu'en aperçu admin. Même valeur que dans `_v2027/cles.ts`. */
const CLE_POSTULER = "carriere-postuler" as PageRefonte;

export const revalidate = 3600;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const isFr = locale === "fr";
  const offer = await getJobOfferBySlug(slug);
  const title = offer ? (isFr ? offer.titleFr : offer.titleEn) : isFr ? "offre" : "role";
  const titreOnglet = titreOngletOffre(isFr ? `Postuler · ${title}` : `Apply · ${title}`);
  const base = await buildProductMetadata({
    locale: locale as Locale,
    path: `/carrieres/${slug}/postuler`,
    title: titreOnglet,
    // L14 — une offre d'intervenant ne promet pas un « CV optionnel » : le CV de
    // moins de 24 mois est une pièce vérifiée au parcours.
    description: estOffreIntervenant(offer)
      ? isFr
        ? "Postulez en quelques minutes."
        : "Apply in a few minutes."
      : isFr
        ? "Postulez en quelques minutes — CV optionnel."
        : "Apply in a few minutes — CV optional.",
  });
  return { ...base, title: { absolute: titreOnglet }, robots: { index: false, follow: true } };
}

export default async function PostulerPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const isFr = locale === "fr";

  const offer = await getJobOfferBySlug(slug);
  if (!offer || !isOfferOpen(offer)) notFound();

  const title = isFr ? offer.titleFr : offer.titleEn;
  // Vivier : la même phrase que sur la fiche, avant le formulaire.
  const phraseVivier = estOffreVivier(offer) ? PHRASE_VIVIER[isFr ? "fr" : "en"] : null;

  // L0c-1 — formulaire du formateur indépendant (interrupteur
  // `formateurs.formulaire_freelance`, coupé = la page d'aujourd'hui).
  const [entree, formateurs] = await Promise.all([lireEtatsEntree(), lireEtatsFormateurs()]);
  // Refonte 2027 : nouvelle présentation derrière la clé « carriere-postuler » (page `noindex`, inchangé).
  const nouvelle = await pageNouvelle(CLE_POSTULER, locale);
  if (
    modeFormateurFreelance({
      formulaireAllume: entree.formulaire_freelance,
      natureLue: entree.nature_offre,
      offre: offer,
    })
  ) {
    // Refonte 2027 : même formulaire, mêmes props ; seule la présentation change.
    if (nouvelle) {
      const { CorpsPostuler2027 } = await import("./_v2027/Corps");
      return (
        <CorpsPostuler2027
          slug={offer.slug}
          titre={title}
          variante="independant"
          phraseVivier={phraseVivier}
        >
          <FormulaireFormateurFreelance
            offerId={offer.id}
            invitationAuto={formateurs.invitation_auto}
          />
        </CorpsPostuler2027>
      );
    }
    return (
      <Section tone="halo-cool" className="pt-12 sm:pt-14 lg:pt-20">
        <Container>
          <Breadcrumbs
            items={[
              { href: "/carrieres", label: "Carrières" },
              { href: `/carrieres/${offer.slug}`, label: title },
              { href: `/carrieres/${offer.slug}/postuler`, label: "Candidature" },
            ]}
          />
          <div className="mx-auto mt-8 max-w-2xl text-center">
            <h1 className="font-serif text-4xl font-semibold sm:text-5xl">
              Proposer ma candidature
            </h1>
            <p className="text-fg-muted mt-4 text-lg">
              {title} · missions en entreprise, partout en France
            </p>
            {phraseVivier ? (
              <p className="text-fg mt-4 text-lg font-semibold">{phraseVivier}</p>
            ) : null}
          </div>
          <div className="border-border bg-paper shadow-card mx-auto mt-8 max-w-2xl rounded-3xl border p-6 sm:p-9">
            <FormulaireFormateurFreelance
              offerId={offer.id}
              invitationAuto={formateurs.invitation_auto}
            />
          </div>
        </Container>
      </Section>
    );
  }

  // Offres vidéo freelance : formulaire court (ni CV, ni photo, ni lettre).
  const compact = isVideoFreelanceOffer(offer.slug);
  const screeningQuestions: ScreeningQuestion[] = Array.isArray(offer.screeningQuestions)
    ? (offer.screeningQuestions as unknown as ScreeningQuestion[])
    : [];

  // Refonte 2027 : même formulaire, mêmes props ; seule la présentation change.
  if (nouvelle) {
    const { CorpsPostuler2027 } = await import("./_v2027/Corps");
    return (
      <CorpsPostuler2027
        slug={offer.slug}
        titre={title}
        phraseVivier={phraseVivier}
        variante={compact ? "court" : estOffreIntervenant(offer) ? "intervenant" : "standard"}
      >
        <JobApplicationForm
          offerId={offer.id}
          requiresDriverLicense={offer.requiresDriverLicense}
          requiresVehicle={offer.requiresVehicle}
          screeningQuestions={screeningQuestions}
          freelance={offer.employmentType === "CONTRACTOR"}
          compact={compact}
          sansPretention={offer.category === "commercial"}
        />
      </CorpsPostuler2027>
    );
  }

  // Haut de page : l'espacement d'un hero (`Section` titleAs="h1"), pas celui
  // d'une section de contenu — 96 px de vide sur mobile avant le fil d'Ariane
  // (mesuré sur iPhone 13, 2026-09-26).
  return (
    <Section tone="halo-cool" className="pt-12 sm:pt-14 lg:pt-20">
      <Container>
        <Breadcrumbs
          items={[
            { href: "/carrieres", label: isFr ? "Carrières" : "Careers" },
            { href: `/carrieres/${offer.slug}`, label: title },
            {
              href: `/carrieres/${offer.slug}/postuler`,
              label: isFr ? "Candidature" : "Application",
            },
          ]}
        />

        <div className="mx-auto mt-8 max-w-2xl text-center">
          <p className="text-terracotta text-sm font-semibold tracking-wide uppercase">
            {isFr ? "Nous avons hâte de vous lire 👀" : "Can't wait to read you 👀"}
          </p>
          <h1 className="mt-3 font-serif text-4xl font-semibold sm:text-5xl">
            {isFr ? (
              <>
                Postulez en <em className="text-terracotta italic">quelques minutes</em>
              </>
            ) : (
              <>
                Apply in <em className="text-terracotta italic">a few minutes</em>
              </>
            )}
          </h1>
          <p className="text-fg-muted mt-4 text-lg">
            {isFr ? "Vous postulez à " : "You're applying to "}
            <strong className="text-fg">{title}</strong>.
          </p>
          {phraseVivier ? (
            <p className="text-fg mt-4 text-lg font-semibold">{phraseVivier}</p>
          ) : null}
          <ul className="text-fg-muted mt-5 flex flex-wrap justify-center gap-2 text-sm">
            {(compact
              ? isFr
                ? ["⏱️ 2 minutes", "📄 Sans CV", "💶 Vos prix", "🔗 Vos réalisations"]
                : ["⏱️ 2 minutes", "📄 No CV", "💶 Your rates", "🔗 Your work"]
              : isFr
                ? estOffreIntervenant(offer)
                  ? [
                      "⚡ Quelques minutes",
                      "🧭 Parcours en étapes",
                      "🙌 Process simple",
                      "🔒 Données protégées",
                    ]
                  : [
                      "📄 CV optionnel",
                      "⚡ Réponse rapide",
                      "🙌 Process simple",
                      "🔒 Données protégées",
                    ]
                : estOffreIntervenant(offer)
                  ? [
                      "⚡ A few minutes",
                      "🧭 Step-by-step process",
                      "🙌 Simple process",
                      "🔒 Data protected",
                    ]
                  : ["📄 CV optional", "⚡ Fast reply", "🙌 Simple process", "🔒 Data protected"]
            ).map((chip) => (
              <li key={chip} className="border-border bg-paper rounded-full border px-3 py-1">
                {chip}
              </li>
            ))}
          </ul>
        </div>

        <div className="border-border bg-paper shadow-card mx-auto mt-8 max-w-2xl rounded-3xl border p-6 sm:p-9">
          <JobApplicationForm
            offerId={offer.id}
            requiresDriverLicense={offer.requiresDriverLicense}
            requiresVehicle={offer.requiresVehicle}
            screeningQuestions={screeningQuestions}
            freelance={offer.employmentType === "CONTRACTOR"}
            compact={compact}
            sansPretention={offer.category === "commercial"}
          />
        </div>
      </Container>
    </Section>
  );
}
