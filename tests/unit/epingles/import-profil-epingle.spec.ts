/**
 * Profil « épingle » de `importImage` (R1 + perf) : AVIF effort 2, pas de variante og, pixels
 * plafonnés à 3000×4500, délai de 60 s sur chaque traitement Sharp. SANS profil, la banque est
 * strictement identique (effort 6, og produit, aucune limite ni délai ajoutés).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { pngDe } from "./fixtures";

let base = "";
vi.mock("@/server/image-bank/utils/paths", async (orig) => ({
  ...(await orig<typeof import("@/server/image-bank/utils/paths")>()),
  getStorageBasePath: () => base,
}));

import { imageImportService } from "@/server/image-bank/services/image-import.service";

const proto = Object.getPrototypeOf(
  sharp({ create: { width: 1, height: 1, channels: 3, background: "#fff" } }),
) as {
  avif: (o: { effort?: number }) => unknown;
  timeout: (o: { seconds: number }) => unknown;
};

let png: Buffer;
beforeEach(async () => {
  base = mkdtempSync(join(tmpdir(), "import-profil-"));
  png = await pngDe(1000, 1500);
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(base, { recursive: true, force: true });
});

const importer = (profil?: "epingle") =>
  imageImportService.importImage({
    buffer: png,
    mimetype: "image/png",
    originalFilename: "x.png",
    ...(profil ? { profil } : {}),
  });

describe("importImage : profil épingle", () => {
  it("AVIF effort 2, aucune variante og, délai de 60 s sur chaque traitement", async () => {
    const avif = vi.spyOn(proto, "avif");
    const timeout = vi.spyOn(proto, "timeout");
    const r = await importer("epingle");
    expect(avif.mock.calls.length).toBeGreaterThan(0);
    for (const [o] of avif.mock.calls) expect(o.effort).toBe(2);
    expect(r.ogPath).toBeNull();
    expect(existsSync(join(base, r.uuid, "og.webp"))).toBe(false);
    expect(existsSync(join(base, r.uuid, "image-md.webp"))).toBe(true);
    expect(existsSync(join(base, r.uuid, "thumb.webp"))).toBe(true);
    expect(timeout.mock.calls.length).toBeGreaterThanOrEqual(6);
    for (const [o] of timeout.mock.calls) expect(o).toEqual({ seconds: 60 });
  });
  it("refuse une image au-delà de 3000×4500 pixels", async () => {
    const trop = await sharp({
      create: { width: 3100, height: 4600, channels: 3, background: "#fff" },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    await expect(
      imageImportService.importImage({
        buffer: trop,
        mimetype: "image/png",
        originalFilename: "x.png",
        profil: "epingle",
      }),
    ).rejects.toThrow();
  });
});

describe("importImage : banque inchangée sans profil", () => {
  it("AVIF effort 6, og produit, aucun délai ajouté", async () => {
    const avif = vi.spyOn(proto, "avif");
    const timeout = vi.spyOn(proto, "timeout");
    const r = await importer();
    for (const [o] of avif.mock.calls) expect(o.effort).toBe(6);
    expect(r.ogPath).toMatch(/\/og\.webp$/);
    expect(existsSync(join(base, r.uuid, "og.webp"))).toBe(true);
    expect(timeout).not.toHaveBeenCalled();
  });
});
