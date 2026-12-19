import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { SEUIL_INDEXATION, type PassageVideo } from "@/content/ils-parlent-de-nous";
import { DESCRIPTION_HUB_2027, TITRE_HUB_2027 } from "./jsonld-2027";

const INDEXABLE: Metadata["robots"] = {
  index: true,
  follow: true,
  "max-snippet": -1,
  "max-image-preview": "large",
  "max-video-preview": -1,
};

/** Hub : UNE seule balise `robots` ; `noindex, nofollow` sous 3 passages réels, indexable à partir de 3. */
export async function metaHub2027(nbPassages: number): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: "/ils-parlent-de-nous",
    title: TITRE_HUB_2027,
    description: DESCRIPTION_HUB_2027,
    seulementFr: true,
  });
  return {
    ...meta,
    robots: nbPassages >= SEUIL_INDEXATION ? INDEXABLE : { index: false, follow: false },
  };
}

/** Fiche : titre ≤ 60 caractères (le titre du passage est raccourci si besoin). */
export async function metaFiche2027(p: PassageVideo): Promise<Metadata> {
  const suffixe = " · Ils parlent de nous · Axion-IA.com";
  const max = 60 - suffixe.length;
  const titre = p.titre.length > max ? `${p.titre.slice(0, max - 1).trimEnd()}…` : p.titre;
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/ils-parlent-de-nous/${p.slug ?? p.id}`,
    title: `${titre}${suffixe}`,
    description: p.resume.length > 155 ? `${p.resume.slice(0, 154).trimEnd()}…` : p.resume,
    seulementFr: true,
  });
  return { ...meta, robots: INDEXABLE };
}
