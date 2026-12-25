/**
 * Données structurées de la salle de presse et du kit média v2027 (FICHE-SEO, jury SEO du 16/12) :
 * - salle de presse : CollectionPage (about → Organization par `@id`, speakable, `mentions` → fiche du fondateur par `@id`,
 *   `hasPart` = un NewsArticle par communiqué RÉEL), puis le `Person` du porte-parole (rebranché : l'ancienne page
 *   l'émettait, et `mentions` pointait un nœud absent). Aucune Organization recopiée, aucun FAQPage.
 * - kit média : WebPage + ContactPage et ImageObject du logo (sans `license` : le logo est exclu de la licence CC BY).
 * Le BreadcrumbList vient de `FilAriane`.
 */
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { SITE_URL, buildPersonJsonLd, buildWebPageJsonLd } from "@/lib/seo";

import {
  CHEMIN,
  CHEMIN_KIT,
  DATE_MAJ_ISO,
  DESCRIPTION_META,
  DESCRIPTION_META_KIT,
  LOGOS,
  TITRE_META,
  TITRE_META_KIT,
} from "./contenu-2027";

export interface CommuniqueCarte {
  slug: string;
  publishedAt: string;
  title: string;
  dek: string;
  pdfUrl: string | null;
}

export function jsonLdPresse2027(communiques: ReadonlyArray<CommuniqueCarte>) {
  const dernier = communiques
    .map((c) => c.publishedAt)
    .sort()
    .at(-1);
  return buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN,
    type: "CollectionPage",
    name: TITRE_META,
    description: DESCRIPTION_META,
    dateModified: dernier ?? DATE_MAJ_ISO,
    breadcrumb: { "@id": `${SITE_URL}/fr${CHEMIN}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]", "#press-pitch"] },
    about: { "@id": `${SITE_URL}/#organization` },
    mentions: { "@id": FOUNDER_PERSON_ID },
    hasPart: communiques.map((c) => ({
      "@type": "NewsArticle",
      "@id": `${SITE_URL}/fr${CHEMIN}/${c.slug}`,
      headline: c.title,
      datePublished: c.publishedAt,
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    })),
  });
}

/** `Person` du fondateur, porte-parole visible de la salle de presse : le nœud que `mentions` cite par `@id`. */
export function jsonLdPorteParole2027() {
  return buildPersonJsonLd({ locale: "fr" });
}

export function jsonLdKit2027() {
  const page = buildWebPageJsonLd({
    locale: "fr",
    path: CHEMIN_KIT,
    type: "ContactPage",
    name: TITRE_META_KIT,
    description: DESCRIPTION_META_KIT,
    dateModified: DATE_MAJ_ISO,
    breadcrumb: { "@id": `${SITE_URL}/fr${CHEMIN_KIT}#breadcrumb` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
    about: { "@id": `${SITE_URL}/#organization` },
  });
  const logo = {
    "@type": "ImageObject",
    "@id": `${SITE_URL}/fr${CHEMIN_KIT}#logo`,
    contentUrl: `${SITE_URL}${LOGOS[0]!.fichier}`,
    name: "Logo Axion-IA.com",
    creditText: "© Axion-IA.com",
    creator: { "@id": `${SITE_URL}/#organization` },
  };
  return [page, logo] as const;
}
