import {
  FORMATIONS_V2,
  getFormationV2,
  getFormationsV2ByCategorie,
  type FormationV2,
} from "@/content/formations/catalog-v2";
import { getFormationCourseModes } from "@/content/formations/catalog-v2-facts";
import {
  SITE_URL,
  buildCollectionPageJsonLd,
  buildCourseJsonLd,
  buildItemListJsonLd,
  buildServiceJsonLd,
  buildWebPageJsonLd,
} from "@/lib/seo";
import { DATE_MAJ_2027, HUB } from "./contenu-2027";
import { descriptionPublique, nomPublic, type FicheDonnees } from "./fiche-donnees";

/**
 * Zones lisibles à voix haute : le H1 des pages Formations porte `id="fm-h1"` (pas `hero-heading`), et le bloc
 * « En bref » est marqué `data-en-bref`. Passées explicitement : chaque sélecteur désigne un élément rendu (audit S9).
 */
const SELECTEURS_LUS = ["#fm-h1", "[data-en-bref]"] as const;

/**
 * Nœud `Course` d'une formation, le MÊME sur sa fiche, sur le hub et sur les listes (même `@id` `…#course`, mêmes
 * champs) : `provider` = `/#organization`. Aucun prix (« sur devis ») et aucune durée (décision du 16/12/2026 : la
 * page visible n'en donne pas, donc ni `offers` ni `courseWorkload`).
 */
export function coursFormation2027(f: FormationV2) {
  return buildCourseJsonLd({
    locale: "fr",
    path: `/formations/${f.slugFr}`,
    name: nomPublic(f),
    description: descriptionPublique(f),
    courseMode: [...getFormationCourseModes(f)],
    audienceType: "Équipes, dirigeants et collaborateurs opérationnels",
    about: "IA opérationnelle (ChatGPT, Claude, Gemini)",
  });
}

/**
 * JSON-LD du hub : CollectionPage (speakable), Service SANS Offer (« sur devis »), ItemList des formations, puis un
 * `Course` par formation générale (rebranché : l'ancienne page en émettait quatre, les mêmes).
 * Le fil d'Ariane et la FAQ portent leur propre JSON-LD (composants du socle).
 */
export function grapheHub2027(): Array<Record<string, unknown>> {
  const formations = FORMATIONS_V2.filter((f) => !f.seminaire);
  return [
    buildCollectionPageJsonLd({
      locale: "fr",
      path: "/formations",
      name: HUB.h1Texte,
      description: HUB.description,
      dateModified: DATE_MAJ_2027,
      speakable: { selectors: SELECTEURS_LUS },
      breadcrumb: { "@id": `${SITE_URL}/fr/formations#breadcrumb` },
    }),
    buildServiceJsonLd({
      locale: "fr",
      path: "/formations",
      name: "Formation IA en entreprise · Axion-IA.com",
      description: HUB.description,
      serviceType: "Formation IA en entreprise",
      areasServed: [{ type: "Country", name: "France" }],
      dateModified: DATE_MAJ_2027,
    }),
    buildItemListJsonLd({
      locale: "fr",
      path: "/formations",
      name: "Formations IA Axion-IA.com",
      items: formations.map((f, i) => ({
        position: i + 1,
        name: nomPublic(f),
        url: `${SITE_URL}/fr/formations/${f.slugFr}`,
      })),
    }),
    ...getFormationsV2ByCategorie("generale").map(coursFormation2027),
  ] as Array<Record<string, unknown>>;
}

/**
 * JSON-LD d'une fiche : WebPage (mainEntity → Course), Course + CourseInstance et Service (rebranché, sans Offer),
 * sans prix, sans durée, sans HowTo.
 */
export function grapheFiche2027(d: FicheDonnees): Array<Record<string, unknown>> {
  const f = getFormationV2(d.slug);
  if (!f) return [];
  const path = `/formations/${d.slug}`;
  const course = coursFormation2027(f);
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path,
      name: d.h1Texte,
      description: d.metaDescription,
      dateModified: DATE_MAJ_2027,
      speakable: { selectors: SELECTEURS_LUS },
      mainEntity: { "@id": `${SITE_URL}/fr${path}#course` },
      breadcrumb: { "@id": `${SITE_URL}/fr${path}#breadcrumb` },
    }),
    { ...course, teaches: d.objectifs.slice(0, 4) },
    buildServiceJsonLd({
      locale: "fr",
      path,
      id: `${SITE_URL}/fr${path}#service`,
      name: `${nomPublic(f)} · Axion-IA.com`,
      description: d.metaDescription,
      serviceType: "Formation IA en entreprise",
      areasServed: [{ type: "Country", name: "France" }],
      dateModified: DATE_MAJ_2027,
      providerId: `${SITE_URL}/#organization`,
      mainEntityOfPageId: `${SITE_URL}/fr${path}#webpage`,
    }),
  ] as Array<Record<string, unknown>>;
}
