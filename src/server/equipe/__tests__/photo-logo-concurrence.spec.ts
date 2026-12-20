/**
 * @vitest-environment node
 */
import { existsSync, mkdtempSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { siteSetting: { findMany: async () => [] } },
}));

// La composition réelle, mais la variante source disparaît PENDANT elle (purge concurrente).
const etat = vi.hoisted(() => ({ aEffacer: null as string | null }));
vi.mock("../photo-variantes", async (orig) => {
  const reel = await orig<typeof import("../photo-variantes")>();
  return {
    ...reel,
    composerVarianteAvecLogo: async (...a: Parameters<typeof reel.composerVarianteAvecLogo>) => {
      const r = await reel.composerVarianteAvecLogo(...a);
      if (etat.aEffacer) unlinkSync(etat.aEffacer);
      return r;
    },
  };
});

import { lireVariantePublique } from "../photo-logo";

const racine = mkdtempSync(join(tmpdir(), "equipe-photo-concurrence-"));
const J = "1a2b3c4d" + "e".repeat(24);
const sansLogo = join(racine, `${J}-p640.webp`);

beforeEach(async () => {
  etat.aEffacer = null;
  for (const n of readdirSync(racine)) rmSync(join(racine, n));
  writeFileSync(
    sansLogo,
    await sharp({
      create: { width: 640, height: 800, channels: 3, background: { r: 0x3a, g: 0x6f, b: 0x8f } },
    })
      .webp({ lossless: true })
      .toBuffer(),
  );
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe("lireVariantePublique : concurrence avec la purge", () => {
  it("source présente : variante `-l2` composée, écrite et servie", async () => {
    const octets = await lireVariantePublique(racine, J, 640, "webp", true);
    expect(octets.length).toBeGreaterThan(0);
    expect(existsSync(join(racine, `${J}-p640-l2.webp`))).toBe(true);
  });

  it("source disparue pendant la composition : `-l2` retiré, aucun octet servi (404 côté route)", async () => {
    etat.aEffacer = sansLogo;
    await expect(lireVariantePublique(racine, J, 640, "webp", true)).rejects.toMatchObject({
      code: "ENOENT",
    });
    expect(existsSync(join(racine, `${J}-p640-l2.webp`))).toBe(false);
    expect(readdirSync(racine)).toEqual([]);
  });
});
