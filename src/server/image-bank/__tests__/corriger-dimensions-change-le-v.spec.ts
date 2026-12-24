// @vitest-environment node
//
// IMAGES-153 — un fichier réécrit sous la même adresse : après `corriger-dimensions.cjs`, le `?v=` de
// l'adresse doit changer, sinon le cache long garde l'ancien. Avec une empreinte déjà écrite comme sans.

import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { imageVersionFor } from "@/server/image-bank/utils/paths";

const { principal } = createRequire(import.meta.url)(
  join(process.cwd(), "scripts", "image-bank", "corriger-dimensions.cjs"),
) as { principal: (argv: string[], deps: unknown) => Promise<unknown> };

describe("corriger-dimensions et l'adresse de l'image", () => {
  it.each([["0".repeat(64)], [null]])(
    "--appliquer change le `?v=` (empreinte d'avant : %s)",
    async (fileHash) => {
      const dossier = mkdtempSync(join(tmpdir(), "version-"));
      mkdirSync(join(dossier, "public", "images"), { recursive: true });
      const octets = await sharp({
        create: { width: 320, height: 180, channels: 3, background: "#b23f16" },
      })
        .webp()
        .toBuffer();
      writeFileSync(join(dossier, "public", "images", "a.webp"), octets);
      const ligne: Record<string, unknown> = {
        id: "id-a",
        slug: "a",
        filePath: "images/a.webp",
        thumbnailPath: null,
        avifPath: null,
        fileHash,
        updatedAt: new Date("2026-05-20T10:00:00.000Z"),
      };
      const db = {
        imageAsset: {
          findMany: async () => [{ ...ligne }],
          findUnique: async () => ligne,
          updateMany: async ({ data }: { data: object }) => {
            Object.assign(ligne, data);
            return { count: 1 };
          },
        },
        $transaction: async (f: (tx: unknown) => Promise<unknown>) => f(db),
      };
      const avant = imageVersionFor(ligne);

      await principal(["--appliquer", "--sauvegarde", join(dossier, "avant.json")], {
        prisma: db,
        journal: { log: () => undefined },
        racine: join(dossier, "public"),
      });

      const empreinte = createHash("sha256").update(octets).digest("hex").slice(0, 12);
      expect(imageVersionFor(ligne)).toBe(empreinte);
      expect(imageVersionFor(ligne)).not.toBe(avant);
    },
  );
});
