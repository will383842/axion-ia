// REFONTE-478 : sur TOUTES les villes indexées, aucune page sans lien sortant, aucune ville orpheline.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href }: { href: string }) => href,
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { VILLES } from "@/content/villes";
import { VILLES_INDEXEES_SLUGS } from "@/content/villes/villes-indexees";
import {
  DISTANCE_MAX_COMMUNES_KM,
  LIENS_AVEC_COMPLEMENT,
  VilleCommunesProches,
} from "../VilleCommunesProches";

interface Lien {
  chemin: string;
  texte: string;
}
interface Page {
  slug: string;
  region: string;
  html: string;
  liens: Lien[];
  proches: Lien[];
  autres: Lien[];
}

const liensDe = (html: string): Lien[] =>
  [...html.matchAll(/<a [^>]*href="(\/implantations\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
    chemin: m[1]!,
    texte: m[2]!.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " "),
  }));
/** Ce qui se lit à l'écran (hors balises, attributs et JSON-LD). */
const ecran = (html: string) =>
  html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1]!) as { name: string; itemListElement: { url: string }[] },
  );

const pages: Page[] = [];
beforeAll(async () => {
  for (const slug of VILLES_INDEXEES_SLUGS) {
    const ville = VILLES.find((v) => v.slug === slug)!;
    const rendu = await VilleCommunesProches({ ville, isFr: true });
    const html = rendu ? renderToStaticMarkup(rendu) : "";
    // Les groupes sont les <ul> ; le second (ou le seul sans « Communes proches ») est celui de la région.
    const listes = [...html.matchAll(/<ul[\s\S]*?<\/ul>/g)].map((m) => liensDe(m[0]));
    const aDesProches = ecran(html).includes("Communes proches");
    pages.push({
      slug,
      region: ville.region,
      html,
      liens: liensDe(html),
      proches: aDesProches ? (listes[0] ?? []) : [],
      autres: listes[aDesProches ? 1 : 0] ?? [],
    });
  }
}, 60_000);

describe("VilleCommunesProches : maillage de toutes les villes indexées", () => {
  it("chaque page indexée garde au moins un lien vers une autre page de ville ou de région", () => {
    for (const p of pages) {
      expect(p.liens.length, p.slug).toBeGreaterThan(0);
      expect(
        p.liens.some((l) => l.chemin.endsWith(`/${p.slug}`)),
        p.slug,
      ).toBe(false);
    }
  });

  it("aucune ville indexée n'est orpheline : chacune reçoit un lien d'une autre ville indexée", () => {
    const recus = new Set(pages.flatMap((p) => p.liens.map((l) => l.chemin.split("/")[3])));
    expect(VILLES_INDEXEES_SLUGS.filter((s) => !recus.has(s))).toEqual([]);
  });

  it("la ville du siège n'ouvre jamais le groupe de la région et n'y est jamais seule", () => {
    const avecSiege = pages.filter((p) => p.autres.some((l) => l.chemin.endsWith("/grenoble")));
    expect(avecSiege.map((p) => p.slug)).toEqual(expect.arrayContaining(["annecy"]));
    for (const p of avecSiege) expect(p.autres[0]!.chemin, p.slug).not.toMatch(/\/grenoble$/);
  });

  it("le groupe de la région : villes indexées de la région, sans distance, jamais « proches »", () => {
    for (const p of pages) {
      for (const l of p.proches)
        expect(Number(/(\d+) km/.exec(l.texte)![1]), p.slug).toBeLessThanOrEqual(
          DISTANCE_MAX_COMMUNES_KM,
        );
      for (const l of p.autres) {
        const [, , region, slug] = l.chemin.split("/");
        expect(region, p.slug).toBe(p.region);
        expect(VILLES_INDEXEES_SLUGS, p.slug).toContain(slug);
        expect(l.texte, p.slug).not.toContain("km");
      }
      if (p.autres.length > 0) {
        expect(p.proches.length, p.slug).toBeLessThan(3);
        expect(p.proches.length + p.autres.length, p.slug).toBeLessThanOrEqual(
          LIENS_AVEC_COMPLEMENT,
        );
        expect(p.html, p.slug).toContain("Autres villes de la région");
      }
      if (p.proches.length === 0) expect(ecran(p.html), p.slug).not.toMatch(/proche|voisin/i);
    }
  });

  it("le JSON-LD ItemList liste les mêmes liens que l'écran, sous les mêmes titres", () => {
    for (const p of pages) {
      const listes = jsonLd(p.html);
      const urls = listes.flatMap((l) => l.itemListElement.map((i) => new URL(i.url).pathname));
      expect(urls, p.slug).toEqual(p.liens.map((l) => `/fr${l.chemin}`));
      expect(
        listes.map((l) => l.name.startsWith("Communes proches")),
        p.slug,
      ).toEqual(listes.map((_, i) => i === 0 && p.proches.length > 0));
    }
  });

  it("une région sans autre ville indexée : un seul lien, vers la page de la région", async () => {
    const porto = VILLES.find((v) => v.slug === "porto-vecchio")!;
    const html = renderToStaticMarkup(await VilleCommunesProches({ ville: porto, isFr: true }));
    expect(liensDe(html).map((l) => l.chemin)).toEqual(["/implantations/corse"]);
    expect(ecran(html)).not.toMatch(/proche|voisin/i);
  });

  it("plus de liens internes qu'avec la seule limite de 60 km (118 avant la REFONTE-478)", () => {
    expect(pages.reduce((n, p) => n + p.liens.length, 0)).toBeGreaterThan(118);
  });
});
