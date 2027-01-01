import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { LegalPageTemplate } from "@/components/sections/LegalPageTemplate";
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { getLegal } from "@/content/legal";
import { buildProductMetadata } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

const SLUG = "politique-confidentialite" as const;
// Date de dernière révision de fond de la politique (25 septembre 2026 :
// l'inscription à la lettre reportée dans l'outil de suivi de la relation
// client, lot L4-S ; durées de la lettre et du guide, empreintes de la preuve,
// retrait du consentement, lot L6). 11 novembre 2026 : section « Demande d'un guide via les réseaux sociaux » (ancre
// #guide-reseaux-sociaux). 27 septembre 2026 : section « Organisateurs
// d'événements professionnels » (information art. 14, ancre stable
// #organisateurs-evenements). 20 novembre 2026 : section « Observatoire de l'IA et Score IA TPE-PME »
// (ancre #observatoire-ia, V2-10 PR-4). 5 décembre 2026 : section « Réseau d'apporteurs d'affaires », historique de connexion (PR 2954 et 2986). 28 décembre 2026 : section
// « Stagiaires en formation et espace client de leur employeur » (ancre #stagiaires-espace-client). 30 décembre 2026 : section
// « Personnes qui ont un accès à l'espace client de leur entreprise » (ancre #acces-espace-client). 1er janvier 2027 : section « Réseau d'apporteurs d'affaires », contrat reporté au CRM
// et deux usages de plus de l'historique de connexion (PR 5924). À mettre à jour à chaque révision de fond. Label affiché localisé ; `lastUpdatedIso` alimente <time dateTime>.
const LAST_UPDATED_ISO = "2027-01-01";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const p = getLegal(SLUG);
  const c = p[locale];
  const meta = await buildProductMetadata({
    locale,
    path: locale === "fr" ? p.pathFr : p.pathEn,
    title: c.metaSeo.title,
    description: c.metaSeo.description,
    alternates: { fr: p.pathFr, en: p.pathEn },
  });
  // Refonte 2027 : mêmes métadonnées (URL, titre, description inchangés) ; noindex seulement en aperçu admin.
  return (await pageNouvelle("legal", locale)) ? avecApercu("legal", meta) : meta;
}

export default async function PolitiqueConfidentialite({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const loc = locale as Locale;
  const isFr = loc === "fr";
  const p = getLegal(SLUG);
  const copy = p[loc];
  // Breadcrumb visuel + JSON-LD intégré (composant unique). L'item "Accueil"
  // est ajouté automatiquement par le composant.
  const breadcrumbItems = [{ href: isFr ? p.pathFr : p.pathEn, label: copy.title }];
  // Refonte 2027 : nouveau corps (serveur seulement), MÊMES données que l'ancien gabarit. L'ancien code suit, inchangé.
  if (await pageNouvelle("legal", locale)) {
    const { CorpsLegal2027 } = await import("../mentions-legales/_v2027/CorpsLegal");
    return (
      <CorpsLegal2027
        isFr={isFr}
        locale={loc}
        canonicalPath={isFr ? p.pathFr : p.pathEn}
        title={copy.title}
        {...(copy.titleEm !== undefined ? { titleEm: copy.titleEm } : {})}
        intro={copy.intro}
        sections={copy.sections}
        lastUpdated={isFr ? "1er janvier 2027" : "January 1, 2027"}
        lastUpdatedIso={LAST_UPDATED_ISO}
        relatedLinks={[
          { href: "/sous-processeurs", label: isFr ? "Sous-processeurs" : "Sub-processors" },
          {
            href: "/preferences-cookies",
            label: isFr ? "Préférences cookies" : "Cookie preferences",
          },
          { href: "/transparence", label: isFr ? "Transparence IA" : "AI transparency" },
          { href: "/contact", label: isFr ? "Contact" : "Contact" },
        ]}
      />
    );
  }
  return (
    <>
      <Container className="border-border border-b py-3">
        <Breadcrumbs items={breadcrumbItems} />
      </Container>
      <LegalPageTemplate
        isFr={isFr}
        locale={loc}
        canonicalPath={isFr ? p.pathFr : p.pathEn}
        title={copy.title}
        {...(copy.titleEm !== undefined ? { titleEm: copy.titleEm } : {})}
        intro={copy.intro}
        sections={copy.sections}
        lastUpdated={isFr ? "1er janvier 2027" : "January 1, 2027"}
        lastUpdatedIso={LAST_UPDATED_ISO}
        relatedLinks={[
          { href: "/sous-processeurs", label: isFr ? "Sous-processeurs" : "Sub-processors" },
          {
            href: "/preferences-cookies",
            label: isFr ? "Préférences cookies" : "Cookie preferences",
          },
          { href: "/transparence", label: isFr ? "Transparence IA" : "AI transparency" },
          { href: "/contact", label: isFr ? "Contact" : "Contact" },
        ]}
      />
    </>
  );
}
