/**
 * Audit galerie, lot 5 : rendu de la fiche 2027 (speakable qui vise du vrai contenu,
 * signature de la FAQ, dates comparées au jour).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { SITE_URL } from "@/lib/seo";
import { buildImageDetailGraph } from "@/server/image-bank/services/image-jsonld-graph.service";
import { CorpsFicheGalerie2027, type PropsFicheGalerie2027 } from "./CorpsFiche";

const SITE = SITE_URL;

function rendre(sur: Record<string, unknown> = {}) {
  return renderToStaticMarkup(
    <CorpsFicheGalerie2027
      {...({
        titre: "Atelier de formation",
        slug: "atelier",
        alt: "Alt",
        bref: "Une table de formation prête.",
        legende: "Une légende.",
        description: null,
        texteImage: null,
        src: "/a.webp",
        srcSet: undefined,
        sizes: undefined,
        avifPath: null,
        largeur: 1200,
        hauteur: 675,
        logo: false,
        reservee: false,
        credit: "© 2026 Axion-IA.com",
        attribution: "© 2026",
        licence: "CC BY 4.0",
        telechargerJpeg: "/j",
        telechargerWebp: "/w",
        details: [],
        sujets: [],
        etiquettes: [],
        publieLe: new Date("2026-11-10T09:00:00Z"),
        misAJourLe: new Date("2026-11-10T09:00:00Z"),
        auteur: { nom: "Axion IA SAS", href: null },
        rubrique: null,
        filRubrique: null,
        faq: [{ q: "Puis-je l’utiliser ?", r: "Oui." }],
        liens: [],
        voisines: [],
        graphe: [],
        ...sur,
      } as unknown as PropsFicheGalerie2027)}
    />,
  );
}

const auteurFaq = (html: string) => {
  const blocs = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  for (const b of blocs) {
    const j = JSON.parse(b[1]!) as Record<string, unknown>;
    const noeuds = (j["@graph"] as Record<string, unknown>[] | undefined) ?? [j];
    const faq = noeuds.find((n) => n["@type"] === "FAQPage");
    if (faq) return (faq.author as Record<string, string>)["@id"];
  }
  return undefined;
};

describe("speakable de la WebPage : chaque sélecteur trouve un élément rendu", () => {
  it("h1, [data-en-bref] et figcaption sont dans le HTML de la fiche 2027", () => {
    const html = rendre();
    const g = buildImageDetailGraph({
      image: {
        id: "i",
        slug: "atelier",
        filePath: "images/a.webp",
        width: 1,
        height: 1,
        publishedAt: null,
        updatedAt: null,
        createdAt: new Date(),
      } as never,
      translation: { slug: "atelier", title: "A", alt: "A" } as never,
      locale: "fr",
      cdnUrl: SITE,
      pageUrl: `${SITE}/fr/galerie/atelier`,
      breadcrumb: [],
    })["@graph"] as Array<Record<string, unknown>>;
    const sel = (g.find((n) => n["@type"] === "WebPage")!.speakable as { cssSelector: string[] })
      .cssSelector;
    expect(sel.length).toBeGreaterThan(0);
    for (const s of sel) {
      const motif = s.startsWith("[")
        ? new RegExp(`\\s${s.slice(1, -1)}[\\s=>]`)
        : new RegExp(`<${s}[\\s>]`);
      expect(html, s).toMatch(motif);
    }
  });
});

describe("FAQPage de la fiche : signature", () => {
  it("illustration signée « Axion IA SAS » : auteur = l'Organization", () => {
    expect(auteurFaq(rendre())).toBe(`${SITE}/#organization`);
  });
  it("portrait du fondateur : auteur = le fondateur", () => {
    expect(
      auteurFaq(rendre({ auteur: { nom: "Williams Jullin", href: "/fr/equipe/williams" } })),
    ).toBe(FOUNDER_PERSON_ID);
  });
});

describe("dates : comparées au jour", () => {
  it("même jour, heures différentes : « Mis à jour le » absent", () => {
    const html = rendre({ misAJourLe: new Date("2026-11-10T18:30:00Z") });
    expect(html).toContain("Publié le");
    expect(html).not.toContain("Mis à jour le");
  });
  it("jour différent : les deux dates", () => {
    expect(rendre({ misAJourLe: new Date("2026-11-12T09:00:00Z") })).toContain("Mis à jour le");
  });
});
