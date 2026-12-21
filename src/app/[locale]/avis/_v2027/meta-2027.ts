import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { reviewAuthorName } from "@/lib/reviews/display";
import type { PublicReview } from "@/server/reviews/queries";

const INDEXABLE: Metadata["robots"] = {
  index: true,
  follow: true,
  "max-snippet": -1,
  "max-image-preview": "large",
  "max-video-preview": -1,
};
const FERME: Metadata["robots"] = { index: false, follow: false };

export const TITRE_HUB = "Avis clients Axion-IA.com · Retours d’expérience";
export const DESCRIPTION_HUB =
  "Les avis des clients d’Axion-IA.com : retours d’expérience relus avant publication, positifs comme négatifs, du plus récent au plus ancien.";
export const TITRE_CHARTE = "Comment nous contrôlons les avis · Axion-IA.com";
export const DESCRIPTION_CHARTE =
  "Qui peut déposer un avis, comment chaque avis est relu, ce qui est publié, dans quel ordre et pendant combien de temps. Les règles d’Axion-IA.com, en clair.";
export const TITRE_DEPOSER = "Déposer un avis client · Axion-IA.com";
export const DESCRIPTION_DEPOSER =
  "Partagez votre retour d’expérience sur Axion-IA.com. Chaque avis est relu par notre équipe avant publication, qu’il soit positif ou critique.";

/** Hub : les combinaisons de filtres sont noindex (anti-piège d'exploration), canonique vers /avis. */
export async function metaHub2027(filtreActif: boolean): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: "/avis",
    title: TITRE_HUB,
    description: DESCRIPTION_HUB,
    seulementFr: true,
  });
  return { ...meta, robots: filtreActif ? { index: false, follow: true } : INDEXABLE };
}

export async function metaFacette2027(opts: {
  path: string;
  title: string;
  description: string;
}): Promise<Metadata> {
  const meta = await buildProductMetadata({ locale: "fr", seulementFr: true, ...opts });
  return { ...meta, robots: INDEXABLE };
}

export async function metaFiche2027(r: PublicReview): Promise<Metadata> {
  const auteur = reviewAuthorName(r);
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/avis/${r.slug}`,
    title: r.title
      ? `${r.title} · avis de ${auteur} · Axion-IA.com`
      : `Avis de ${auteur} · Axion-IA.com`,
    description: r.comment.length > 155 ? `${r.comment.slice(0, 154).trimEnd()}…` : r.comment,
    seulementFr: true,
  });
  return { ...meta, robots: INDEXABLE };
}

export async function metaStatique2027(
  path: string,
  title: string,
  description: string,
): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path,
    title,
    description,
    seulementFr: true,
  });
  return { ...meta, robots: INDEXABLE };
}

/**
 * Pages à jeton : jamais indexées, jamais suivies, et AUCUN en-tête Referer sortant (le jeton est dans
 * l'adresse : un lien ou une image externe le recopierait). La mesure d'audience les ignore déjà
 * (`routes-privees.ts`).
 */
export const META_PAGE_A_JETON = (titre: string): Metadata => ({
  // `absolute` : le titre porte déjà « · Axion-IA.com », le gabarit ne le répète pas.
  title: { absolute: titre },
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
});

export { FERME };
