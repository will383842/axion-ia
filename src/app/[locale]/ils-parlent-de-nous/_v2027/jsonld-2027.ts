import { SITE_URL } from "@/lib/site-url";
import { buildCollectionPageJsonLd, buildWebPageJsonLd } from "@/lib/seo";
import type { Passage, PassageVideo } from "@/content/ils-parlent-de-nous";

export const TITRE_HUB_2027 = "Ils parlent de nous : presse, vidéos, podcasts · Axion-IA.com";
export const DESCRIPTION_HUB_2027 =
  "Articles, vidéos et podcasts qui parlent d’Axion-IA.com : chaque passage est daté, signé et relié à sa source, avec notre résumé.";

const URL_HUB = `${SITE_URL}/fr/ils-parlent-de-nous`;
const ORGANISATION = { "@id": `${SITE_URL}/#organization` };

const urlFiche = (slug: string) => `${URL_HUB}/${slug}`;
const ancre = (p: Passage) => `${URL_HUB}#${p.id}`;

function editeur(p: Passage) {
  return { "@type": "Organization", name: p.media, ...(p.urlMedia ? { url: p.urlMedia } : {}) };
}

/** Durée ISO 8601 → secondes (0 si absente ou illisible). */
export function secondesDe(duree?: string): number {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duree ?? "");
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/** `VideoObject` d'une fiche : sans `Review`, sans `AggregateRating`. */
export function videoObject(p: PassageVideo) {
  const url = p.slug ? urlFiche(p.slug) : p.url;
  const clips =
    secondesDe(p.duree) >= 30
      ? (p.momentsCles ?? []).map((m) => ({
          "@type": "Clip",
          name: m.titre,
          startOffset: m.debut,
          endOffset: m.fin,
          url: `${url}?t=${m.debut}`,
        }))
      : [];
  return {
    "@type": "VideoObject",
    "@id": `${url}#video`,
    name: p.titre,
    description: p.resume,
    ...(p.vignette ? { thumbnailUrl: [p.vignette] } : {}),
    uploadDate: p.date,
    ...(p.duree ? { duration: p.duree } : {}),
    inLanguage: "fr",
    ...(p.idYoutube ? { embedUrl: `https://www.youtube-nocookie.com/embed/${p.idYoutube}` } : {}),
    ...(p.transcription && p.transcriptionAutorisee ? { transcript: p.transcription } : {}),
    url,
    sameAs: p.url,
    publisher: editeur(p),
    about: ORGANISATION,
    ...(clips.length ? { hasPart: clips } : {}),
  };
}

/** Hub : CollectionPage + ItemList (+ `subjectOf` de l'organisation, jamais un passage sponsorisé). */
export function jsonLdHub2027(passages: readonly Passage[]) {
  const dates = passages.map((p) => p.date).sort();
  const article = (p: Passage) => ({
    "@type": "CreativeWork",
    "@id": p.url,
    name: p.titre,
    url: p.url,
  });
  const page = buildCollectionPageJsonLd({
    locale: "fr",
    path: "/ils-parlent-de-nous",
    name: "Ils parlent de nous · Axion-IA.com",
    description: DESCRIPTION_HUB_2027,
    ...(dates.length
      ? { datePublished: dates[0] as string, dateModified: dates[dates.length - 1] as string }
      : {}),
  });
  return [
    page,
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": `${URL_HUB}#liste`,
      name: "Passages qui parlent d’Axion-IA.com",
      numberOfItems: passages.length,
      itemListOrder: "https://schema.org/ItemListUnordered",
      itemListElement: passages.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: ancre(p),
        name: p.titre,
        item:
          p.type === "videos" || p.type === "podcasts"
            ? p.slug
              ? { "@id": `${urlFiche(p.slug)}#video` }
              : article(p)
            : article(p),
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      subjectOf: passages
        .filter((p) => !p.sponsorise && (p.type === "presse" || p.type === "sites"))
        .map((p) => ({
          "@type": "NewsArticle",
          headline: p.titre,
          url: p.url,
          datePublished: p.date,
          ...(p.auteur ? { author: { "@type": "Person", name: p.auteur } } : {}),
          publisher: editeur(p),
        })),
    },
  ];
}

/** Fiche : WebPage (mainEntity → la vidéo) + VideoObject. Le fil d'Ariane est posé par le composant `FilAriane`. */
export function jsonLdFiche2027(p: PassageVideo) {
  const slug = p.slug ?? p.id;
  return [
    videoObject(p),
    buildWebPageJsonLd({
      locale: "fr",
      path: `/ils-parlent-de-nous/${slug}`,
      name: p.titre,
      id: `${urlFiche(slug)}#page`,
      description: p.resume,
    }),
  ];
}

export { URL_HUB, urlFiche };
