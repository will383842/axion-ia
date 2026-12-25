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
  "Qui peut déposer un avis, comment chaque avis est relu, ce qui est publié, dans quel ordre et pendant combien de temps. Nos règles, en clair.";
export const TITRE_DEPOSER = "Déposer un avis client sur votre prestation · Axion-IA.com";
export const DESCRIPTION_DEPOSER =
  "Partagez votre retour d’expérience sur Axion-IA.com. Chaque avis est relu par notre équipe avant publication, qu’il soit positif ou critique.";

/** Longueurs maximales, suffixe de marque compris. */
export const TITRE_MAX = 60;
export const DESCRIPTION_MAX = 150;
const MARQUE = " · Axion-IA.com";

/**
 * Fin de texte à retirer après une coupe : ponctuation et mots-outils, jamais un sigle (« IA », « BTP », « PME »).
 * Un seul séparateur par tour : une longue suite de points ne ralentit pas la recherche.
 */
const FIN_EN_SUSPENS =
  /(?:[\s,;:.·«(-](?:[Àà]|[Dd]e|[Dd]u|[Dd]es|[Ee]t|[Ee]n|[Ll]e|[Ll]a|[Ll]es|[Uu]n|[Uu]ne)?)+$/u;

/** Coupe au dernier mot entier, points de suspension compris dans la limite. */
export function couper(texte: string, max: number): string {
  const t = texte.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const debut = t.slice(0, max - 1);
  const espace = debut.lastIndexOf(" ");
  const net = espace > max / 2 ? debut.slice(0, espace) : debut;
  // Ni ponctuation ni mot-outil en suspens (« grâce à… » devient « grâce… »).
  return `${net.replace(FIN_EN_SUSPENS, "")}…`;
}

/** Premier titre qui tient en 60 signes ; sinon le dernier, coupé, avec la marque. Les choix sont donnés SANS marque. */
export function titreAvecMarque(...choix: [string, ...string[]]): string {
  const place = TITRE_MAX - MARQUE.length;
  return `${choix.find((c) => c.length <= place) ?? couper(choix.at(-1)!, place)}${MARQUE}`;
}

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
  /** Faux = facette sous le seuil d'avis (ou avis éteints) : la page répond 404, jamais « index ». */
  ouverte: boolean;
}): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    seulementFr: true,
    path: opts.path,
    title: opts.title,
    description: couper(opts.description, DESCRIPTION_MAX),
  });
  return { ...meta, robots: opts.ouverte ? INDEXABLE : FERME };
}

export async function metaFiche2027(r: PublicReview): Promise<Metadata> {
  const auteur = reviewAuthorName(r);
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/avis/${r.slug}`,
    title: r.title
      ? titreAvecMarque(`${r.title} · avis de ${auteur}`, r.title)
      : titreAvecMarque(`Avis de ${auteur}`),
    description: couper(r.comment, DESCRIPTION_MAX),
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
