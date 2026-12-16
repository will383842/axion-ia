/** G3 — lien page ville → fiche galerie de sa propre image. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: { imageAsset: { findMany: vi.fn() } } }));

import { choisirFicheVille, type CandidateImage } from "@/server/image-bank/liens-croises";

const LONG = "x".repeat(120);
const img = (
  city: string | null,
  desc: string | null,
  extra: Partial<CandidateImage> = {},
): CandidateImage => ({
  module: "ville",
  targetCity: city,
  geoPlacename: null,
  translations: [{ languageCode: "fr", slug: `fiche-${city}`, description: desc, aiSummary: null }],
  ...extra,
});

describe("choisirFicheVille", () => {
  it("rend la fiche de la ville quand elle est indexable", () => {
    expect(choisirFicheVille([img("Lyon, France", LONG)], "lyon")).toBe("fiche-Lyon, France");
  });
  it("rien si la fiche est mince (noindex)", () => {
    expect(choisirFicheVille([img("Lyon", "court")], "lyon")).toBeNull();
  });
  it("rien si la ville n'est pas indexée", () => {
    expect(choisirFicheVille([img("Commune-Inconnue", LONG)], "commune-inconnue")).toBeNull();
  });
  it("ne prend pas l'image d'une autre ville ni hors module ville", () => {
    expect(choisirFicheVille([img("Paris", LONG)], "lyon")).toBeNull();
    expect(choisirFicheVille([img("Lyon", LONG, { module: "audit" })], "lyon")).toBeNull();
  });
  it("rien sans traduction française", () => {
    expect(choisirFicheVille([img("Lyon", LONG, { translations: [] })], "lyon")).toBeNull();
  });
});

describe("garde-fous du lot", () => {
  const lire = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
  it("composant sans JS client, sans prix, sans /appel", () => {
    const src = lire("src/components/galerie/LienImageVille.tsx");
    expect(src).not.toMatch(/use client/);
    expect(src).not.toMatch(/\/appel|€/);
    expect(src).not.toMatch(/grenoble/i);
  });
  it("la page ville ne rend le lien que pour une ville indexée", () => {
    const src = lire("src/app/[locale]/implantations/[region]/[ville]/page.tsx");
    expect(src).toMatch(/isVilleIndexable\(ville\.slug\) \? \(\s*<LienImageVille/);
  });
});
