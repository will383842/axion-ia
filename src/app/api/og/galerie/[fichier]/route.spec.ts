// @vitest-environment node
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const bd = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { imageAssetTranslation: { findFirst: bd.findFirst } } }));

import { versionCartePartage } from "@/lib/galerie/carte-partage";
import { imageVersionFor } from "@/server/image-bank/utils/paths";

import { GET } from "./route";

const LOGO = "axion-ia-logo-horizontal-fond-blanc";
const CARRE = "axion-ia-proposition-moins-taches-plus-valeur-carre";
const FONDATEUR = "axion-ia-williams-jullin-reunion-dirigeant";

function ligne(slug: string, image: Record<string, unknown> = {}) {
  return {
    slug,
    image: {
      id: "11111111-1111-4111-8111-111111111111",
      slug,
      filePath: `images/${slug}.webp`,
      fileHash: null,
      module: "propositions",
      licenseType: "cc-by-4.0",
      copyrightHolder: null,
      publishedAt: new Date("2026-01-02T10:00:00Z"),
      updatedAt: new Date("2026-01-03T10:00:00Z"),
      createdAt: new Date("2026-01-01T10:00:00Z"),
      ...image,
    },
  };
}

const appeler = (fichier: string, v = "") =>
  GET(new Request(`https://axion-ia.com/api/og/galerie/${fichier}${v && `?v=${v}`}`), {
    params: Promise.resolve({ fichier }),
  });

async function xmpDe(r: Response): Promise<string> {
  const m = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
  return m.xmp?.toString("utf8") ?? "";
}

beforeEach(() => bd.findFirst.mockReset().mockResolvedValue(null));

describe("GET /api/og/galerie/<slug>.jpg", () => {
  it("rend un JPEG 1200 × 630 du vrai fichier, crédité CC BY", async () => {
    bd.findFirst.mockResolvedValue(ligne(CARRE));
    const r = await appeler(`${CARRE}.jpg`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    const octets = Buffer.from(await r.clone().arrayBuffer());
    expect(await sharp(octets).metadata()).toMatchObject({ width: 1200, height: 630 });
    expect(await xmpDe(r)).toContain("creativecommons.org/licenses/by/4.0");
  });

  it.each([
    ["logo", LOGO, { module: "logo" }],
    ["photo réservée", FONDATEUR, { licenseType: "all-rights-reserved" }],
    ["mise en situation du fondateur", FONDATEUR, {}],
  ])("%s : aucune mention CC BY dans le fichier", async (_, slug, image) => {
    bd.findFirst.mockResolvedValue(ligne(slug, image));
    const r = await appeler(`${slug}.jpg`);
    expect(r.status).toBe(200);
    expect(await xmpDe(r)).not.toMatch(/creativecommons|CC BY/i);
  });

  it("cache d'un an à l'adresse déclarée par la page, cache court ailleurs", async () => {
    const l = ligne(CARRE);
    bd.findFirst.mockResolvedValue(l);
    const v = versionCartePartage(imageVersionFor(l.image));
    expect((await appeler(`${CARRE}.jpg`, v)).headers.get("cache-control")).toContain("immutable");
    for (const autre of ["", "1-vieux"]) {
      const cache = (await appeler(`${CARRE}.jpg`, autre)).headers.get("cache-control");
      expect(cache).not.toContain("immutable");
    }
  });

  it("nom invalide, image inconnue ou fichier absent : 404 jamais mise en cache", async () => {
    for (const nom of ["../secret.jpg", CARRE, `${CARRE}.png`, "inconnue.jpg"]) {
      const r = await appeler(nom);
      expect(r.status, nom).toBe(404);
      expect(r.headers.get("cache-control")).toBe("no-store");
    }
    bd.findFirst.mockResolvedValue(ligne(CARRE, { filePath: "../package.json" }));
    expect((await appeler(`${CARRE}.jpg`)).status).toBe(404);
  });
});
