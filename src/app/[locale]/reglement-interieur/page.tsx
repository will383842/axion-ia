import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { LegalPageTemplate } from "@/components/sections/LegalPageTemplate";
import { Container } from "@/components/layout/Container";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { getLegal } from "@/content/legal";
import { REGLEMENT_INTERIEUR_VERSION } from "@/content/reglement-interieur-version";
import { buildProductMetadata } from "@/lib/seo";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { marqueLegale2027 } from "../mentions-legales/_v2027/meta-legal";

interface Props {
  params: Promise<{ locale: string }>;
}

const SLUG = "reglement-interieur" as const;
// Date de version VRAIE (dernier changement de contenu) — elle affichait
// « 6 mai 2026 » alors que le texte avait changé jusqu'au 30/09. Source unique,
// partagée avec le PDF remis au stagiaire, et gardée par une empreinte du texte :
// `src/content/reglement-interieur-version.ts`.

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
  return (await pageNouvelle("legal", locale)) ? avecApercu("legal", marqueLegale2027(meta)) : meta;
}

export default async function ReglementInterieur({ params }: Props) {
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
        lastUpdated={
          isFr ? REGLEMENT_INTERIEUR_VERSION.libelleFr : REGLEMENT_INTERIEUR_VERSION.libelleEn
        }
        lastUpdatedIso={REGLEMENT_INTERIEUR_VERSION.iso}
        relatedLinks={[
          {
            href: "/reclamations",
            label: isFr ? "Procédure de réclamation" : "Complaints procedure",
          },
          {
            href: "/conditions-generales",
            label: isFr ? "Conditions générales" : "Terms & conditions",
          },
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
        lastUpdated={
          isFr ? REGLEMENT_INTERIEUR_VERSION.libelleFr : REGLEMENT_INTERIEUR_VERSION.libelleEn
        }
        lastUpdatedIso={REGLEMENT_INTERIEUR_VERSION.iso}
        relatedLinks={[
          {
            href: "/reclamations",
            label: isFr ? "Procédure de réclamation" : "Complaints procedure",
          },
          {
            href: "/conditions-generales",
            label: isFr ? "Conditions générales" : "Terms & conditions",
          },
          { href: "/contact", label: isFr ? "Contact" : "Contact" },
        ]}
      />
    </>
  );
}
