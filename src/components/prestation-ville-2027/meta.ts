/**
 * Métadonnées d'une page prestation × ville v2027 : MÊMES URL, canonique et hreflang que l'ancienne page. Le statut
 * d'indexation est EXACTEMENT l'ancienne décision (contenu de la ville + porte de qualité, lue à l'exécution) : le plan
 * du site lit la même porte, donc une adresse annoncée au plan n'est jamais rendue en `noindex`.
 */
import type { Metadata } from "next";

import type { Ville } from "@/content/villes";
import {
  aVille,
  codeDepartement,
  NOMS_HOMONYMES,
  TITRE_MAX,
} from "@/content/villes/journee-ia-locale";
import { buildProductMetadata } from "@/lib/seo";

import { FAMILLES, avecVille, type FamillePrestation } from "./contenu";
import { ROBOTS_INDEXABLE } from "@/lib/seo/apercus-larges";

/** Ajoutée par le gabarit du site (`layout.tsx`) : elle compte dans la longueur du titre servi. */
const MARQUE = " · Axion-IA.com";

/**
 * Titre d'une page, sans la marque : la première accroche qui tient dans `TITRE_MAX` marque comprise, sinon le nom et la
 * ville seuls. Une précision entre parenthèses dans le nom d'une commune (« commune déléguée… ») n'y entre pas ; deux
 * communes du même nom se distinguent par leur département.
 */
export function titrePrestationVille(ville: Ville, famille: FamillePrestation): string {
  const f = FAMILLES[famille];
  const nom = NOMS_HOMONYMES.has(ville.nameFr)
    ? `${ville.nameFr} (${codeDepartement(ville)})`
    : ville.nameFr.replace(/\s*\([^)]*\)$/, "");
  const base = `${f.nom} ${aVille(nom)}`;
  const place = TITRE_MAX - MARQUE.length;
  return f.accroches.map((x) => `${base} : ${x}`).find((t) => t.length <= place) ?? base;
}

/** `ancien` = les métadonnées que l'ancienne page rend (robots = décision inchangée ; canonique et hreflang repris tels quels). */
export async function metaPrestationVille(
  ville: Ville,
  famille: FamillePrestation,
  ancien: Metadata,
): Promise<Metadata> {
  const f = FAMILLES[famille];
  const a = aVille(ville.nameFr);
  const chemin = `${f.cheminVille}/${ville.slug}`;
  const titre = titrePrestationVille(ville, famille);
  const meta = await buildProductMetadata({
    locale: "fr",
    path: chemin,
    title: titre,
    description: `${avecVille(f.enBref, a)} Prix sur devis écrit, après un premier échange gratuit.`,
    alternates: { fr: chemin },
  });
  // Nom de commune très long : le titre seul, comme sur les pages ville (`titreVille`).
  const marqueDeborde = titre.length + MARQUE.length > TITRE_MAX;
  const indexable =
    typeof ancien.robots === "object" && ancien.robots !== null && ancien.robots.index === true;
  return {
    ...meta,
    ...(marqueDeborde ? { title: { absolute: titre } } : {}),
    ...(ancien.alternates ? { alternates: ancien.alternates } : {}),
    robots: indexable ? ROBOTS_INDEXABLE : { index: false, follow: true },
  };
}
