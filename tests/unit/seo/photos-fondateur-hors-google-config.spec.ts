import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  SANS_IMAGES_MASQUEES,
  SANS_PHOTOS_FONDATEUR_HORS_GOOGLE,
} from "@/lib/galerie/sans-masquees";

const cfg = readFileSync("next.config.ts", "utf8");
const robots = readFileSync("src/app/robots.ts", "utf8");

describe("photos du fondateur : en-têtes des fichiers et exclusions de requête", () => {
  it("next.config pose X-Robots-Tag: noindex sur public/images/axion-ia-williams-jullin-*", () => {
    expect(cfg).toMatch(
      /source: "\/images\/:fichier\(axion-ia-williams-jullin-\.\*\)",\s*headers: \[\{ key: "X-Robots-Tag", value: "noindex" \}\]/,
    );
  });

  it("… et sur /_next/image quand l'adresse source est l'un de ces fichiers", () => {
    expect(cfg).toMatch(
      /source: "\/_next\/image",\s*has: \[\{ type: "query", key: "url", value: "\.\*axion-ia-williams-jullin-\.\*" \}\],\s*headers: \[\{ key: "X-Robots-Tag", value: "noindex" \}\]/,
    );
  });

  it("robots.txt ne bloque PAS ces fichiers (Google doit lire l'en-tête)", () => {
    expect(robots).not.toMatch(/williams-jullin/);
    expect(robots).not.toMatch(/\/image-bank/);
  });

  it("le hub, llms.txt et les images liées excluent les deux préfixes", () => {
    const json = JSON.stringify(SANS_PHOTOS_FONDATEUR_HORS_GOOGLE);
    expect(json).toContain('"startsWith":"williams-jullin-"');
    expect(json).toContain('"startsWith":"axion-ia-williams-jullin-"');
    expect(JSON.stringify(SANS_IMAGES_MASQUEES)).toContain('"startsWith":"williams-jullin-"');
  });
});
