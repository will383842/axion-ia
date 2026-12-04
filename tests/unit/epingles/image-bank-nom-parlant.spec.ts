/** @vitest-environment node */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  racine: "",
  asset: null as null | { slug: string; sourceType: string; isActive?: boolean },
  erreur: false,
  requetes: 0,
}));

vi.mock("@/server/image-bank/utils/paths", async (orig) => ({
  ...(await orig<typeof import("@/server/image-bank/utils/paths")>()),
  getStorageBasePath: () => h.racine,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      findUnique: async () => {
        h.requetes += 1;
        if (h.erreur) throw new Error("base injoignable");
        return h.asset;
      },
    },
  },
}));

import { MARQUEUR_EPINGLE } from "@/server/image-bank/utils/paths";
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
  h.asset = { slug: SLUG, sourceType: "epingle", isActive: true };
  h.erreur = false;
  h.requetes = 0;
  rmSync(join(h.racine, ID, MARQUEUR_EPINGLE), { force: true });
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
    h.asset = { slug: "autre-nom-" + ID.slice(0, 8), sourceType: "epingle", isActive: true };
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

  it("R2 : épingle retirée (isActive=false) → 404 no-store, forme parlante", async () => {
    h.asset = { slug: SLUG, sourceType: "epingle", isActive: false };
    const r = await appel("ia-btp-chiffrage-chantier-md.webp");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("R2 : épingle retirée → 404 aussi sur le nom historique (dossier marqué)", async () => {
    writeFileSync(join(h.racine, ID, MARQUEUR_EPINGLE), "");
    h.asset = { slug: SLUG, sourceType: "epingle", isActive: false };
    const r = await appel("image-md.webp");
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("R2 : une épingle active est servie en max-age=86400, jamais immutable, quelle que soit la forme", async () => {
    writeFileSync(join(h.racine, ID, MARQUEUR_EPINGLE), "");
    for (const f of ["ia-btp-chiffrage-chantier-md.webp", "image-md.webp"]) {
      const r = await appel(f);
      expect(r.status, f).toBe(200);
      expect(r.headers.get("cache-control"), f).toBe("public, max-age=86400");
    }
  });
  it("R2 : une image qui n'est pas une épingle (dossier non marqué) ne coûte aucune requête", async () => {
    const r = await appel("image-md.webp");
    expect(r.status).toBe(200);
    expect(h.requetes).toBe(0);
    expect(r.headers.get("cache-control")).toMatch(/immutable/);
  });
  it("R3 : un identifiant qui n'est pas un uuid est refusé avant toute requête", async () => {
    for (const id of ["abc", "3f1c2b4a", `${ID}x`, "..", "a_b-c"]) {
      const r = await appel("ia-btp-chiffrage-chantier-md.webp", id);
      expect(r.status, id).toBe(404);
    }
    expect(h.requetes).toBe(0);
  });
});
