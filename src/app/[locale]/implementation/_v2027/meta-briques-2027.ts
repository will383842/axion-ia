import type { Metadata } from "next";
import { partageCarte } from "@/lib/images/cartes";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { getImplementation, type ImplementationSlug } from "@/content/implementation";
import {
  CHEMIN_TECHNO,
  INDEX_FONCTIONS,
  INDEX_TECHNO,
  ficheBriqueParSlug,
} from "./contenu-briques-2027";
import { CHEMIN_FONCTION } from "./contenu-2027";
import { cheminBrique } from "./jsonld-briques-2027";

/** Métadonnées d'une brique v2027 ; `{}` si le slug est inconnu. Adresses FR/EN lues dans le catalogue partagé. */
export async function metaBrique2027(slug: ImplementationSlug): Promise<Metadata> {
  const f = ficheBriqueParSlug(slug);
  if (!f) return {};
  const cat = getImplementation(slug);
  return buildProductMetadata({
    locale: "fr",
    path: cheminBrique(slug),
    // V3b : titre et description EXACTS de la page ancienne (le référencement ne bouge pas à l'allumage).
    title: cat.fr.metaSeo.title,
    description: cat.fr.metaSeo.description,
    alternates: { fr: cat.pathFr, en: cat.pathEn },
    ...partageCarte("implementation-ia", SITE_URL),
  });
}

/** Métadonnées d'un index (`par-fonction` ou `par-techno`). */
export async function metaIndex2027(quel: "fonction" | "techno"): Promise<Metadata> {
  const fonction = quel === "fonction";
  const m = fonction ? INDEX_FONCTIONS : INDEX_TECHNO;
  return buildProductMetadata({
    locale: "fr",
    path: fonction ? CHEMIN_FONCTION : CHEMIN_TECHNO,
    title: m.title,
    description: m.description,
    alternates: fonction
      ? { fr: CHEMIN_FONCTION, en: "/implementation/by-function" }
      : { fr: CHEMIN_TECHNO, en: "/implementation/by-technology" },
    ...partageCarte("implementation-ia", SITE_URL),
  });
}
