import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { OG_BLOG_RAPATRIE } from "../../../content/og-blog-manifest";
import { SLUGS_CARTES } from "../../images/cartes";
import { IMAGES_VERSION } from "../../images/cache";
import { RUBRIQUES } from "../../images/charte";
import { redirectionsAnciensVisuels } from "../anciens-visuels";

const regles = redirectionsAnciensVisuels();

describe("anciens visuels → cartes du système d'images", () => {
  it("couvre chaque image du manifeste du blog + les pages d'offre", () => {
    for (const chemin of Object.values(OG_BLOG_RAPATRIE)) {
      expect(regles.some((r) => r.source === chemin)).toBe(true);
    }
    for (const s of ["/og/pages/appel-45-min-gratuit.png", "/og/pages/guide-ia-2026-gratuit.png"]) {
      expect(regles.some((r) => r.source === s)).toBe(true);
    }
  });

  it("chaque ancienne adresse part en 301 vers une carte qui existe", () => {
    for (const r of regles) {
      expect(r.statusCode).toBe(301);
      const url = new URL(r.destination, "https://axion-ia.com");
      const [, , , cible, sous] = url.pathname.split("/");
      if (cible === "article") expect(RUBRIQUES as readonly string[]).toContain(sous);
      else if (cible === "ville") expect(sous).toBe(":ville");
      else if (cible === "images") {
        expect(SLUGS_CARTES as readonly string[]).toContain(sous);
        expect(url.searchParams.get("v")).toBe(IMAGES_VERSION);
      } else throw new Error(`destination inconnue : ${r.destination}`);
      expect(r.destination).not.toBe(r.source);
    }
  });

  it("aucune source en double, aucune destination qui est elle-même une source", () => {
    const sources = regles.map((r) => r.source);
    expect(new Set(sources).size).toBe(sources.length);
    for (const r of regles) expect(sources).not.toContain(r.destination.split("?")[0]);
  });

  it("aucun fichier n'est supprimé : les anciens fichiers existent encore", () => {
    for (const r of regles.filter((x) => x.source.startsWith("/og/"))) {
      expect(existsSync(join(process.cwd(), "public", r.source)), r.source).toBe(true);
    }
    // L'ancienne image du Tour est déplacée (pas supprimée) hors du segment de route.
    expect(existsSync(join(process.cwd(), "private/ancien-partage-tour/opengraph-image.jpg"))).toBe(
      true,
    );
  });

  it("anciennes images de route retirées (ville, Tour) : jamais en 404", () => {
    const sources = regles.map((r) => r.source);
    expect(sources).toContain("/:locale(fr|en)/implantations/:region/:ville/opengraph-image");
    expect(sources).toContain("/tour-france-ia/opengraph-image.jpg");
    expect(sources).toContain("/tour-france-ia/twitter-image.jpg");
    expect(
      existsSync(
        join(process.cwd(), "src/app/[locale]/implantations/[region]/[ville]/opengraph-image.tsx"),
      ),
    ).toBe(false);
  });

  it("vocabulaire : jamais « réseau » ni « apporteur » dans une destination", () => {
    for (const r of regles) expect(r.destination.toLowerCase()).not.toMatch(/r[ée]seau|apporteur/);
  });

  it("la version écrite dans les redirections suit le module d'images", () => {
    expect(IMAGES_VERSION).toBe("1");
  });
});
