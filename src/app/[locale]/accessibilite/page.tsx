import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { Section } from "@/components/layout/Section";
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import { buildProductMetadata, buildWebPageJsonLd, SITE_URL } from "@/lib/seo";
import { HANDICAP_PARTENAIRES } from "@/server/qualiopi/legal/legal-mentions";
import { getReferentHandicapPublicStrict } from "@/server/qualiopi/config/referent-handicap-public";
import { mesuresHandicapTextes } from "@/content/accessibilite/mesures-handicap";
import { DATE_MAJ_ACCESSIBILITE } from "@/content/dates-editoriales-pages";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

// ISR : le contact du référent handicap (ind. 26) est lu en configuration. Au
// build (`stub.invalid`, ADR 0026) il vaut le repli générique ; la page se
// repeuple avec la vraie configuration au runtime, sans appel DB par requête.
//
// Deux garde-fous (L15, NC12 — « Référent handicap : » sans nom en production) :
//  · lecture STRICTE : une base illisible à la régénération lève, et Next garde la
//    dernière version saine au lieu de figer le repli pour une heure ;
//  · l'enregistrement du réglage en console revalide cette page
//    (`pages-publiques-du-reglage.ts`) : la saisie est visible aussitôt.
export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const meta = await buildProductMetadata({
    locale,
    path: "/accessibilite",
    title:
      locale === "fr"
        ? "Déclaration d'accessibilité · Axion-IA.com"
        : "Accessibility statement · Axion-IA.com",
    description:
      locale === "fr"
        ? "Déclaration d'accessibilité d'Axion-IA.com : objectif WCAG 2.2 AA et RGAA 4.1, audit de conformité à venir, contenus connus et voies de recours."
        : "Axion-IA.com accessibility statement: WCAG 2.2 AA and RGAA 4.1 target, conformance audit planned, known gaps and how to report a problem.",
    alternates: { fr: "/accessibilite", en: "/accessibility" },
  });
  // Refonte 2027 : mêmes métadonnées ; noindex seulement en aperçu admin.
  return (await pageNouvelle("accessibilite", locale)) ? avecApercu("accessibilite", meta) : meta;
}

export default async function AccessibilityPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";
  const referentHandicap = await getReferentHandicapPublicStrict();
  const mesures = mesuresHandicapTextes(isFr ? "fr" : "en");

  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [
    {
      href: isFr ? "/accessibilite" : "/accessibility",
      label: isFr ? "Accessibilité" : "Accessibility",
    },
  ];

  const sections = isFr
    ? [
        {
          h: "Engagement",
          p: "Axion-IA.com s'engage à rendre son site axion-ia.com accessible conformément aux Web Content Accessibility Guidelines 2.2 niveau AA (WCAG 2.2 AA), au RGAA 4.1 et aux exigences de l'European Accessibility Act (EAA, Directive UE 2019/882).",
        },
        {
          h: "État de conformité",
          p: "Axion-IA.com vise la conformité WCAG 2.2 AA / RGAA 4.1. Un audit de conformité complet n'a pas encore été réalisé ; le niveau actuel est donc déclaré en conformité partielle / non audité à ce jour. Un audit indépendant via axe-core et tests d'assistance technique (NVDA, VoiceOver) est prévu pour mesurer le taux de conformité réel.",
        },
        {
          h: "Contenus non accessibles connus",
          p: "Faute d'audit complet, la liste des contenus non conformes n'est pas encore établie. Certaines pages récentes (catégories du blog, articles d'aide) sont encore en cours de rédaction et peuvent présenter des défauts d'accessibilité. Si un contenu vous pose difficulté, signalez-le-nous : nous vous le transmettrons sous une forme accessible.",
        },
        {
          h: "Voies de recours",
          p: "Pour signaler un problème d'accessibilité ou demander une version alternative d'un contenu, contactez-nous à accessibilite@axion-ia.com. Réponse sous 5 jours ouvrés. En l'absence de réponse satisfaisante, vous pouvez saisir le Défenseur des droits (France) ou l'autorité équivalente de votre État membre UE.",
        },
        {
          h: "Technologies utilisées",
          p: "Le site repose sur Next.js 16, React 19.2, Tailwind v4, semantic HTML5, ARIA 1.2. Le contenu est servi en HTML statique partiellement pré-rendu (SSG), avec des îles client justifiées pour les interactions (calendrier, simulateur, formulaires).",
        },
        {
          h: "Date de mise à jour",
          p: "Cette déclaration a été établie le 6 mai 2026. Elle sera mise à jour après l'audit de conformité et après chaque évolution majeure du site.",
        },
      ]
    : [
        {
          h: "Commitment",
          p: "Axion-IA.com is committed to making its axion-ia.com website accessible in accordance with Web Content Accessibility Guidelines 2.2 Level AA (WCAG 2.2 AA), RGAA 4.1, and the European Accessibility Act (EAA, EU Directive 2019/882).",
        },
        {
          h: "Conformance status",
          p: "Axion-IA.com aims for WCAG 2.2 AA / RGAA 4.1 conformance. A full conformance audit has not yet been carried out; the current level is therefore declared as partially conformant / not audited to date. An independent audit using axe-core and assistive-tech tests (NVDA, VoiceOver) is planned to measure the actual conformance level.",
        },
        {
          h: "Known non-accessible content",
          p: "Pending a full audit, the list of non-conformant content has not yet been established. Some recent pages (blog categories, help articles) are still being written and may have accessibility issues. If any content is difficult for you to use, let us know and we will send it to you in an accessible form.",
        },
        {
          h: "Redress mechanisms",
          p: "To report an accessibility issue or request an alternative version of content, contact accessibilite@axion-ia.com. Response within 5 business days. If response is unsatisfactory, you may file a complaint with the Défenseur des droits (France) or the equivalent authority in your EU member state.",
        },
        {
          h: "Technologies used",
          p: "The site is built on Next.js 16, React 19.2, Tailwind v4, semantic HTML5, ARIA 1.2. Content is served as partially pre-rendered static HTML (SSG), with justified client islands for interactions (calendar, simulator, forms).",
        },
        {
          h: "Last updated",
          p: "This statement was drawn up on May 6, 2026. It will be updated after the conformance audit and after each major change to the site.",
        },
      ];

  // WebPage JSON-LD (schema.org n'a pas de type dédié pour une déclaration
  // d'accessibilité — on utilise WebPage). Le BreadcrumbList est émis par
  // le composant Breadcrumbs ci-dessous, on ne le duplique pas.
  const canonicalPath = isFr ? "/accessibilite" : "/accessibility";
  // `@id` historique = l'URL sans suffixe `#webpage` → passé explicitement en `id`
  // pour préserver l'ancre exacte. isPartOf #website + publisher #organization +
  // inLanguage=locale : défauts de la factory.
  const webPageJsonLd = buildWebPageJsonLd({
    locale: loc,
    path: canonicalPath,
    id: `${SITE_URL}/${loc}${canonicalPath}`,
    name: isFr ? "Déclaration d'accessibilité" : "Accessibility statement",
  });

  // Refonte 2027 : mêmes textes, même JSON-LD WebPage, dans le cadre des pages de texte. L'ancien rendu suit, inchangé.
  if (await pageNouvelle("accessibilite", locale)) {
    const { CorpsAccessibilite2027 } = await import("./_v2027/CorpsAccessibilite");
    return (
      <CorpsAccessibilite2027
        isFr={isFr}
        chip={isFr ? "Conformité" : "Conformance"}
        title={isFr ? "Déclaration" : "Accessibility"}
        titleEm={isFr ? "d'accessibilité" : "statement"}
        intro="WCAG 2.2 AA, RGAA 4.1, European Accessibility Act."
        libelleMaj={isFr ? "Dernière mise à jour : " : "Last updated: "}
        dateAffichee={isFr ? "6 mai 2026" : "May 6, 2026"}
        dateIso={DATE_MAJ_ACCESSIBILITE}
        nomFil={breadcrumbItems[0]!.label}
        chemin={canonicalPath}
        sections={sections}
        handicap={{
          titre: isFr
            ? "Accessibilité des formations & situation de handicap"
            : "Training accessibility & disability",
          intro: isFr
            ? "Nous nous engageons à rendre nos formations accessibles à toutes et tous. Si vous êtes en situation de handicap ou avez des besoins spécifiques, notre référent handicap (indicateur 26 du Référentiel national qualité) étudie avec vous les aménagements possibles — écrivez-lui avant le début de la formation."
            : "We are committed to making our training accessible to everyone. If you have a disability or specific needs, our disability officer will assess possible accommodations with you — please write to them before the training starts.",
          libelleReferent: isFr ? "Référent handicap : " : "Disability officer: ",
        }}
        referent={referentHandicap}
        mesures={mesures}
        partenaires={HANDICAP_PARTENAIRES}
        voirAussi={[
          { href: "/contact", label: "Contact" },
          { href: "/mentions-legales", label: isFr ? "Mentions légales" : "Legal notice" },
        ]}
        jsonLd={[webPageJsonLd]}
      />
    );
  }

  return (
    <>
      <JsonLd data={webPageJsonLd} />
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      <Section
        titleAs="h1"
        eyebrow={isFr ? "Conformité" : "Conformance"}
        title={isFr ? "Déclaration" : "Accessibility"}
        titleEm={isFr ? "d'accessibilité" : "statement"}
        description={
          isFr
            ? "WCAG 2.2 AA, RGAA 4.1, European Accessibility Act."
            : "WCAG 2.2 AA, RGAA 4.1, European Accessibility Act."
        }
      />

      <Section>
        <Container className="max-w-3xl">
          <p className="text-fg-muted mb-10 text-[11px] tracking-[0.16em] uppercase">
            {isFr ? "Dernière mise à jour : " : "Last updated: "}
            <time dateTime={DATE_MAJ_ACCESSIBILITE}>{isFr ? "6 mai 2026" : "May 6, 2026"}</time>
          </p>
          <div className="space-y-10">
            {sections.map((s) => (
              <section key={s.h} className="space-y-3">
                <h2 className="text-fg text-xl leading-tight font-semibold tracking-tight">
                  {s.h}
                </h2>
                <p className="text-fg-soft text-base leading-relaxed">{s.p}</p>
              </section>
            ))}

            {/* Accessibilité des formations & situation de handicap (Qualiopi n°26).
                Distinct de l'accessibilité numérique ci-dessus : relais d'orientation
                pour les stagiaires en situation de handicap. */}
            <section className="space-y-3">
              <h2 className="text-fg text-xl leading-tight font-semibold tracking-tight">
                {isFr
                  ? "Accessibilité des formations & situation de handicap"
                  : "Training accessibility & disability"}
              </h2>
              <p className="text-fg-soft text-base leading-relaxed">
                {isFr
                  ? "Nous nous engageons à rendre nos formations accessibles à toutes et tous. Si vous êtes en situation de handicap ou avez des besoins spécifiques, notre référent handicap (indicateur 26 du Référentiel national qualité) étudie avec vous les aménagements possibles — écrivez-lui avant le début de la formation."
                  : "We are committed to making our training accessible to everyone. If you have a disability or specific needs, our disability officer will assess possible accommodations with you — please write to them before the training starts."}
              </p>
              <p className="text-fg-soft text-base leading-relaxed">
                {isFr ? "Référent handicap : " : "Disability officer: "}
                {referentHandicap.nom ? (
                  <strong className="text-fg font-semibold">{referentHandicap.nom}</strong>
                ) : null}
                {referentHandicap.nom ? " — " : null}
                <a
                  href={`mailto:${referentHandicap.email}`}
                  className="text-terracotta hover:text-terracotta-deep font-medium underline-offset-4 hover:underline"
                >
                  {referentHandicap.email}
                </a>
              </p>

              <h3 className="text-fg pt-2 text-lg leading-tight font-semibold">
                {mesures.titreCatalogue}
              </h3>
              <p className="text-fg-soft text-base leading-relaxed">{mesures.introCatalogue}</p>
              <ul className="space-y-4">
                {mesures.besoins.map((b) => (
                  <li key={b.besoin}>
                    <p className="text-fg text-base font-semibold">{b.besoin}</p>
                    <ul className="text-fg-soft mt-1 list-disc space-y-1 pl-5 text-base leading-relaxed">
                      {b.mesures.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              <p className="text-fg-soft text-base leading-relaxed">{mesures.noteCatalogue}</p>

              <h3 className="text-fg pt-2 text-lg leading-tight font-semibold">
                {mesures.titreCircuit}
              </h3>
              <p className="text-fg-soft text-base leading-relaxed">{mesures.introCircuit}</p>
              <ol className="text-fg-soft list-decimal space-y-1 pl-5 text-base leading-relaxed">
                {mesures.etapes.map((e) => (
                  <li key={e.titre}>
                    <strong className="text-fg font-semibold">{e.titre}</strong> {e.detail}
                  </li>
                ))}
              </ol>
              <p className="text-fg-soft text-base leading-relaxed">{mesures.delai}</p>

              <h3 className="text-fg pt-2 text-lg leading-tight font-semibold">
                {mesures.titreRecours}
              </h3>
              <p className="text-fg-soft text-base leading-relaxed">{mesures.introRecours}</p>
              <ul className="text-fg-soft space-y-2 text-base leading-relaxed">
                {HANDICAP_PARTENAIRES.map((p) => (
                  <li key={p.nom}>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-terracotta hover:text-terracotta-deep font-medium underline-offset-4 hover:underline"
                    >
                      {p.nom}
                    </a>{" "}
                    — {p.role}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <nav
            aria-label={isFr ? "Voir aussi" : "See also"}
            className="border-border mt-16 border-t pt-8"
          >
            <p className="text-fg-muted mb-4 text-[11px] tracking-[0.16em] uppercase">
              {isFr ? "Voir aussi" : "See also"}
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <li>
                <Link
                  href="/contact"
                  className="text-terracotta hover:text-terracotta-deep text-sm font-medium underline-offset-4 hover:underline"
                >
                  {isFr ? "Contact" : "Contact"}
                </Link>
              </li>
              <li>
                <Link
                  href="/mentions-legales"
                  className="text-terracotta hover:text-terracotta-deep text-sm font-medium underline-offset-4 hover:underline"
                >
                  {isFr ? "Mentions légales" : "Legal notice"}
                </Link>
              </li>
            </ul>
          </nav>
        </Container>
      </Section>
    </>
  );
}
