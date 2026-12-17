import type { Metadata } from "next";
import { AUTOMATISATIONS } from "@/content/automatisations";
import { partageCarte } from "@/lib/images/cartes";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { descriptionFonction, fonctionParSlug, HUB, CHEMIN_HUB } from "./contenu-2027";
import { cheminFonction } from "./jsonld-2027";

/** Métadonnées du hub v2027 (title et description de la FICHE-SEO). Même carte de partage que l'ancienne page. */
export async function metaHub2027(): Promise<Metadata> {
  return buildProductMetadata({
    locale: "fr",
    path: CHEMIN_HUB,
    title: HUB.title,
    description: HUB.description,
    ...partageCarte("implementation-ia", SITE_URL),
  });
}

/** Métadonnées d'une fonction v2027 ; `{}` si le slug est inconnu (la page rend alors 404 comme avant). */
export async function metaFonction2027(slug: string): Promise<Metadata> {
  const f = fonctionParSlug(slug);
  const cat = AUTOMATISATIONS.find((a) => a.slug === slug);
  if (!f || !cat) return {};
  return buildProductMetadata({
    locale: "fr",
    path: cheminFonction(slug),
    title: f.title,
    description: descriptionFonction(f),
    alternates: { fr: cat.pathFr, en: cat.pathEn },
  });
}
