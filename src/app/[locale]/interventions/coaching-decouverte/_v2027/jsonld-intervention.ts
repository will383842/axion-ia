import { SITE_URL, buildHowToJsonLd, buildItemListJsonLd, buildWebPageJsonLd } from "@/lib/seo";
import type { ConfigIntervention } from "./config-intervention";
import { DATE_MAJ_INTERVENTIONS_ISO } from "./comparer";

/**
 * JSON-LD d'une intervention : WebPage (speakable) seulement. Aucun Service : la page de référence `/fr/un-a-un` est
 * la seule à émettre le Service de coaching (V2-08, test coaching-page-unique). Le fil d'Ariane et la FAQ portent
 * leur propre JSON-LD (composants du socle).
 * V3b : ItemList des formats et HowTo du déroulé, SEULEMENT quand la liste ou les
 * étapes sont visibles dans le bloc de la page. Aucun ImageObject : la page n'affiche pas ces photos.
 */
export function grapheIntervention2027(c: ConfigIntervention): Array<Record<string, unknown>> {
  const bloc = c.bloc;
  const liste =
    bloc?.genre === "formats"
      ? buildItemListJsonLd({
          locale: "fr",
          path: c.chemin,
          name: c.h1Texte,
          items: bloc.tuiles.map((t, i) => ({
            position: i + 1,
            name: t.titre,
            url: `${SITE_URL}${t.href}`,
            description: t.texte,
          })),
        })
      : null;
  const howTo =
    bloc?.genre === "deroule"
      ? buildHowToJsonLd({
          locale: "fr",
          path: c.chemin,
          name: c.h1Texte,
          description: c.description,
          steps: bloc.etapes.map((e) => ({ name: e.titre, text: e.texte ?? e.titre })),
        })
      : null;
  return [
    buildWebPageJsonLd({
      locale: "fr",
      path: c.chemin,
      name: c.h1Texte,
      description: c.description,
      dateModified: DATE_MAJ_INTERVENTIONS_ISO,
      speakable: { selectors: ["h1", "[data-en-bref]"] },
      breadcrumb: { "@id": `${SITE_URL}/fr${c.chemin}#breadcrumb` },
    }),
    ...(liste ? [liste] : []),
    ...(howTo ? [howTo] : []),
  ] as Array<Record<string, unknown>>;
}
