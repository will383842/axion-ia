/**
 * JSON-LD v2027 des fiches « brique » et des deux pages d'index. Fabriques de `src/lib/seo.ts` ; l'`Organization`
 * n'est jamais redéclarée (référencée par `@id`). Fil d'Ariane et FAQ sont émis par `FilAriane` et `FaqMp`.
 */
import {
  buildCollectionPageJsonLd,
  buildHowToJsonLd,
  buildItemListJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
  SITE_URL,
} from "@/lib/seo";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { BRIQUES, CHEMIN_FONCTION, CHEMIN_HUB, DATE_MAJ_ISO, FONCTIONS } from "./contenu-2027";
import {
  CHEMIN_TECHNO,
  INDEX_FONCTIONS,
  INDEX_TECHNO,
  descriptionBrique,
  type FicheBrique,
} from "./contenu-briques-2027";

const SPEAKABLE = { selectors: ["#hero-heading", "[data-en-bref]"] } as const;
const url = (chemin: string): string => `${SITE_URL}/fr${chemin}`;

export const cheminBrique = (slug: string): string => `${CHEMIN_HUB}/${slug}`;

/** Graphe d'une brique : WebPage (speakable, `about` → Service), Service (catalogue des bénéfices), ItemList. */
export function grapheBrique(f: FicheBrique): Array<Record<string, unknown>> {
  const chemin = cheminBrique(f.slug);
  const idService = `${url(chemin)}#service`;
  const nom = f.title.replace(" · Axion-IA.com", "");
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: chemin,
      name: nom,
      description: descriptionBrique(f),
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
        description: descriptionBrique(f),
        serviceType: "AI implementation",
        areasServed: [{ type: "Country", name: "France" }],
        speakable: false,
      }),
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: nom,
        itemListElement: f.benefices.map((b) => ({
          "@type": "Offer",
          itemOffered: { "@type": "Service", name: b.titre, description: b.texte },
        })),
      },
    },
    // HowTo de l'ancienne page, gardé : les quatre étapes sont VISIBLES (section « Quatre étapes »), sans durée ni délai.
    buildHowToJsonLd({
      locale: "fr",
      path: chemin,
      name: `Comment se passe : ${nom}`,
      description: descriptionBrique(f),
      steps: f.etapes.map((e) => ({ name: e.titre, text: e.texte })),
    }),
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `Quatre étapes : ${nom}`,
      numberOfItems: f.etapes.length,
      itemListElement: f.etapes.map((e, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: e.titre,
        description: e.texte,
      })),
    },
  ];
}

/**
 * Graphe d'un index : CollectionPage (speakable) + ItemList des pages listées. Le FAQPage des DEUX index vient de
 * `FaqImp` (`Faq` du socle), depuis la liste affichée : l'ajouter ici en déclarerait deux sur la même page.
 */
export function grapheIndex(quel: "fonction" | "techno"): Array<Record<string, unknown>> {
  const fonction = quel === "fonction";
  const meta = fonction ? INDEX_FONCTIONS : INDEX_TECHNO;
  const chemin = fonction ? CHEMIN_FONCTION : CHEMIN_TECHNO;
  const elements = fonction
    ? FONCTIONS.map((f) => ({ nom: f.nom, href: `${CHEMIN_FONCTION}/${f.slug}` }))
    : BRIQUES.map((b) => ({ nom: b.nom, href: cheminBrique(b.slug) }));
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: chemin,
      name: meta.title.replace(" · Axion-IA.com", ""),
      description: meta.description,
      dateModified: DATE_MAJ_ISO,
      speakable: SPEAKABLE,
      breadcrumb: { "@id": `${url(chemin)}#breadcrumb` },
      extra: { author: { "@id": FOUNDER_PERSON_ID } },
    }),
    buildItemListJsonLd({
      locale: "fr",
      path: chemin,
      name: fonction
        ? "Fonctions de la mise en place de l’IA"
        : "Briques de la mise en place de l’IA",
      items: elements.map((e, i) => ({ position: i + 1, name: e.nom, url: url(e.href) })),
    }),
  ];
}
