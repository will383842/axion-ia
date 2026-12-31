// Page détail d'une offre /carrieres/[slug] — niveau /audit. Server Component.
// JobPosting + breadcrumb + WebPage/speakable ; corps HTML sanitizé (anti VIS-01) ;
// noindex si draft/pourvue/expirée/non-tier1 ; offres suggérées ; CTA postuler.

import type { Metadata } from "next";
// Link next-intl (et NON `next/link`) : sinon le retour hub, les offres
// similaires et les liens verticales sortent locale-less → un 301 par lien
// (audit GEO/AEO 2026-08-14, GEO-080).
import { Link } from "@/i18n/navigation";
import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Section } from "@/components/layout/Section";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { JsonLd } from "@/components/marketing/JsonLd";
import { HeroBadge } from "@/components/marketing/HeroBadge";
import { DarkTriadPanel } from "@/components/marketing/DarkTriadPanel";
import { FaqBlock } from "@/components/sections/FaqBlock";
import { CtaBlock } from "@/components/sections/CtaBlock";
import { GraduationCap, Handshake, MessagesSquare } from "lucide-react";
import { Cta } from "@/components/marketing/Cta";
import { StickyMobileCta } from "@/components/marketing/StickyMobileCta";
import { buildProductMetadata, buildWebPageJsonLd } from "@/lib/seo";
import { modeFormateurFreelance } from "@/lib/careers/formulaire-formateur-freelance";
import { lireEtatsEntree } from "@/server/qualiopi/formateurs-independants/etats-entree";
import { buildJobPostingJsonLd } from "@/lib/seo/job-posting";
import { dateFinAffichee } from "@/lib/seo/fin-annonce-affichee";
import { PHRASE_VIVIER, estOffreVivier, statutOffre } from "@/lib/careers/offre-ouverte";
import { CAREER_VERTICALS } from "@/content/careers/categories";
import { EMPLOYER_BRAND } from "@/content/careers/employer-brand";
import { careerImage, CAREERS_HERO } from "@/content/careers/careers-images";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import { sanitizeContentGenHtml } from "@/server/content-gen/shared/html-sanitizer";
import {
  WORKMODE_LABELS,
  applicantCountryLabel,
  contractTypeLabel,
  normalizeApplicantCountries,
  salaryLabel,
} from "@/lib/careers/format";
import {
  SLUG_OFFRE_FORMATEUR_FREELANCE,
  porteEncadreFreelance,
} from "@/lib/careers/formateur-freelance";
import {
  getJobOfferBySlug,
  isJobOfferArchived,
  isJobOfferIndexable,
  isOfferOpen,
  listIndexableJobOfferSlugs,
  listSuggestedOffers,
} from "@/lib/careers/job-offers";
import type { JobOffer } from "../../../../../prisma/generated/client";
import { buildOfferFaq, RECRUTEMENT_REGULIER } from "@/lib/careers/faq-offre";
import { buildOfferFaqFreelance } from "@/lib/careers/faq-offre-freelance";
import {
  TITRE_ETAPES_INTERVENANT,
  estOffreIntervenant,
  etapesIntervenant,
} from "@/lib/careers/etapes-intervenant";
import { prefixerLiensInternes } from "@/lib/content/liens-internes";
import { neutraliserSelonInterrupteur } from "@/components/qualiopi/affirmations-en-base";
import { BlocAvisCollaborateurs } from "@/components/reviews/BlocAvisCollaborateurs";
import { marqueInsecable } from "@/components/ui/marque-insecable";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import type { PageRefonte } from "@/lib/refonte/pages";

import { corpsAffiche, dateAnnonce, descriptionOffre, titreOngletOffre } from "./textes-offre";

/** Clé proposée, absente de `pages.ts` (réservé) : sans elle, la version 2027 ne se voit qu'en aperçu admin. Même valeur que dans `_v2027/cles.ts`. */
const CLE_OFFRE = "carriere-offre" as PageRefonte;

export const revalidate = 3600;

interface PerkItem {
  labelFr?: string;
  labelEn?: string;
  icon?: string;
}

/** Le texte dit-il déjà que le poste s'adresse aux femmes comme aux hommes ? */
function mentionneFemmesEtHommes(texte: string): boolean {
  return /\b[FH]\s*\/\s*[FH]\b|·e\b|·rice\b|\(e\)/i.test(texte);
}

/** Offre clôturée = non publiée, pourvue OU expirée (Date.now isolé hors render). */
function isOfferClosed(o: Pick<JobOffer, "status" | "filledAt" | "validThrough">): boolean {
  if (o.status !== "published") return true;
  if (o.filledAt) return true;
  if (o.validThrough && o.validThrough.getTime() < Date.now()) return true;
  return false;
}

export async function generateStaticParams() {
  const slugs = await listIndexableJobOfferSlugs();
  // FR-only : on ne pré-rend que le FR (EN désactivé → 301 vers FR au runtime).
  return slugs.map((slug) => ({ locale: "fr", slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const offer = await getJobOfferBySlug(slug);
  if (!offer || isJobOfferArchived(offer))
    return { robots: { index: false, follow: false }, alternates: {} };

  const isFr = locale === "fr";
  // FR-only : EN désactivé → noindex explicite (ceinture + bretelles avec le 301).
  if (!isFr) {
    return {
      ...(await buildProductMetadata({
        locale: locale as Locale,
        path: `/carrieres/${slug}`,
        title: offer.metaTitle ?? `${offer.titleEn} · Axion-IA.com`,
        description: (offer.metaDescription ?? offer.summaryEn).slice(0, 160),
      })),
      robots: { index: false, follow: true },
    };
  }
  const base = await buildProductMetadata({
    locale: locale as Locale,
    path: `/carrieres/${slug}`,
    title: titreOngletOffre(offer.metaTitle ?? offer.titleFr),
    description: descriptionOffre(offer.metaDescription ?? offer.summaryFr),
    ...(offer.ogImagePath ? { ogImage: offer.ogImagePath } : {}),
  });
  // Offre ouverte à plusieurs pays francophones → `og:locale:alternate` fr_XX.
  // Le site reste mono-URL (une seule page, pas de duplicata par pays) : on ne
  // touche donc PAS aux hreflang (qui exigent des URLs distinctes), on se
  // contente de déclarer les variantes régionales du même contenu français.
  const countries = normalizeApplicantCountries(offer.applicantCountries);
  const withOg: Metadata =
    countries.length > 1
      ? {
          ...base,
          openGraph: {
            ...base.openGraph,
            alternateLocale: countries.filter((c) => c !== "FR").map((c) => `fr_${c}`),
          },
        }
      : base;
  // Titre absolu : sans cela, le gabarit du site rajouterait la marque et dépasserait 60 signes.
  const borne: Metadata = {
    ...withOg,
    title: { absolute: titreOngletOffre(offer.metaTitle ?? offer.titleFr) },
  };
  const meta: Metadata = isJobOfferIndexable(offer)
    ? borne
    : { ...borne, robots: { index: false, follow: true } };
  // Refonte 2027 : mêmes balises ; en aperçu admin (clé pas encore « nouvelle »), `noindex, nofollow`.
  return (await pageNouvelle(CLE_OFFRE, locale)) ? avecApercu(CLE_OFFRE, meta) : meta;
}

export default async function JobOfferDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";

  // Audit Qualiopi du 16/10/2026 — une offre EN BASE se disait « gardienne de
  // notre certification Qualiopi ». Neutralisée au rendu selon l'interrupteur,
  // sans toucher la base : cf. `affirmations-en-base.ts`.
  const offer = neutraliserSelonInterrupteur(await getJobOfferBySlug(slug));
  // Offre archivée (retrait des mentions de financement) : 404, la ligne reste en base.
  if (!offer || isJobOfferArchived(offer)) notFound();

  const title = isFr ? offer.titleFr : offer.titleEn;
  const summary = isFr ? offer.summaryFr : offer.summaryEn;
  // GEO-079/081 — reecriture des liens internes au rendu (cf. le module dedie).
  const bodyHtml = prefixerLiensInternes(
    sanitizeContentGenHtml(isFr ? offer.bodyFr : offer.bodyEn),
    loc,
  );
  const sal = salaryLabel(offer, isFr);
  const applyHref = `/carrieres/${offer.slug}/postuler`;
  const isClosed = isOfferClosed(offer);
  // JobPosting émis pour toute offre. Vivier : dit clairement en haut de page. Freelances et
  // indépendants : textes inchangés (« recrutement permanent »).
  const statut = statutOffre(offer);
  const vivier = statut === "vivier";
  const independant = statut === "independant";
  const etatOffre = vivier
    ? isFr
      ? "Vivier de candidatures"
      : "Talent pool"
    : independant
      ? isFr
        ? "Recrutement permanent"
        : "Ongoing recruitment"
      : isFr
        ? "Poste ouvert"
        : "Open position";

  const perks: PerkItem[] = Array.isArray(offer.perks) ? (offer.perks as PerkItem[]) : [];
  const suggested = await listSuggestedOffers(offer, 4);
  // Encadré « formateur indépendant » (demande Will 2026-10-09) : seulement sur
  // les offres de formateur salarié, et seulement si l'offre freelance est
  // ouverte — un lien vers une offre fermée mènerait à un 404.
  const offreFreelance = porteEncadreFreelance(offer.slug)
    ? await getJobOfferBySlug(SLUG_OFFRE_FORMATEUR_FREELANCE)
    : null;
  const montreEncadreFreelance = Boolean(offreFreelance && isOfferOpen(offreFreelance));
  // Le tarif vient de l'offre elle-même : le changer en console suffit.
  const tarifFreelance =
    offreFreelance?.salaryVisible &&
    offreFreelance.salaryPeriod === "DAY" &&
    offreFreelance.salaryMin != null
      ? `${offreFreelance.salaryMin} € par journée de formation réalisée`
      : null;
  // Zone d'emploi multi-villes (postes itinérants/territoriaux).
  const eligibleCountries = normalizeApplicantCountries(offer.applicantCountries);
  const jobCities = Array.isArray(offer.jobLocations)
    ? (offer.jobLocations as Array<{ city?: string }>)
        .map((l) => l.city)
        .filter((c): c is string => Boolean(c))
    : [];
  const img = careerImage(offer.slug);

  // Faits-clés du poste, en cartes (refonte 2026-08-12, réf. /methodologie) :
  // l'ancienne ligne « 📄 CDI · 💶 41k–85k · 👥 » se perdait dans le texte.
  const zoneLabel =
    jobCities.length > 0
      ? isFr
        ? `France entière · ${jobCities.length} villes`
        : `France-wide · ${jobCities.length} cities`
      : offer.workMode === "remote"
        ? isFr
          ? "100 % à distance"
          : "Fully remote"
        : `${WORKMODE_LABELS[offer.workMode]?.[isFr ? "fr" : "en"] ?? ""}${offer.city ? ` · ${offer.city}` : ""}${offer.city ? (isFr ? " · France entière" : " · France-wide") : ""}`;
  // Contrat : libellé libre admin si présent, sinon dérivé de l'enum (SSOT
  // contractTypeLabel) — sans repli, la carte manquait sur la moitié des offres.
  const contractBrut = offer.contractLabel ?? contractTypeLabel(offer, isFr);
  // « F/H » à côté du contrat (non-discrimination, Code du travail L1142-1),
  // sauf si l'intitulé ou le libellé le dit déjà. Le H1 et le slug ne bougent pas.
  const contractFact =
    contractBrut && !mentionneFemmesEtHommes(`${title} ${contractBrut}`)
      ? `${contractBrut} · ${isFr ? "F/H" : "F/M"}`
      : contractBrut;
  // Une offre d'emploi doit être DATÉE (Code du travail L5331-2).
  const publieeLe = offer.publishedAt ?? offer.datePosted;
  // La date de fin est dans les données de l'offre (`validThrough`) : elle se lit donc aussi sur la page.
  // Sans date saisie, c'est la date automatique (31/12 de l'année suivante), la MÊME que la balise.
  const maintenant = new Date();
  const dateFin = dateFinAffichee(offer.validThrough, maintenant);
  const mentionFin = !isClosed
    ? isFr
      ? ` · candidatures jusqu’au ${dateAnnonce(dateFin, true)}`
      : ` · apply by ${dateAnnonce(dateFin, false)}`
    : "";
  const mentionDate = isFr
    ? `Annonce publiée le ${dateAnnonce(publieeLe, true)} · mise à jour le ${dateAnnonce(offer.updatedAt, true)}${mentionFin}`
    : `Posted on ${dateAnnonce(publieeLe, false)} · updated on ${dateAnnonce(offer.updatedAt, false)}${mentionFin}`;
  // L0c-1 — offre de formateur indépendant, interrupteur allumé : une mission,
  // pas un emploi (données Google sans salaire, carte « Tarif »).
  const entree = await lireEtatsEntree();
  const formateurFreelance = modeFormateurFreelance({
    formulaireAllume: entree.formulaire_freelance,
    natureLue: entree.nature_offre,
    offre: offer,
  });
  // L14 — offre d'intervenant (formateur, freelance ou salarié) : les vraies
  // étapes remplacent les promesses d'« accompagnement » et de « doublon ».
  const intervenant = formateurFreelance || estOffreIntervenant(offer);
  const heroFacts = [
    sal
      ? { label: formateurFreelance ? "Tarif" : isFr ? "Rémunération" : "Pay", value: sal }
      : null,
    contractFact ? { label: isFr ? "Contrat" : "Contract", value: contractFact } : null,
    { label: isFr ? "Zone" : "Area", value: zoneLabel },
    offer.startDate
      ? {
          label: isFr ? "Démarrage" : "Start",
          value: `${isFr ? "Dès le" : "From"} ${dateAnnonce(offer.startDate, isFr)}`,
        }
      : null,
  ].filter((f): f is { label: string; value: string } => f !== null);

  // Pas de texte d'annonce visible → pas de JobPosting (la description y est obligatoire).
  const jobPosting = corpsAffiche(bodyHtml)
    ? buildJobPostingJsonLd(offer, loc, {
        ...(formateurFreelance ? { formateurFreelance: true } : {}),
        maintenant,
      })
    : null;
  const webPage = buildWebPageJsonLd({
    locale: loc,
    path: `/carrieres/${offer.slug}`,
    name: title,
    description: summary,
    // Signaux de fraîcheur (E-E-A-T / AI Overviews) : datés depuis la DB.
    datePublished: (offer.publishedAt ?? offer.datePosted).toISOString(),
    dateModified: offer.updatedAt.toISOString(),
    speakable: { selectors: ["h1", "[data-speakable]"] },
    // Image représentative de la page (lien page↔image pour Google/Images).
    extra: {
      primaryImageOfPage: {
        "@type": "ImageObject",
        url: img.url,
        contentUrl: img.url,
        caption: `${title} — Axion-IA.com`,
      },
    },
  });

  // Refonte 2027 : nouveau corps (présentation seule) derrière la clé « carriere-offre ». Toutes les données sont
  // celles calculées ci-dessus, passées telles quelles ; l'ancien code suit, inchangé.
  if (await pageNouvelle(CLE_OFFRE, locale)) {
    const { CorpsOffre2027 } = await import("./_v2027/Corps");
    return (
      <CorpsOffre2027
        d={{
          offre: offer,
          titre: title,
          resume: summary,
          corpsHtml: bodyHtml,
          faits: heroFacts,
          etat: etatOffre,
          lieu:
            jobCities.length > 0
              ? `France entière${offer.city ? ` · basé à ${offer.city}` : ""}`
              : `${WORKMODE_LABELS[offer.workMode]?.fr ?? ""}${offer.city ? ` · ${offer.city}` : ""}`,
          paysEligibles: eligibleCountries.map((c) => applicantCountryLabel(c, true)),
          mentionDate,
          phraseVivier: !isClosed && vivier ? PHRASE_VIVIER.fr : null,
          mentionReguliere: !isClosed && independant ? RECRUTEMENT_REGULIER.fr : null,
          cloturee: isClosed,
          pourvue: Boolean(offer.filledAt),
          lienPostuler: applyHref,
          avantages: perks
            .map((p) => p.labelFr ?? p.labelEn)
            .filter((l): l is string => Boolean(l)),
          villes: jobCities,
          etapes: intervenant
            ? etapesIntervenant({ freelance: formateurFreelance }).map((e) => e.fr)
            : null,
          titreEtapes: TITRE_ETAPES_INTERVENANT.fr,
          faq: formateurFreelance
            ? buildOfferFaqFreelance(offer, true)
            : buildOfferFaq(offer, title, true, { intervenant }),
          suggerees: suggested,
          encadreIndependant: montreEncadreFreelance
            ? { lien: `/carrieres/${SLUG_OFFRE_FORMATEUR_FREELANCE}`, tarif: tarifFreelance }
            : null,
          jsonLd: [jobPosting, webPage],
        }}
      />
    );
  }

  return (
    <>
      {jobPosting ? <JsonLd data={jobPosting} scriptId="jsonld-jobposting" /> : null}
      <JsonLd data={webPage} scriptId="jsonld-webpage" />

      {/* Haut de page : l'espacement d'un hero (`Section` titleAs="h1"), pas
          celui d'une section de contenu — 96 px de vide sur mobile avant le
          fil d'Ariane (mesuré sur iPhone 13, 2026-09-26). */}
      <Section tone="halo-warm" className="pt-12 sm:pt-14 lg:pt-20">
        <Container>
          <Breadcrumbs
            items={[
              { href: "/carrieres", label: isFr ? "Carrières" : "Careers" },
              { href: applyHref.replace("/postuler", ""), label: title },
            ]}
          />

          {isClosed ? (
            <p className="bg-sand text-fg-muted mt-6 rounded-lg px-4 py-3 text-sm">
              {offer.filledAt
                ? isFr
                  ? "Cette offre est pourvue. Merci de votre intérêt — d'autres postes vous attendent."
                  : "This position has been filled. Thanks for your interest — other roles are open."
                : isFr
                  ? "Cette offre est clôturée."
                  : "This position is closed."}
            </p>
          ) : null}

          <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_0.85fr] lg:gap-12">
            {/* Colonne gauche — texte. Refonte 2026-08-12 (réf. /methodologie) :
                pastille d'eyebrow, titre display, faits-clés en cartes serif —
                l'ancien rendu (« Sur site · Grenoble » + ligne d'emojis) faisait
                vieillot et trop textuel (retour Will). */}
            <div>
              <HeroBadge className="mb-5 justify-start">
                <span
                  aria-hidden="true"
                  className="bg-terracotta inline-block h-1.5 w-1.5 rounded-full"
                />
                {etatOffre}
                <span aria-hidden="true" className="text-fg-muted">
                  ·
                </span>
                {jobCities.length > 0
                  ? isFr
                    ? `France entière${offer.city ? ` · basé à ${offer.city}` : ""}`
                    : `France-wide${offer.city ? ` · based in ${offer.city}` : ""}`
                  : `${WORKMODE_LABELS[offer.workMode]?.[isFr ? "fr" : "en"] ?? ""}${offer.city ? ` · ${offer.city}` : ""}`}
              </HeroBadge>
              <h1 className="display-editorial text-fg">{title}</h1>

              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {heroFacts.map((f) => (
                  <div
                    key={f.label}
                    className="border-border bg-paper/80 shadow-subtle rounded-2xl border px-4 py-3"
                  >
                    <p className="text-fg-muted text-[11px] font-semibold tracking-wide uppercase">
                      {f.label}
                    </p>
                    <p className="text-terracotta-deep mt-1 font-serif text-lg leading-snug font-semibold">
                      {f.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* En bref — direct answer AEO / speakable */}
              <p data-speakable className="mt-5 text-lg">
                {summary}
              </p>

              {/* Pays éligibles — l'information que cherche un candidat hors de
                  France sur une offre à distance. Texte brut (pas de JS) : lu
                  aussi bien par les moteurs de réponse que par les humains. */}
              {eligibleCountries.length > 1 ? (
                <p data-speakable className="text-fg-muted mt-3 text-sm">
                  {isFr ? "Candidatures ouvertes depuis " : "Open to applicants from "}
                  <strong>
                    {eligibleCountries.map((c) => applicantCountryLabel(c, isFr)).join(" · ")}
                  </strong>
                </p>
              ) : null}

              {!isClosed && vivier ? (
                <p data-speakable className="text-fg mt-5 text-lg font-semibold">
                  {PHRASE_VIVIER[isFr ? "fr" : "en"]}
                </p>
              ) : null}

              {!isClosed ? (
                <div className="mt-6">
                  <Cta href={applyHref} track="career-apply-hero">
                    {isFr ? "Postuler" : "Apply"}
                  </Cta>
                </div>
              ) : null}

              {/* Date de l'annonce et disponibilité du poste — discrets, en
                  petit texte (décision de Will, 2026-10-11). */}
              <p className="text-fg-muted mt-4 text-xs">
                {mentionDate}
                {!isClosed && independant ? (
                  <>
                    <br />
                    {isFr ? RECRUTEMENT_REGULIER.fr : RECRUTEMENT_REGULIER.en}
                  </>
                ) : null}
              </p>
            </div>

            {/* Colonne droite — photo */}
            <div>
              <div className="border-border shadow-card relative aspect-[4/3] overflow-hidden rounded-3xl border">
                <Image
                  src={img.url}
                  alt={`${title} — offre d'emploi chez Axion-IA.com`}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 40vw"
                  className="object-cover"
                />
              </div>
              <UnsplashCredit
                photographerName={img.byName}
                photographerUrl={img.byUrl}
                className="text-right"
              />
            </div>
          </div>
        </Container>
      </Section>

      <Section>
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_18rem]">
            <article
              className={[
                "prose prose-lg prose-neutral max-w-none",
                // H2 : titres de section terracotta serif, bien détachés (anti gros-bloc).
                "[&_h2]:text-terracotta-deep [&_h2]:mt-14 [&_h2]:mb-5 [&_h2]:font-serif [&_h2]:text-3xl [&_h2]:leading-tight [&_h2]:font-semibold sm:[&_h2]:text-4xl",
                // H3 : sous-titres serif noir.
                "[&_h3]:text-fg [&_h3]:mt-8 [&_h3]:mb-3 [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-semibold",
                // Listes : puces terracotta, aérées.
                // Listes : puces terracotta, à puces explicites + aérées (sans dépendre de prose).
                "[&_li]:marker:text-terracotta [&_ul]:my-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5",
                // Paragraphes : espacés (mb-5), lisibles, gris doux ; gras en noir franc.
                "[&_p]:text-fg-soft [&_strong]:text-fg [&_p]:mb-5 [&_p]:leading-relaxed [&_strong]:font-semibold",
              ].join(" ")}
              // Corps riche déjà sanitizé (whitelist) — anti VIS-01 (jamais affiché en texte).
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />

            <aside className="space-y-6">
              {perks.length > 0 ? (
                <div className="border-border rounded-2xl border p-5">
                  <h2 className="font-serif text-lg font-semibold">
                    {isFr ? "Ce qu'on offre" : "What we offer"}
                  </h2>
                  <ul className="mt-3 space-y-2 text-sm" role="list">
                    {perks.map((p, i) => (
                      <li key={i} className="flex gap-2">
                        <span aria-hidden>{p.icon ?? "✅"}</span>
                        <span>{(isFr ? p.labelFr : p.labelEn) ?? p.labelFr ?? p.labelEn}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!isClosed ? (
                <div className="border-terracotta/30 bg-terracotta/5 rounded-2xl border p-5">
                  <p className="text-sm">
                    {isFr
                      ? "Prêt·e à nous rejoindre ? La candidature prend quelques minutes."
                      : "Ready to join? Applying takes a few minutes."}
                  </p>
                  <div className="mt-3">
                    <Cta href={applyHref} track="career-apply-aside">
                      {isFr ? "Postuler maintenant" : "Apply now"}
                    </Cta>
                  </div>
                </div>
              ) : null}

              {montreEncadreFreelance && isFr ? (
                <div className="border-terracotta/30 rounded-2xl border bg-white p-5">
                  <h2 className="font-serif text-lg font-semibold">
                    Vous êtes formateur indépendant ?
                  </h2>
                  <p className="text-fg-soft mt-2 text-sm">
                    Nous privilégions la collaboration avec des formateurs freelances confirmés
                    {tarifFreelance ? ` : ${tarifFreelance}` : ""}, avec des missions qui suivent la
                    satisfaction de nos clients.
                  </p>
                  <div className="mt-3">
                    <Cta
                      href={`/carrieres/${SLUG_OFFRE_FORMATEUR_FREELANCE}`}
                      track="career-trainer-freelance"
                      variant="outline"
                    >
                      Découvrir l&apos;offre freelance
                    </Cta>
                  </div>
                </div>
              ) : null}

              <div className="border-border rounded-2xl border p-5">
                <h2 className="font-serif text-lg font-semibold">
                  {isFr ? "Nos expertises IA" : "Our AI expertise"}
                </h2>
                <ul className="mt-3 space-y-1.5 text-sm" role="list">
                  {CAREER_VERTICALS.map((v) => (
                    <li key={v.href}>
                      <Link
                        // `CAREER_VERTICALS.href` est un `string` : même
                        // échappatoire de typage que `Cta.tsx`.
                        href={v.href as never}
                        className="text-terracotta hover:text-terracotta-deep inline-flex items-center gap-1 underline underline-offset-2"
                      >
                        {isFr ? v.fr : v.en} →
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-border rounded-2xl border p-5">
                <h2 className="font-serif text-lg font-semibold">
                  {marqueInsecable(isFr ? "Qui est Axion-IA.com ?" : "Who is Axion-IA.com?")}
                </h2>
                <p className="text-fg-muted mt-2 text-sm">
                  {isFr ? EMPLOYER_BRAND.shortAboutFr : EMPLOYER_BRAND.shortAboutEn}
                </p>
                <Link
                  href="/carrieres"
                  className="text-terracotta mt-2 inline-block text-sm underline"
                >
                  {isFr ? "Découvrir l'entreprise →" : "Discover the company →"}
                </Link>
              </div>
            </aside>
          </div>
        </Container>
      </Section>

      {/* Parité images/texte (demande Will 2026-08-12) : entre la photo du hero
          et les vignettes du bas, le corps (~2 500 c.) ne portait AUCUNE image.
          Deux scènes d'équipe déjà curées du pool carrières — jamais la photo
          de l'offre elle-même (filtre sur l'URL). */}
      <Section tone="sand">
        <Container>
          <div className="grid gap-5 sm:grid-cols-2">
            {[
              {
                ...CAREERS_HERO,
                altFr:
                  "Travail d'équipe chez Axion-IA.com — collaboration sur ordinateurs portables",
              },
              {
                ...careerImage("consultant-ia-generative"),
                altFr: "Réunion d'équipe autour d'une table, ordinateurs ouverts",
              },
              {
                ...careerImage("formateur-ia-itinerant"),
                altFr: "Présentation devant une équipe en atelier",
              },
            ]
              .filter((b) => b.url !== img.url)
              .slice(0, 2)
              .map((b) => (
                <figure key={b.url}>
                  <div className="border-border shadow-card relative aspect-[3/2] overflow-hidden rounded-3xl border">
                    <Image
                      src={b.url}
                      alt={isFr ? b.altFr : b.alt}
                      fill
                      sizes="(max-width: 640px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </div>
                  <UnsplashCredit
                    photographerName={b.byName}
                    photographerUrl={b.byUrl}
                    className="text-right"
                  />
                </figure>
              ))}
          </div>
        </Container>
      </Section>

      {/* Où ce poste est ouvert — multi-villes (sous l'offre, plus dans le hero) */}
      {jobCities.length > 0 ? (
        <Section
          tone="sand"
          eyebrow={isFr ? "Zone d'action" : "Coverage"}
          title={isFr ? "Où ce poste est" : "Where this role is"}
          titleEm={isFr ? "ouvert" : "open"}
          description={
            isFr
              ? "Poste itinérant, organisé par secteurs : vous intervenez chez nos clients partout en France — dans ces villes et leurs alentours."
              : "Itinerant role, organised by sector: you work at our clients across France — in these cities and surroundings."
          }
        >
          <Container>
            <ul className="flex flex-wrap gap-2" role="list">
              {jobCities.map((c) => (
                <li
                  key={c}
                  className="border-border text-fg-muted bg-paper rounded-full border px-3 py-1 text-sm"
                >
                  {c}
                </li>
              ))}
            </ul>
          </Container>
        </Section>
      ) : null}

      {/* Intervenant (L14) : les vraies étapes, jamais « doublon » ni « équipe ».
          Autres offres — Accompagnement : panneau mocha (réf. /methodologie « Notre
          parti pris ») ; les 2 cartes blanches plates manquaient d'énergie (retour
          Will 2026-08-12). */}
      {intervenant ? (
        <Section
          eyebrow={isFr ? "Parcours" : "Process"}
          title={isFr ? "Avant votre première " : "Before your first "}
          titleEm={isFr ? "mission" : "assignment"}
        >
          <Container>
            <div className="mx-auto max-w-3xl">
              <h3 className="font-serif text-xl font-semibold">
                {TITRE_ETAPES_INTERVENANT[isFr ? "fr" : "en"]}
              </h3>
              <ol className="mt-4 list-decimal space-y-2 pl-6 leading-relaxed">
                {etapesIntervenant({ freelance: formateurFreelance }).map((e) => (
                  <li key={e.id}>{isFr ? e.fr : e.en}</li>
                ))}
              </ol>
            </div>
          </Container>
        </Section>
      ) : (
        <Section
          eyebrow={isFr ? "Accompagnement" : "Support"}
          title={isFr ? "Comment on t'" : "How we"}
          titleEm={isFr ? "accompagne" : "support you"}
        >
          <Container>
            <DarkTriadPanel
              items={[
                {
                  Icon: GraduationCap,
                  eyebrow: "01",
                  title: isFr ? "Votre formation" : "Your training",
                  description: isFr ? EMPLOYER_BRAND.formationFr : EMPLOYER_BRAND.formationEn,
                },
                {
                  Icon: Handshake,
                  eyebrow: "02",
                  title: isFr ? "Votre intégration" : "Your onboarding",
                  description: isFr ? EMPLOYER_BRAND.integrationFr : EMPLOYER_BRAND.integrationEn,
                },
                {
                  Icon: MessagesSquare,
                  eyebrow: "03",
                  title: isFr ? "Autonomie + franchise" : "Autonomy + straight talk",
                  description: isFr
                    ? "Peu de réunions, beaucoup de confiance. On dit ce qui marche, ce qui ne marchera pas, et on livre."
                    : "Few meetings, lots of trust. We say what works, what won't, and we ship.",
                },
              ]}
            />
          </Container>
        </Section>
      )}

      <FaqBlock
        tone="canvas"
        eyebrow="FAQ"
        title={isFr ? "Questions" : "Common"}
        titleEm={isFr ? "fréquentes" : "questions"}
        items={
          formateurFreelance
            ? buildOfferFaqFreelance(offer, isFr)
            : buildOfferFaq(offer, title, isFr, { intervenant })
        }
      />

      {suggested.length >= 2 ? (
        <Section
          tone="sand"
          eyebrow={isFr ? "Et aussi" : "Also"}
          title={isFr ? "D'autres offres qui pourraient vous" : "Other roles you might"}
          titleEm={isFr ? "plaire" : "like"}
        >
          <Container>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2" role="list">
              {suggested.map((s) => {
                const sImg = careerImage(s.slug);
                return (
                  <li key={s.id}>
                    <Link
                      href={{ pathname: "/carrieres/[slug]", params: { slug: s.slug } }}
                      className="border-border hover:border-terracotta shadow-subtle hover:shadow-card flex items-center gap-4 rounded-xl border bg-white p-3 transition"
                    >
                      <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg">
                        <Image
                          src={sImg.url}
                          alt={`${isFr ? s.titleFr : s.titleEn} — Axion-IA.com`}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-medium">{isFr ? s.titleFr : s.titleEn}</h3>
                        <p className="text-fg-muted mt-0.5 text-xs">
                          {s.city ?? WORKMODE_LABELS[s.workMode]?.[isFr ? "fr" : "en"]}
                          {estOffreVivier(s) ? (isFr ? " · Vivier" : " · Talent pool") : ""}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Container>
        </Section>
      ) : null}

      {/* CTA final — bande mocha (réf. /methodologie « Prêt à démarrer ? ») :
          la page se terminait sur les offres suggérées, sans dernier appel. */}
      {!isClosed ? (
        <CtaBlock
          title={isFr ? "Prêt·e à nous" : "Ready to"}
          titleEm={isFr ? "rejoindre ?" : "join us?"}
          description={
            intervenant
              ? isFr
                ? "La candidature prend quelques minutes. Elle ouvre un parcours en plusieurs étapes, détaillées plus haut."
                : "Applying takes a few minutes. It opens a multi-step process, detailed above."
              : isFr
                ? "La candidature prend quelques minutes. Le CV est optionnel : ce qui compte, c'est votre motivation et ce que vous savez faire."
                : "Applying takes a few minutes. A CV is optional — what matters is your motivation and skills."
          }
          cta={
            <Cta href={applyHref} size="lg" track="career-apply-footer">
              {isFr ? "Postuler maintenant" : "Apply now"} →
            </Cta>
          }
        />
      ) : null}

      {!isClosed ? (
        <StickyMobileCta
          href={applyHref}
          label={isFr ? "Postuler" : "Apply"}
          track="career-apply-sticky"
        />
      ) : null}
      <BlocAvisCollaborateurs />
    </>
  );
}
