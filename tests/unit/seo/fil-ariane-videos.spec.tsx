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
import { buildListeVideosJsonLd } from "@/lib/seo/video-jsonld";

const SITE = "https://axion-ia.com";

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
