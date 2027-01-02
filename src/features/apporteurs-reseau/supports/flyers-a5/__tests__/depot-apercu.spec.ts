// @vitest-environment node
// Le dépôt d'un aperçu de flyer à remplir : le format FINI (sans fond perdu), à 2 px près. Essai à blanc du
// script lui-même, sur des images fabriquées : ni base, ni stockage.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "depot-apercu-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function essayer(cle: string, largeur: number, hauteur: number) {
  const chemin = join(dir, `${cle}-${largeur}x${hauteur}.webp`);
  writeFileSync(
    chemin,
    await sharp({ create: { width: largeur, height: hauteur, channels: 3, background: "#723326" } })
      .webp()
      .toBuffer(),
  );
  const r = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/apporteurs/deposer-document-joint.ts"].concat(
      "flyer-a5",
      cle,
      chemin,
      "--recto",
    ),
    { encoding: "utf8", env: { ...process.env, SKIP_ENV_VALIDATION: "true" } },
  );
  return { code: r.status, sortie: `${r.stdout}${r.stderr}` };
}

describe("dépôt d'un aperçu de flyer à remplir", () => {
  it.each([
    ["tresorerie", 640, 908],
    ["tresorerie", 640, 910],
    ["depliant-offres", 1280, 905],
  ])(
    "%s, %i × %i : accepté (essai à blanc)",
    async (cle, l, h) => {
      const r = await essayer(cle, l, h);
      expect(r.sortie).toContain("Essai à blanc");
      expect(r.code).toBe(0);
    },
    60_000,
  );

  it.each([
    ["tresorerie", 640, 898, "640 × 908"],
    ["tresorerie", 640, 911, "640 × 908"],
    ["depliant-offres", 1280, 912, "1280 × 905"],
  ])(
    "%s, %i × %i : refusé",
    async (cle, l, h, attendu) => {
      const r = await essayer(cle, l, h);
      expect(r.sortie).toContain(`Refusé : il faut un WebP de ${attendu} px`);
      expect(r.code).toBe(1);
    },
    60_000,
  );
});
