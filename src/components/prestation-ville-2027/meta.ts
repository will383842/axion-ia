/**
 * Métadonnées d'une page prestation × ville v2027 : MÊMES URL, canonique et hreflang que l'ancienne page. Le statut
 * d'indexation est EXACTEMENT l'ancienne décision (contenu de la ville + porte de qualité, lue à l'exécution) : le plan
 * du site lit la même porte, donc une adresse annoncée au plan n'est jamais rendue en `noindex`.
 */
import type { Metadata } from "next";

import type { Ville } from "@/content/villes";
import { aVille } from "@/content/villes/journee-ia-locale";
import { buildProductMetadata } from "@/lib/seo";

import { FAMILLES, avecVille, type FamillePrestation } from "./contenu";

/** `ancien` = les métadonnées que l'ancienne page rend (robots = décision inchangée ; canonique et hreflang repris tels quels). */
export async function metaPrestationVille(
  ville: Ville,
  famille: FamillePrestation,
  ancien: Metadata,
): Promise<Metadata> {
  const f = FAMILLES[famille];
  const a = aVille(ville.nameFr);
  const chemin = `${f.cheminVille}/${ville.slug}`;
  const meta = await buildProductMetadata({
    locale: "fr",
    path: chemin,
    title: `${f.nom} ${a} : ${f.accroche}`,
    description: `${avecVille(f.enBref, a)} Prix sur devis écrit, après un premier échange gratuit.`,
    alternates: { fr: chemin },
  });
  const indexable =
    typeof ancien.robots === "object" && ancien.robots !== null && ancien.robots.index === true;
  return {
    ...meta,
    ...(ancien.alternates ? { alternates: ancien.alternates } : {}),
    robots: { index: indexable, follow: true },
  };
}
