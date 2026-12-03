/** @vitest-environment node */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  racine: "",
  asset: null as null | { slug: string; sourceType: string },
  erreur: false,
}));

vi.mock("@/server/image-bank/utils/paths", async (orig) => ({
  ...(await orig<typeof import("@/server/image-bank/utils/paths")>()),
  getStorageBasePath: () => h.racine,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findUnique: async () => {
        if (h.erreur) throw new Error("base injoignable");
        return h.asset;
      },
    },
  },
}));

// eslint-disable-next-line no-restricted-imports
import { GET } from "@/app/image-bank/[id]/[file]/route";

const ID = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const SLUG = `ia-btp-chiffrage-chantier-${ID.slice(0, 8)}`;
h.racine = mkdtempSync(join(tmpdir(), "nom-parlant-"));
mkdirSync(join(h.racine, ID), { recursive: true });
writeFileSync(join(h.racine, ID, "image-md.webp"), "md");
writeFileSync(join(h.racine, ID, "image-md.avif"), "md-avif");
writeFileSync(join(h.racine, ID, "thumb.webp"), "thumb");
afterAll(() => rmSync(h.racine, { recursive: true, force: true }));

const appel = (file: string, id = ID) =>
  GET(new Request(`https://axion-ia.com/image-bank/${id}/${file}?v=abc`), {
    params: Promise.resolve({ id, file }),
  });

beforeEach(() => {
  h.asset = { slug: SLUG, sourceType: "epingle" };
  h.erreur = false;
});

describe("image-bank : nom parlant des épingles", () => {
  it("sert <nom>-md.webp, <nom>-md.avif et <nom>-thumb.webp pour une épingle", async () => {
    const a = await appel("ia-btp-chiffrage-chantier-md.webp");
    expect(a.status).toBe(200);
    expect(a.headers.get("content-type")).toBe("image/webp");
    expect(await a.text()).toBe("md");
    const b = await appel("ia-btp-chiffrage-chantier-md.avif");
    expect(b.headers.get("content-type")).toBe("image/avif");
    expect((await appel("ia-btp-chiffrage-chantier-thumb.webp")).status).toBe(200);
  });
  it("404 no-store si l'asset n'est pas une épingle", async () => {
    h.asset = { slug: SLUG, sourceType: "upload" };
    const r = await appel("ia-btp-chiffrage-chantier-md.webp");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("404 si le slug ne vaut pas nom + '-' + id[0..8]", async () => {
    h.asset = { slug: "autre-nom-" + ID.slice(0, 8), sourceType: "epingle" };
    expect((await appel("ia-btp-chiffrage-chantier-md.webp")).status).toBe(404);
  });
  it("404 si l'asset n'existe pas", async () => {
    h.asset = null;
    expect((await appel("ia-btp-chiffrage-chantier-md.webp")).status).toBe(404);
  });
  it("404, jamais 500, quand la base échoue", async () => {
    h.erreur = true;
    const r = await appel("ia-btp-chiffrage-chantier-md.webp");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("404 pour une variante absente du disque", async () => {
    expect((await appel("ia-btp-chiffrage-chantier-xl.webp")).status).toBe(404);
  });
  it("404 pour un nom hors motif (extension, variante, séparateurs)", async () => {
    for (const f of [
      "ia-btp-chiffrage-chantier-md.png",
      "ia-btp-chiffrage-chantier-huge.webp",
      "ia-btp-chiffrage-chantier.webp",
      "../etc-md.webp",
    ]) {
      expect((await appel(f)).status, f).toBe(404);
    }
  });
  it("les noms historiques image-<variante>.* restent servis sans interroger la base", async () => {
    h.erreur = true;
    expect((await appel("image-md.webp")).status).toBe(200);
  });
});
