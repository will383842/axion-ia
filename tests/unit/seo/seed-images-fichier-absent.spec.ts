/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Verdict d2 : le semeur ne crée rien pour un slug dont le fichier n'est pas encore
// dans le dossier public du conteneur (compte « en attente »).

import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const publicDir = mkdtempSync(join(tmpdir(), "seed-public-"));
mkdirSync(join(publicDir, "images"));
process.env.SEED_PUBLIC_DIR = publicDir; // lu au chargement du semeur

const seed = createRequire(import.meta.url)(join(process.cwd(), "scripts", "seed-images.cjs")) as {
  semerFiches: (db: unknown, fiches: unknown[], journal?: unknown) => Promise<any>;
  lireFiches: () => { slug: string }[];
};
const MUET = { log: () => undefined, error: () => undefined };

function fauxClient() {
  const images: any[] = [];
  return {
    images,
    imageAsset: {
      findUnique: async ({ where }: any) => images.find((i) => i.slug === where.slug) ?? null,
      create: async ({ data }: any) => {
        images.push({ id: `i${images.length}`, ...data });
      },
    },
    imageAssetTranslation: { findUnique: async () => null, create: async () => undefined },
  };
}

describe("fichier absent du dossier public", () => {
  it("ne crée rien, compte « en attente », pas d'erreur", async () => {
    const db = fauxClient();
    const bilan = await seed.semerFiches(db, seed.lireFiches(), MUET);
    expect(bilan).toEqual({ crees: 0, ignores: 0, erreurs: 0, attente: 7 });
    expect(db.images).toHaveLength(0);
  });

  it("crée seulement les slugs dont images/<slug>.webp est présent", async () => {
    const fiches = seed.lireFiches();
    writeFileSync(join(publicDir, "images", `${fiches[0]!.slug}.webp`), "x");
    const db = fauxClient();
    const bilan = await seed.semerFiches(db, fiches, MUET);
    expect(bilan).toEqual({ crees: 1, ignores: 0, erreurs: 0, attente: 6 });
    expect(db.images.map((i) => i.slug)).toEqual([fiches[0]!.slug]);
    expect(db.images[0].photographerName).toBeNull();
  });
});
