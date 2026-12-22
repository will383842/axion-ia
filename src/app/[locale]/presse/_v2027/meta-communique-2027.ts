/**
 * Métadonnées de `/fr/presse/[slug]` v2027 : même URL, mêmes hreflang que l'ancienne page (`/presse/x` ↔ `/press/x`),
 * titre (60 caractères au plus) et description de la FICHE-SEO. Titre ABSOLU : la marque est dans le texte de la page.
 */
import type { Metadata } from "next";

import { communiqueIndexable } from "@/server/press/indexabilite";
import { buildProductMetadata } from "@/lib/seo";
import type { PressReleaseFull } from "@/server/press/queries";

import { communiqueRetire, descriptionMeta, titreMeta } from "./communique-2027";

export async function metaCommunique2027(release: PressReleaseFull): Promise<Metadata> {
  const titre = titreMeta(release.title);
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/presse/${release.slug}`,
    title: titre,
    description: descriptionMeta(release.dek),
    alternates: { fr: `/presse/${release.slug}`, en: `/press/${release.slug}` },
  });
  const base = { ...meta, title: { absolute: titre } };
  // Anti-doorway (règle gardée) ; un communiqué retiré n'est jamais indexé.
  if (communiqueRetire(release) || !communiqueIndexable(release)) {
    return {
      ...base,
      robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
    };
  }
  return base;
}
