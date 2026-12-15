import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { OG_BLOG_RAPATRIE } from "../../../content/og-blog-manifest";
import { redirectionsAnciensVisuels, titreDepuisSlug } from "../anciens-visuels";

const regles = redirectionsAnciensVisuels();

describe("anciens visuels → cartes /api/og", () => {
  it("couvre chaque image du manifeste du blog + les pages + le Tour", () => {
    for (const chemin of Object.values(OG_BLOG_RAPATRIE)) {
      expect(regles.some((r) => r.source === chemin)).toBe(true);
    }
    for (const s of [
      "/og/pages/appel-45-min-gratuit.png",
      "/og/pages/guide-ia-2026-gratuit.png",
      "/tour-france-ia/opengraph-image.jpg",
      "/tour-france-ia/twitter-image.jpg",
    ]) {
      expect(regles.some((r) => r.source === s)).toBe(true);
    }
  });

  it("chaque ancienne adresse part en 301 vers une adresse /api/og valide", () => {
    for (const r of regles) {
      expect(r.statusCode).toBe(301);
      const url = new URL(r.destination, "https://axion-ia.com");
      expect(url.pathname).toBe("/api/og");
      const titre = url.searchParams.get("title") ?? "";
      expect(titre.length).toBeGreaterThan(3);
      expect(titre.length).toBeLessThanOrEqual(140);
      expect(r.destination).not.toBe(r.source);
    }
  });

  it("aucune source en double, aucune destination qui est elle-même une source", () => {
    const sources = regles.map((r) => r.source);
    expect(new Set(sources).size).toBe(sources.length);
    for (const r of regles) expect(sources).not.toContain(r.destination);
  });

  it("aucun fichier n'est supprimé : les anciens fichiers existent encore", () => {
    for (const r of regles.filter((x) => x.source.startsWith("/og/"))) {
      expect(existsSync(join(process.cwd(), "public", r.source))).toBe(true);
    }
    expect(existsSync(join(process.cwd(), "src/app/tour-france-ia/opengraph-image.jpg"))).toBe(
      true,
    );
  });

  it("vocabulaire : jamais « réseau » ni « apporteur » dans une image", () => {
    for (const r of regles) {
      const titre = decodeURIComponent(r.destination).toLowerCase();
      expect(titre).not.toMatch(/r[ée]seau|apporteur/);
    }
  });

  it("titre dérivé du slug : sigles en capitales", () => {
    expect(titreDepuisSlug("audit-ia-roi-grigny")).toBe("Audit IA ROI grigny");
  });
});
