/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

// Depuis C1a, `traiterPhoto` encode 12 variantes (AVIF compris) : plus de 5 s sur un petit runner.
vi.setConfig({ testTimeout: 60_000 });
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import {
  PHOTO_COTE_CONSEILLE,
  SEUIL_NETTETE,
  TEXTES_AVERTISSEMENT_PHOTO,
  mesurerNettete,
  traiterPhoto,
} from "../photo-collaborateur";

const fixture = (nom: string) => readFileSync(join(__dirname, "fixtures", nom));
const NETTES = ["nette-1.jpg", "nette-2.jpg", "nette-3.jpg"];
const FLOUES = ["floue-1.jpg", "floue-2.jpg", "floue-3.jpg"];

describe("C4 · avertissement photo petite ou floue", () => {
  it("(1) une photo nette de 1 200 px ne déclenche aucun avertissement", async () => {
    for (const nom of NETTES) {
      const r = await traiterPhoto(fixture(nom));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.avertissements).toEqual([]);
    }
  }, 60_000);

  it("(2) la même photo floutée est signalée « floue » mais acceptée", async () => {
    for (const nom of FLOUES) {
      const r = await traiterPhoto(fixture(nom));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.avertissements).toEqual(["floue"]);
    }
    const nette = await sharp(fixture("nette-2.jpg")).blur(6).jpeg().toBuffer();
    const r = await traiterPhoto(nette);
    expect(r.ok && r.avertissements).toEqual(["floue"]);
  }, 60_000);

  it("(2 bis) les seuils séparent les fixtures avec de la marge", async () => {
    for (const nom of NETTES)
      expect(await mesurerNettete(fixture(nom))).toBeGreaterThan(SEUIL_NETTETE * 2);
    for (const nom of FLOUES)
      expect(await mesurerNettete(fixture(nom))).toBeLessThan(SEUIL_NETTETE / 4);
  });

  it("(3) 600 × 600 nette → « petite » seulement", async () => {
    const petite = await sharp(fixture("nette-1.jpg"))
      .resize(600, 600)
      .jpeg({ quality: 95 })
      .toBuffer();
    const r = await traiterPhoto(petite);
    expect(r.ok && r.avertissements).toEqual(["petite"]);
    expect(PHOTO_COTE_CONSEILLE).toBe(800);
  }, 60_000);

  it("(4) 399 px : refus inchangé", async () => {
    const trop = await sharp(fixture("nette-1.jpg")).resize(399, 399).jpeg().toBuffer();
    const r = await traiterPhoto(trop);
    expect(r).toEqual({ ok: false, erreur: "La photo doit mesurer au moins 400 px de côté." });
  });

  it("un flou ne refuse jamais la photo", async () => {
    const r = await traiterPhoto(fixture("floue-3.jpg"));
    expect(r.ok).toBe(true);
  }, 60_000);

  it("(5) les textes sont mot pour mot et passent formulesInterdites", () => {
    expect(TEXTES_AVERTISSEMENT_PHOTO.petite).toBe(
      "Votre photo mesure moins de 800 px de côté : elle risque de paraître floue sur la page. Une photo plus grande donnera un meilleur rendu. Vous pouvez aussi la garder.",
    );
    expect(TEXTES_AVERTISSEMENT_PHOTO.floue).toBe(
      "Votre photo semble un peu floue. Vous pouvez l'envoyer telle quelle ou en choisir une plus nette.",
    );
    for (const t of Object.values(TEXTES_AVERTISSEMENT_PHOTO)) {
      expect(formulesInterdites(t)).toEqual([]);
    }
  });

  it("le calcul prend moins de 200 ms sur 1 600 px", async () => {
    const grande = await sharp(fixture("nette-1.jpg")).resize(1600, 1600).jpeg().toBuffer();
    await mesurerNettete(grande); // préchauffage
    const debut = performance.now();
    await mesurerNettete(grande);
    expect(performance.now() - debut).toBeLessThan(200);
  });
});
