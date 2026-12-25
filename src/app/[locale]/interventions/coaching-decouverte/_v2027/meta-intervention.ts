import type { Metadata } from "next";
import { buildProductMetadata } from "@/lib/seo";
import { metadataCanoniqueVersCoaching } from "@/lib/seo/coaching-canonical";
import type { ConfigIntervention } from "./config-intervention";

/**
 * Métadonnées d'une intervention v2027. L'aperçu (noindex) est posé par `avecApercu` dans `page.tsx`.
 * Un doublon de `/fr/un-a-un` en déclare la page de référence comme canonique (comme l'ancienne page, V2-08).
 */
export async function metaIntervention2027(c: ConfigIntervention): Promise<Metadata> {
  const meta = await buildProductMetadata({
    locale: "fr",
    path: c.chemin,
    title: c.titreMeta,
    description: c.description,
    seulementFr: true,
  });
  return c.doublonDeUnAUn ? metadataCanoniqueVersCoaching(meta, "fr") : meta;
}
