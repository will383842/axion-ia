/**
 * JSON-LD v2027 de « Mise en place de l'IA ». Fabriques existantes de `src/lib/seo.ts` ; l'`Organization` n'est jamais
 * redéclarée (référencée par `@id`). Le fil d'Ariane (BreadcrumbList) et la FAQ (FAQPage) sont émis par les
 * composants `FilAriane` et `Faq` du socle, depuis les mêmes listes que le texte visible.
 */
import {
  buildCollectionPageJsonLd,
  buildItemListJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
  SITE_URL,
} from "@/lib/seo";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { AUTOMATISATIONS } from "@/content/automatisations";
import {
  BRIQUES,
  CHEMIN_FONCTION,
  CHEMIN_HUB,
  DATE_MAJ_ISO,
  FONCTIONS,
  HUB,
  descriptionFonction,
  type FonctionV2027,
} from "./contenu-2027";

const SPEAKABLE = { selectors: ["#hero-heading", "[data-en-bref]"] } as const;
const url = (chemin: string): string => `${SITE_URL}/fr${chemin}`;

export const cheminFonction = (slug: string): string => `${CHEMIN_FONCTION}/${slug}`;

/** Graphe du hub : CollectionPage, Service (catalogue de 8 fonctions + 9 briques), ItemList. */
export function grapheHub(): Array<Record<string, unknown>> {
  const idService = `${url(CHEMIN_HUB)}#service`;
  const offres = [
    ...FONCTIONS.map((f) => ({ nom: f.nom, href: cheminFonction(f.slug) })),
    ...BRIQUES.map((b) => ({ nom: b.nom, href: `${CHEMIN_HUB}/${b.slug}` })),
  ];
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: CHEMIN_HUB,
      name: HUB.title.replace(" · Axion-IA.com", ""),
      description: HUB.description,
      dateModified: DATE_MAJ_ISO,
      speakable: SPEAKABLE,
      about: { "@id": idService },
      breadcrumb: { "@id": `${url(CHEMIN_HUB)}#breadcrumb` },
      extra: { author: { "@id": FOUNDER_PERSON_ID } },
    }),
    {
      ...buildServiceJsonLd({
        locale: "fr",
        path: CHEMIN_HUB,
        id: idService,
        name: "Mise en place de l’IA dans l’entreprise",
        description:
          "Mise en place de l’IA reliée à vos outils : service client, ventes, marketing, administratif, RH, données, métier, communication interne. Sur devis écrit.",
        serviceType: "AI implementation",
        areasServed: [{ type: "Country", name: "France" }],
        speakable: false,
      }),
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Mise en place de l’IA : fonctions et briques",
        itemListElement: offres.map((o) => ({
          "@type": "Offer",
          itemOffered: { "@type": "Service", name: o.nom, url: url(o.href) },
        })),
      },
    },
    buildItemListJsonLd({
      locale: "fr",
      path: CHEMIN_HUB,
      name: "Fonctions et briques de la mise en place de l’IA",
      items: offres.map((o, i) => ({ position: i + 1, name: o.nom, url: url(o.href) })),
    }),
  ];
}

/** Graphe d'une fonction : WebPage (speakable, `about` → Service), Service (catalogue des tuiles), ItemList. */
export function grapheFonction(f: FonctionV2027): Array<Record<string, unknown>> {
  const chemin = cheminFonction(f.slug);
  const idService = `${url(chemin)}#service`;
  const nom = f.title.replace(" · Axion-IA.com", "");
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: chemin,
      name: nom,
      description: descriptionFonction(f),
      dateModified: DATE_MAJ_ISO,
      speakable: SPEAKABLE,
      about: { "@id": idService },
      mainEntity: { "@id": idService },
      breadcrumb: { "@id": `${url(chemin)}#breadcrumb` },
      extra: { author: { "@id": FOUNDER_PERSON_ID } },
    }),
    {
      ...buildServiceJsonLd({
        locale: "fr",
        path: chemin,
        id: idService,
        name: nom,
        description: descriptionFonction(f),
        serviceType: "AI implementation",
        areasServed: [{ type: "Country", name: "France" }],
        speakable: false,
      }),
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: f.nom,
        itemListElement: f.tuiles.map((t) => ({
          "@type": "Offer",
          itemOffered: { "@type": "Service", name: t.titre, description: t.texte },
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `Automatisations : ${f.nom}`,
      numberOfItems: f.tuiles.length,
      itemListElement: f.tuiles.map((t, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: { "@type": "Service", name: t.titre, description: t.texte },
      })),
    },
  ];
}

/** Le catalogue partagé fixe l'ordre et le nombre d'automatisations de chaque fonction (comparé par test). */
export const NOMBRE_AUTOMATISATIONS = Object.fromEntries(
  AUTOMATISATIONS.map((a) => [a.slug, a.fr.items.length]),
) as Record<string, number>;
