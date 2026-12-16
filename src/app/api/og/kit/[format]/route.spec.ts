// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CACHE_NON_VERSIONNE, CACHE_VERSIONNE } from "@/lib/images/cache";
import { FORMATS_KIT, OCTETS_MAX_KIT, urlKit } from "@/lib/images/kit";

import { GET } from "./route";

const CLE = "cle-de-test-0123456789";
let avant: string | undefined;
beforeEach(() => {
  avant = process.env["IMAGES_SIGNATURE_CLE"];
  process.env["IMAGES_SIGNATURE_CLE"] = CLE;
});
afterEach(() => {
  if (avant === undefined) delete process.env["IMAGES_SIGNATURE_CLE"];
  else process.env["IMAGES_SIGNATURE_CLE"] = avant;
});

async function appeler(relative: string): Promise<Response> {
  const url = new URL(`https://exemple.test${relative}`);
  const format = url.pathname.split("/").pop()!;
  return GET(new Request(url), { params: Promise.resolve({ format }) });
}

describe("urlKit ↔ route /api/og/kit/[format]", () => {
  it.each(FORMATS_KIT.map((f) => [f.id, f] as const))(
    "%s : l'URL fabriquée par urlKit est lue par la route (rôle du kit, pas la carte neutre)",
    async (id, f) => {
      const url = urlKit(id, "service", { titre: "Audit sans jargon" })!;
      expect(url.startsWith(`/api/og/kit/${id}?role=service&`)).toBe(true);
      const r = await appeler(url);
      expect(r.status).toBe(200);
      expect(r.headers.get("cache-control")).toBe(CACHE_VERSIONNE);
      const octets = Buffer.from(await r.arrayBuffer());
      expect(octets.length).toBeLessThanOrEqual(OCTETS_MAX_KIT);
      const m = await sharp(octets).metadata();
      expect({ l: m.width, h: m.height }).toEqual({ l: f.l, h: f.h });
      // Preuve que le rôle `service` est servi : la carte neutre « marque » serait un autre rendu.
      const neutre = await appeler(`/api/og/kit/${id}?role=marque&v=1`);
      expect(Buffer.from(await neutre.arrayBuffer()).equals(octets)).toBe(false);
    },
    60_000,
  );

  it("signature fausse : carte neutre, jamais de cache d'un an", async () => {
    const url = urlKit("carre", "service", { titre: "Audit sans jargon" })!;
    const r = await appeler(url.replace(/s=[^&]+/, "s=faux"));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
  }, 30_000);

  it("sans clé : urlKit rend l'URL de la carte « marque » (contenu fixe, rendue sans erreur)", async () => {
    delete process.env["IMAGES_SIGNATURE_CLE"];
    const url = urlKit("carre", "service", { titre: "Audit sans jargon" })!;
    expect(url).toMatch(/role=marque/);
    expect((await appeler(url)).status).toBe(200);
  }, 30_000);

  it("format inconnu : urlKit rend null, la route 404", async () => {
    expect(urlKit("zzz", "service", { titre: "Audit" })).toBeNull();
    expect((await appeler("/api/og/kit/zzz")).status).toBe(404);
  });
});
