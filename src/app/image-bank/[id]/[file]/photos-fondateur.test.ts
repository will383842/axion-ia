/**
 * @vitest-environment node
 *
 * Fichiers d'une photo du fondateur servis par `/image-bank/<id>/<fichier>` : `X-Robots-Tag: noindex`.
 * Les autres images n'ont pas l'en-tête ; une base injoignable ne coupe jamais le service du fichier.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ racine: "", findMany: vi.fn(), findUnique: vi.fn() }));

vi.mock("@/server/image-bank/utils/paths", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/image-bank/utils/paths")>();
  return { ...actual, getStorageBasePath: () => h.racine };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findMany: h.findMany },
    imageAsset: { findUnique: h.findUnique },
  },
}));

import { GET, HEAD } from "./route";

const ID = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const FICHIER = "image-lg.webp";
const racine = mkdtempSync(join(tmpdir(), "image-bank-fondateur-"));
h.racine = racine;
mkdirSync(join(racine, ID), { recursive: true });
writeFileSync(join(racine, ID, FICHIER), Buffer.from("contenu-image"));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

const appel = (m: typeof GET = GET) =>
  m(new Request(`https://axion-ia.com/image-bank/${ID}/${FICHIER}?v=abc`), {
    params: Promise.resolve({ id: ID, file: FICHIER }),
  });

beforeEach(() => {
  h.findMany.mockReset();
});

describe("/image-bank : photos du fondateur", () => {
  it("pose X-Robots-Tag: noindex quand une traduction porte le préfixe (GET et HEAD)", async () => {
    h.findMany.mockResolvedValue([
      { slug: "founder-on-a-terrace" },
      { slug: "williams-jullin-portrait-sur-une-terrasse" },
    ]);
    for (const m of [GET, HEAD]) {
      const r = await appel(m);
      expect(r.status).toBe(200);
      expect(r.headers.get("x-robots-tag")).toBe("noindex");
    }
  });

  it("aucun en-tête pour une autre image", async () => {
    h.findMany.mockResolvedValue([{ slug: "axion-ia-audit-ia-methode" }]);
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("x-robots-tag")).toBeNull();
  });

  it("base injoignable : le fichier est servi, jamais une 500", async () => {
    h.findMany.mockRejectedValue(new Error("down"));
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("x-robots-tag")).toBeNull();
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("contenu-image");
  });

  it("base injoignable (erreur levée avant toute promesse) : GET et HEAD servent le fichier", async () => {
    h.findMany.mockImplementation(() => {
      throw new Error("connexion refusée");
    });
    for (const m of [GET, HEAD]) {
      const r = await appel(m);
      expect(r.status).toBe(200);
    }
  });
});
