import { SITE_URL, buildServiceJsonLd, buildWebPageJsonLd } from "@/lib/seo";
import type { ConfigIntervention } from "./config-intervention";
import { DATE_MAJ_INTERVENTIONS_ISO } from "./comparer";

/**
 * JSON-LD d'une intervention : WebPage (speakable) + Service SANS Offer (« sur devis », `provider` = organisation,
 * `areaServed` France). Le fil d'Ariane et la FAQ portent leur propre JSON-LD (composants du socle).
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
    buildServiceJsonLd({
      locale: "fr",
      path: c.chemin,
      name: c.nomService,
      description: c.description,
      serviceType: "AI coaching",
      areasServed: [{ type: "Country", name: "France" }],
      dateModified: DATE_MAJ_INTERVENTIONS_ISO,
    }),
  ] as Array<Record<string, unknown>>;
}
