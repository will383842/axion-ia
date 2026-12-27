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

/**
 * Adresse de la source à la seconde voulue, ou `null` si la plateforme n'a pas d'horodatage connu. Notre page n'a pas
 * de lecteur : un `?t=` sur elle ne mènerait nulle part.
 */
export function lienHorodate(p: PassageVideo, secondes: number): string | null {
  if (p.idYoutube)
    return `https://www.youtube.com/watch?v=${encodeURIComponent(p.idYoutube)}&t=${secondes}s`;
  let u: URL;
  try {
    u = new URL(p.url);
  } catch {
    return null;
  }
  const hote = u.hostname.replace(/^(?:www|m)\./, "");
  if (hote === "youtube.com" || hote === "youtu.be") u.searchParams.set("t", `${secondes}s`);
  else if (hote === "dailymotion.com") u.searchParams.set("start", String(secondes));
  else if (hote === "vimeo.com") u.hash = `t=${secondes}s`;
  else return null;
  return u.toString();
}

/** Un `Clip` par moment clé, seulement si son adresse ouvre vraiment la source à cet instant. */
function clipsDe(p: PassageVideo) {
  if (secondesDe(p.duree) < 30) return [];
  return (p.momentsCles ?? []).flatMap((m) => {
    const url = lienHorodate(p, m.debut);
    return url
      ? [{ "@type": "Clip", name: m.titre, startOffset: m.debut, endOffset: m.fin, url }]
      : [];
  });
}

/** Identifiant du nœud principal d'une fiche : `#video`, ou `#episode` pour un podcast. */
const idMedia = (p: PassageVideo) =>
  `${p.slug ? urlFiche(p.slug) : p.url}#${p.type === "podcasts" ? "episode" : "video"}`;

/** Champs communs à la vidéo et à l'épisode : sans `Review`, sans `AggregateRating`. */
function mediaCommun(p: PassageVideo) {
  const clips = clipsDe(p);
  return {
    "@id": idMedia(p),
    name: p.titre,
    description: p.resume,
    ...(p.duree ? { duration: p.duree } : {}),
    inLanguage: "fr",
    url: p.slug ? urlFiche(p.slug) : p.url,
    sameAs: p.url,
    publisher: editeur(p),
    about: ORGANISATION,
    ...(clips.length ? { hasPart: clips } : {}),
  };
}

const transcriptionDe = (p: PassageVideo) =>
  p.transcription && p.transcriptionAutorisee ? { transcript: p.transcription } : {};

/** Vignette en adresse absolue (une vignette de notre site est saisie en `/…`). */
const vignetteAbsolue = (v: string) => new URL(v, SITE_URL).toString();

export function videoObject(p: PassageVideo) {
  return {
    "@type": "VideoObject",
    ...mediaCommun(p),
    ...(p.vignette ? { thumbnailUrl: [vignetteAbsolue(p.vignette)] } : {}),
    uploadDate: p.date,
    ...(p.idYoutube ? { embedUrl: `https://www.youtube-nocookie.com/embed/${p.idYoutube}` } : {}),
    ...transcriptionDe(p),
  };
}

/** `PodcastEpisode` : la transcription se range dans l'`AudioObject` associé (propriété absente de l'épisode). */
export function podcastEpisode(p: PassageVideo) {
  const transcription = transcriptionDe(p);
  return {
    "@type": "PodcastEpisode",
    ...mediaCommun(p),
    datePublished: p.date,
    ...(p.vignette ? { image: vignetteAbsolue(p.vignette) } : {}),
    partOfSeries: {
      "@type": "PodcastSeries",
      name: p.media,
      ...(p.urlMedia ? { url: p.urlMedia } : {}),
    },
    ...("transcript" in transcription
      ? { associatedMedia: { "@type": "AudioObject", name: p.titre, ...transcription } }
      : {}),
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
    about: ORGANISATION,
    mainEntity: { "@id": `${URL_HUB}#liste` },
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
              ? { "@id": idMedia(p) }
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

/** Fiche : WebPage (mainEntity → le média) + VideoObject, ou PodcastEpisode pour un podcast. Le fil d'Ariane est posé par le composant `FilAriane`. */
export function jsonLdFiche2027(p: PassageVideo) {
  const slug = p.slug ?? p.id;
  return [
    p.type === "podcasts" ? podcastEpisode(p) : videoObject(p),
    buildWebPageJsonLd({
      locale: "fr",
      path: `/ils-parlent-de-nous/${slug}`,
      name: p.titre,
      id: `${urlFiche(slug)}#page`,
      description: p.resume,
      isPartOf: { "@id": `${URL_HUB}#collectionpage` },
      about: ORGANISATION,
      mainEntity: { "@id": idMedia(p) },
    }),
  ];
}

export { URL_HUB, urlFiche };
