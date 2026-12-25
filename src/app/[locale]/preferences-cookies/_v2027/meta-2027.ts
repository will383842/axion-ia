/**
 * Métadonnées de `/fr/preferences-cookies` v2027 : même URL, mêmes hreflang que l'ancienne page
 * (`/preferences-cookies` ↔ `/cookie-preferences`). Titre ABSOLU : la marque est déjà dans le titre.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN, DESCRIPTION_META, TITRE_META } from "./contenu-2027";

export async function metaPreferencesCookies2027(): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN, en: "/cookie-preferences" },
  });
  // Page de réglage, sans contenu à indexer : `noindex, follow` (audit GEO du 22/12/2026, § 3.7).
  return { ...meta, title: { absolute: TITRE_META }, robots: { index: false, follow: true } };
}
