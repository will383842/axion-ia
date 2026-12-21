import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";
import type { ConfigIntervention } from "./config-intervention";
import { DATE_MAJ_INTERVENTIONS_ISO } from "./comparer";

/**
 * JSON-LD d'une intervention : WebPage (speakable) seulement. Aucun Service : la page de référence `/fr/un-a-un` est
 * la seule à émettre le Service de coaching (V2-08, test coaching-page-unique). Le fil d'Ariane et la FAQ portent
 * leur propre JSON-LD (composants du socle).
 */
export function grapheIntervention2027(c: ConfigIntervention): Array<Record<string, unknown>> {
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: c.chemin,
      name: c.h1Texte,
      description: c.description,
      dateModified: DATE_MAJ_INTERVENTIONS_ISO,
      speakable: true,
      breadcrumb: { "@id": `${SITE_URL}/fr${c.chemin}#breadcrumb` },
    }),
  ] as Array<Record<string, unknown>>;
}
