import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import {
  BAROMETRE_DESCRIPTION,
  BAROMETRE_PATH,
  barometreEstPublic,
} from "@/content/barometre-2027/donnees";

/** Title de la fiche SEO (« chiffres 2026 »), description et canonique actuels ; FR seul (hreflang fr + x-default). */
export const TITRE_BAROMETRE_2027 = "Baromètre IA TPE et PME : chiffres 2026 · Axion-IA.com";

export async function metaBarometre2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: BAROMETRE_PATH,
    title: TITRE_BAROMETRE_2027,
    description: BAROMETRE_DESCRIPTION,
    ogType: "article",
  });
  const frUrl = meta.alternates?.languages?.fr ?? `/fr${BAROMETRE_PATH}`;
  const base: Metadata = {
    ...meta,
    alternates: { ...meta.alternates, languages: { fr: frUrl, "x-default": frUrl } },
  };
  if (barometreEstPublic()) return base;
  return {
    ...base,
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  };
}
