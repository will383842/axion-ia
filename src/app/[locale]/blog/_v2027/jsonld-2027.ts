import { buildBreadcrumbJsonLd, buildCollectionPageJsonLd, SITE_URL } from "@/lib/seo";
import { hrefArticle, type CarteArticle2027 } from "./commun";

/** ItemList = EXACTEMENT les articles visibles de la page, dans l'ordre d'affichage (positions 1..N). */
export function itemListBlog2027(
  chemin: string,
  nom: string,
  articles: ReadonlyArray<CarteArticle2027>,
  decalage = 0,
): Record<string, unknown> {
  return {
    "@type": "ItemList",
    "@id": `${SITE_URL}/fr${chemin}#itemlist`,
    name: nom,
    inLanguage: "fr",
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    numberOfItems: articles.length,
    itemListElement: articles.map((a, i) => ({
      "@type": "ListItem",
      position: decalage + i + 1,
      url: `${SITE_URL}${hrefArticle(a)}`,
      name: a.titre,
    })),
  };
}

/** Réunit deux valeurs JSON-LD d'une même propriété, sans doublon. */
function reunir(a: unknown, b: unknown): unknown {
  const vus = new Set<string>();
  const liste = [a, b].flat().filter((x) => {
    const cle = JSON.stringify(x);
    if (x === undefined || x === null || vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
  return liste.length === 1 ? liste[0] : liste;
}

/**
 * Ajoute au graphe de la page les nœuds d'un gabarit (contrat de `gabarits/types.ts`). Un nœud qui
 * porte l'`@id` d'un nœud présent est un fragment : il y est fusionné, ses valeurs s'ajoutent aux
 * siennes. Un article ou un fil d'Ariane sans nœud à compléter est ignoré : jamais un second.
 */
export function fusionnerJsonLd2027(
  graphe: ReadonlyArray<Record<string, unknown>>,
  enPlus: ReadonlyArray<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  const sortie = graphe.map((n) => ({ ...n }));
  for (const { "@context": _contexte, ...noeud } of enPlus) {
    const cible = noeud["@id"] ? sortie.find((n) => n["@id"] === noeud["@id"]) : undefined;
    if (cible) {
      for (const [cle, valeur] of Object.entries(noeud)) {
        if (cle === "@id" || cle === "@type") continue;
        cible[cle] = cible[cle] === undefined ? valeur : reunir(cible[cle], valeur);
      }
    } else if (!UNIQUES.has(String(noeud["@type"]))) {
      sortie.push(noeud);
    }
  }
  return sortie;
}
const UNIQUES = new Set(["BlogPosting", "BreadcrumbList", "FAQPage"]);

/** CollectionPage d'un hub : `abstract` = « En bref » visible, `speakable` sur ce paragraphe. */
export function collectionBlog2027(opts: {
  chemin: string;
  nom: string;
  bref: string;
  majLe: string | null;
}): Record<string, unknown> {
  return buildCollectionPageJsonLd({
    locale: "fr",
    path: opts.chemin,
    name: opts.nom,
    abstract: opts.bref,
    ...(opts.majLe ? { dateModified: opts.majLe } : {}),
    speakable: { selectors: ["#axion-direct-answer"] },
    mainEntity: { "@id": `${SITE_URL}/fr${opts.chemin}#itemlist` },
    breadcrumb: { "@id": `${SITE_URL}/fr${opts.chemin}#breadcrumb` },
  }) as Record<string, unknown>;
}

export { buildBreadcrumbJsonLd };
