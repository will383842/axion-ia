// @vitest-environment node
import { describe, expect, it } from "vitest";

import { CACHE_NON_VERSIONNE, CACHE_VERSIONNE, IMAGES_VERSION } from "@/lib/images/cache";
import { urlCarteParDefaut } from "@/lib/seo";

import { GET } from "./route";

async function appeler(url: string) {
  const u = new URL(url);
  const chemin = u.pathname.replace("/api/og/carte/page", "").split("/").filter(Boolean);
  return GET(new Request(url), { params: Promise.resolve({ chemin }) });
}

describe("GET /api/og/carte/page/[[...chemin]]", () => {
  it("l'URL émise par seo.ts se rend sans aucune clé, sous 300 Ko, cache d'un an", async () => {
    delete process.env["IMAGES_SIGNATURE_CLE"];
    const r = await appeler(urlCarteParDefaut("/implantations/auvergne-rhone-alpes/saint-etienne"));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe(CACHE_VERSIONNE);
    expect((await r.arrayBuffer()).byteLength).toBeLessThanOrEqual(300 * 1024);
  }, 30_000);

  it("chemin inconnu : carte neutre, jamais de cache immuable", async () => {
    const r = await appeler(`https://x.test/api/og/carte/page/inconnue?v=${IMAGES_VERSION}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
  }, 30_000);

  it("version périmée : revalidation, pas de cache d'un an", async () => {
    const r = await appeler("https://x.test/api/og/carte/page/blog/x?v=0");
    expect(r.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
  }, 30_000);
});
