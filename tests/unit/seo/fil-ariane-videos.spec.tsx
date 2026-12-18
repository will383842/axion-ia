// @vitest-environment node
/**
 * N7 — Vidéos : le fil est visible sur les 5 niveaux et ses libellés sont strictement
 * ceux du JSON-LD (une seule source : `filVideos`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FilAriane } from "@/components/videos/ListesVideos";
import { filVideos, type EntreeFilVideos } from "@/lib/videos/fil-ariane";
import { buildListeVideosJsonLd, buildVideoPageJsonLd } from "@/lib/seo/video-jsonld";

import type { VideoPubliee } from "@/server/videos/lecture";

const SITE = "https://axion-ia.com";

// Copie de la fabrique de src/lib/seo/__tests__/video-jsonld.spec.ts.
function uneVideo(over: Partial<VideoPubliee> = {}): VideoPubliee {
  const base = "/medias/videos/ma-video/v3";
  return {
    slug: "ma-video",
    version: 3,
    theme: "automatisation",
    titre: "Automatiser ses relances clients en quelques minutes",
    description:
      "Une description de la vidéo qui fait plus de quatre-vingts caractères pour être honnête.",
    resume: "r".repeat(400),
    aRetenir: ["a", "b", "c"],
    questions: [],
    chapitres: [
      { titre: "Pourquoi relancer", debutSecondes: 0 },
      { titre: "Automatiser sans perdre le ton", debutSecondes: 42 },
    ],
    fichiers: {
      video: { chemin: `${base}/video-1080p.mp4`, type: "video/mp4", octets: 1 },
      affiche169: { chemin: `${base}/affiche-16x9.avif`, type: "image/avif", octets: 1 },
      vignette43: { chemin: `${base}/vignette-4x3.avif`, type: "image/avif", octets: 1 },
      vignette11: { chemin: `${base}/vignette-1x1.avif`, type: "image/avif", octets: 1 },
      sousTitres: { chemin: `${base}/sous-titres.fr.vtt`, type: "text/vtt", octets: 1 },
    },
    transcription: null,
    dureeSecondes: 184,
    serie: null,
    lien: { type: "service", chemin: "/fr/implementation" },
    iaVoixGeneree: false,
    iaDoubleNumerique: false,
    williamsALImage: false,
    publieeLe: new Date("2026-11-02T09:00:00Z"),
    modifieeLe: new Date("2026-11-05T09:00:00Z"),
    ...over,
  };
}

const NIVEAUX: ReadonlyArray<[string, EntreeFilVideos]> = [
  ["galerie", { niveau: "galerie" }],
  ["thème", { niveau: "theme", slug: "ia-pme", libelle: "IA pour PME" }],
  ["besoin", { niveau: "besoin", slug: "gagner-du-temps", libelle: "Gagner du temps" }],
  ["série", { niveau: "serie", slug: "bases", libelle: "Les bases" }],
  ["vidéo", { niveau: "video", slug: "ma-video", titre: "Ma vidéo" }],
];

function libellesVisibles(html: string): string[] {
  return [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) =>
    m[1]!
      .replace(/<[^>]+>/g, "")
      .replace(/^›\s*/, "")
      .trim(),
  );
}

function libellesJsonLd(entree: EntreeFilVideos): string[] {
  const g = buildListeVideosJsonLd({
    siteUrl: SITE,
    chemin: "/fr/videos",
    titre: "t",
    description: "d",
    videos: [],
    fil: filVideos(entree),
  })["@graph"];
  const bl = g.find((n) => n["@type"] === "BreadcrumbList") as unknown as {
    itemListElement: { name: string }[];
  };
  return bl.itemListElement.map((i) => i.name);
}

describe("fil d'Ariane des vidéos", () => {
  it.each(NIVEAUX)("niveau %s : libellés visibles = libellés du JSON-LD", (_nom, entree) => {
    const html = renderToStaticMarkup(<FilAriane fil={filVideos(entree)} />);
    expect(libellesVisibles(html)).toEqual(libellesJsonLd(entree));
    expect(libellesVisibles(html)[0]).toBe("Accueil");
  });

  it("le dernier niveau n'est pas un lien et porte aria-current", () => {
    const html = renderToStaticMarkup(<FilAriane fil={filVideos(NIVEAUX[4]![1])} />);
    expect(html).toMatch(
      /aria-current="page"[^>]*>(<span aria-hidden="true">› <\/span>)?Ma vidéo</,
    );
  });

  it("une vidéo avec page de thème intercale le thème", () => {
    const fil = filVideos({
      niveau: "video",
      slug: "v",
      titre: "V",
      theme: { libelle: "Thème", href: "/videos/theme/t" },
    });
    expect(fil.map((n) => n.name)).toEqual(["Vidéos", "Thème", "V"]);
  });
});

describe("les 5 pages utilisent filVideos", () => {
  const pages = [
    "src/app/[locale]/videos/page.tsx",
    "src/app/[locale]/videos/theme/[theme]/page.tsx",
    "src/app/[locale]/videos/besoin/[besoin]/page.tsx",
    "src/app/[locale]/videos/serie/[serie]/page.tsx",
  ];
  it.each(pages)("%s : fil visible et JSON-LD", (p) => {
    const src = readFileSync(join(process.cwd(), p), "utf8");
    expect(src).toMatch(/filVideos\(/);
    expect(src).toMatch(/<FilAriane\b/);
  });

  it("la page vidéo affiche le fil et le JSON-LD le construit avec filVideos", () => {
    const comp = readFileSync(join(process.cwd(), "src/components/videos/PageVideo.tsx"), "utf8");
    expect(comp).toMatch(/<FilAriane\b/);
    const ld = readFileSync(join(process.cwd(), "src/lib/seo/video-jsonld.ts"), "utf8");
    expect(ld).toMatch(/filVideos\(/);
  });
});

describe("niveau vidéo : fil visible = JSON-LD de buildVideoPageJsonLd", () => {
  const video = uneVideo();

  function libellesJsonLdVideo(theme?: { libelle: string; href: string }): string[] {
    const g = buildVideoPageJsonLd(video, { siteUrl: SITE, theme })["@graph"] as unknown as {
      "@type": string;
      itemListElement?: { name: string }[];
    }[];
    return (g.find((n) => n["@type"] === "BreadcrumbList")?.itemListElement ?? []).map(
      (i) => i.name,
    );
  }

  it("sans thème : mêmes libellés des deux côtés", () => {
    const fil = filVideos({ niveau: "video", slug: video.slug, titre: video.titre });
    const html = renderToStaticMarkup(<FilAriane fil={fil} />);
    expect(libellesJsonLdVideo()).toEqual(libellesVisibles(html));
  });

  it("avec thème : le même `theme` passé aux deux garde les libellés alignés", () => {
    const theme = { libelle: "Thème", href: "/videos/theme/t" };
    const fil = filVideos({ niveau: "video", slug: video.slug, titre: video.titre, theme });
    const html = renderToStaticMarkup(<FilAriane fil={fil} />);
    expect(libellesJsonLdVideo(theme)).toEqual(libellesVisibles(html));
  });

  it("la page et PageVideo passent le thème de la même façon (aucun des deux, aujourd'hui)", () => {
    const page = readFileSync(
      join(process.cwd(), "src/app/[locale]/videos/[slug]/page.tsx"),
      "utf8",
    );
    const composant = readFileSync(
      join(process.cwd(), "src/components/videos/PageVideo.tsx"),
      "utf8",
    );
    const jsonLdAvecTheme = /buildVideoPageJsonLd\([^)]*theme/.test(page);
    const filAvecTheme = /niveau:\s*"video"[^)]*theme/.test(composant);
    expect(jsonLdAvecTheme).toBe(filAvecTheme);
  });
});
