/**
 * @vitest-environment node
 */
// T-PHO-02 : contrôles locaux de la photo candidate. Rien n'est écrit : tout reste en mémoire.
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 120_000 });
vi.mock("server-only", () => ({}));

const racine = mkdtempSync(join(tmpdir(), "candidate-"));
process.env["TEAM_PHOTO_PRIVATE_PATH"] = join(racine, "prive");
process.env["TEAM_PHOTO_PUBLIC_PATH"] = join(racine, "public");

import { preparerCandidate } from "../candidate";
import { fixture, imageNette } from "./faux";

describe("preparerCandidate : refus immédiats, ni ligne ni fichier", () => {
  it("plus de 8 Mo", async () => {
    const r = await preparerCandidate(Buffer.alloc(8 * 1024 * 1024 + 1, 1));
    expect(r.ok).toBe(false);
  });
  it("signature fausse (un texte déguisé en JPEG)", async () => {
    const r = await preparerCandidate(Buffer.from("<html>pas une image</html>".repeat(10)));
    expect(r).toMatchObject({ ok: false, erreur: "Format refusé : JPEG, PNG ou WebP seulement." });
  });
  it("moins de 400 px de côté", async () => {
    const petite = await sharp({
      create: { width: 300, height: 300, channels: 3, background: "#888" },
    })
      .jpeg()
      .toBuffer();
    const r = await preparerCandidate(petite);
    expect(r).toMatchObject({ ok: false });
    expect((r as { erreur: string }).erreur).toContain("400");
  });
  it("plus de 40 millions de pixels", async () => {
    const enorme = await sharp({
      create: { width: 7000, height: 6000, channels: 3, background: "#888" },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const r = await preparerCandidate(enorme);
    expect(r.ok).toBe(false);
  });
  it("n'écrit RIEN sur le disque", async () => {
    await preparerCandidate(await imageNette());
    expect(() => readdirSync(racine)).not.toThrow();
    expect(readdirSync(racine)).toEqual([]);
  });
});

describe("netteté", () => {
  it.each(["floue-1.jpg", "floue-2.jpg", "floue-3.jpg"])(
    "%s est refusée comme floue",
    async (nom) => {
      const r = await preparerCandidate(fixture(nom));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.flou).toBe(true);
    },
  );
  it.each(["nette-1.jpg", "nette-2.jpg", "nette-3.jpg"])("%s est acceptée", async (nom) => {
    const r = await preparerCandidate(fixture(nom));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.flou).toBe(false);
  });
});

describe("sans métadonnées", () => {
  it("EXIF et GPS absents de l'original ré-encodé, du p640 et des variantes", async () => {
    const r = await preparerCandidate(await imageNette(800, true));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const tampons = [
      r.original,
      r.p640,
      r.traitee.v256,
      r.traitee.v1024,
      ...r.traitee.variantes.map((v) => v.octets),
    ];
    for (const t of tampons) {
      const meta = await sharp(t).metadata();
      expect(meta.exif).toBeUndefined();
      expect(t.includes(Buffer.from("secret-copyright"))).toBe(false);
    }
  });
  it("donne une empreinte SHA-256 et un p640 WebP", async () => {
    const r = await preparerCandidate(await imageNette());
    if (!r.ok) throw new Error("attendu ok");
    expect(r.empreinte).toMatch(/^[a-f0-9]{64}$/);
    expect((await sharp(r.p640).metadata()).format).toBe("webp");
    expect(r.format).toBe("jpeg");
  });
});
