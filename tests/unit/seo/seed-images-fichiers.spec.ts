/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Ce que le semis écrit vient des FICHIERS : dimensions, taille, empreinte ; et chaque image
// a ses 3 fichiers. Les dimensions sont comparées à celles que lit `sharp`, pas au lecteur
// d'en-tête du script lui-même.

import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

type Entree = { slug: string; width?: number; height?: number };
const RACINE = process.cwd();
const seed = createRequire(import.meta.url)(join(RACINE, "scripts", "seed-images.cjs")) as {
  IMAGE_ENTRIES: Entree[];
  lireToutesLesFiches: () => Entree[];
  semerAnciennes: (db: unknown, journal?: unknown) => Promise<any>;
  semerFiches: (db: unknown, fiches: unknown[], journal?: unknown) => Promise<any>;
  lireDimensionsWebp: (octets: Buffer) => { width: number; height: number };
};
const MUET = { log: () => undefined, error: () => undefined };
/** Lot facultatif : ses 8 fiches arrivent avec la PR #4506. */
const LOT_CAS_LOGOS = "docs/image-bank/banque-cas-logos-2026-12/fiches.json";
const CAS_LOGOS: Entree[] = existsSync(join(RACINE, LOT_CAS_LOGOS))
  ? (JSON.parse(readFileSync(join(RACINE, LOT_CAS_LOGOS), "utf8")) as Entree[])
  : [];
const TOUTES = [...seed.IMAGE_ENTRIES, ...seed.lireToutesLesFiches()];
const fichier = (slug: string, fin: string) => join(RACINE, "public/images", `${slug}${fin}`);

describe("les fichiers des images du semis", () => {
  it("133 anciennes + 75 fiches des lots (+ 8 du lot cas et logos), chacune avec webp, avif et vignette", () => {
    expect(TOUTES).toHaveLength(133 + 75 + CAS_LOGOS.length);
    const manquants = TOUTES.flatMap((e) =>
      [".webp", ".avif", "-thumb.webp"].filter((f) => !existsSync(fichier(e.slug, f))),
    );
    expect(manquants).toEqual([]);
  });

  it("dimensions, taille et fileHash créés = fichiers réels, pour toutes les images", async () => {
    const creees: any[] = [];
    const db = {
      imageAsset: {
        findUnique: async () => null,
        create: async ({ data }: any) => creees.push(data),
      },
    };
    await seed.semerAnciennes(db, MUET);
    await seed.semerFiches(db, seed.lireToutesLesFiches(), MUET);
    expect(creees).toHaveLength(TOUTES.length);
    for (const c of creees) {
      const octets = readFileSync(fichier(c.slug, ".webp"));
      const reel = await sharp(octets).metadata();
      expect([c.width, c.height], c.slug).toEqual([reel.width, reel.height]);
      expect(c.fileSize, c.slug).toBe(octets.length);
      expect(c.fileHash, c.slug).toBe(createHash("sha256").update(octets).digest("hex"));
      const sens = c.width === c.height ? "square" : c.width > c.height ? "landscape" : "portrait";
      expect(c.orientation, c.slug).toBe(sens);
      const [a, b] = c.aspectRatio.split(":").map(Number);
      expect(Math.abs(a / b / (c.width / c.height) - 1), c.slug).toBeLessThanOrEqual(0.011);
    }
  });

  it("les vignettes gardent les proportions de l'image pour les fiches des lots", async () => {
    for (const e of seed.lireToutesLesFiches()) {
      const v = await sharp(fichier(e.slug, "-thumb.webp")).metadata();
      expect(Math.abs(v.width! / v.height! / (e.width! / e.height!) - 1), e.slug).toBeLessThan(
        0.02,
      );
    }
  });
});

describe("lireDimensionsWebp", () => {
  const image = (options: object, alpha = false) =>
    sharp({
      create: {
        width: 301,
        height: 207,
        channels: alpha ? 4 : 3,
        background: { r: 200, g: 80, b: 20, alpha: 0.5 },
      },
    })
      .webp(options)
      .toBuffer();

  it("lit les 3 formes de WebP : VP8, VP8L et VP8X", async () => {
    const cas: Array<[string, Buffer]> = [
      ["VP8 ", await image({ quality: 80 })],
      ["VP8L", await image({ lossless: true })],
      ["VP8X", await image({ quality: 80 }, true)],
    ];
    for (const [type, octets] of cas) {
      expect(octets.toString("latin1", 12, 16)).toBe(type);
      expect(seed.lireDimensionsWebp(octets), type).toEqual({ width: 301, height: 207 });
    }
  });

  it("refuse ce qui n'est pas un WebP", () => {
    expect(() => seed.lireDimensionsWebp(Buffer.alloc(64))).toThrow(/illisible/);
    expect(() => seed.lireDimensionsWebp(Buffer.from("x"))).toThrow(/illisible/);
  });
});

describe("transcriptions.json", () => {
  // Le lot cas et logos (#4506) n'a pas encore de transcription : elles restent à écrire.
  it("couvre toutes les fiches des 4 premiers lots (texte gravé dans l'image)", () => {
    const sansTranscription = new Set(CAS_LOGOS.map((e) => e.slug));
    const connus = new Set(
      (
        JSON.parse(
          readFileSync(join(RACINE, "docs/image-bank/transcriptions.json"), "utf8"),
        ) as Entree[]
      ).map((t) => t.slug),
    );
    const manquantes = seed
      .lireToutesLesFiches()
      .map((e) => e.slug)
      .filter((s) => !connus.has(s) && !s.includes("williams-jullin") && !sansTranscription.has(s));
    expect(manquantes).toEqual([]);
  });
});
