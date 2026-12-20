import type { Metadata } from "next";

/**
 * Pages légales v2027 : la marque du titre est « Axion-IA.com » (maquette 38, charte : « Axion-IA » seul est réservé au
 * corps des documents réglementaires). Seuls le SUFFIXE du `<title>` et le nom de marque des descriptions de balise sont
 * réécrits ; le texte juridique n'est pas touché.
 */
const SUFFIXE_COURT = / · Axion-IA$/;
const SUFFIXE_MARQUE = " · Axion-IA.com";

function titreCorrige(t: string): string {
  return SUFFIXE_COURT.test(t) ? t.replace(SUFFIXE_COURT, SUFFIXE_MARQUE) : t;
}

/** Les descriptions de balise (hors corps du document) nomment aussi la marque « Axion-IA.com ». */
function descriptionCorrigee(d: string): string {
  return d.replace(/Axion-IA(?!\.com|[\w-])/g, "Axion-IA.com");
}

export function marqueLegale2027(meta: Metadata): Metadata {
  const t = meta.title;
  const titre =
    typeof t === "string"
      ? titreCorrige(t)
      : t && typeof t === "object" && "absolute" in t && typeof t.absolute === "string"
        ? { ...t, absolute: titreCorrige(t.absolute) }
        : t;
  const desc = typeof meta.description === "string" ? descriptionCorrigee(meta.description) : null;
  return {
    ...meta,
    ...(desc !== null ? { description: desc } : {}),
    ...(titre !== undefined && titre !== null ? { title: titre } : {}),
    ...(meta.openGraph && typeof meta.openGraph.title === "string"
      ? {
          openGraph: {
            ...meta.openGraph,
            title: titreCorrige(meta.openGraph.title),
            ...(typeof meta.openGraph.description === "string"
              ? { description: descriptionCorrigee(meta.openGraph.description) }
              : {}),
          },
        }
      : {}),
    ...(meta.twitter && typeof meta.twitter.title === "string"
      ? {
          twitter: {
            ...meta.twitter,
            title: titreCorrige(meta.twitter.title),
            ...(typeof meta.twitter.description === "string"
              ? { description: descriptionCorrigee(meta.twitter.description) }
              : {}),
          },
        }
      : {}),
  };
}
