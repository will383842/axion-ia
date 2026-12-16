// @vitest-environment node
import { describe, expect, it } from "vitest";

import { GET, generateStaticParams } from "../[rubrique]/[format]/route";

const appel = (rubrique: string, format: string) =>
  GET(new Request(`http://x/api/og/article/${rubrique}/${format}`), {
    params: Promise.resolve({ rubrique, format }),
  });

describe("route /api/og/article/[rubrique]/[format]", () => {
  it("génère 9 rubriques × 2 formats", () => {
    expect(generateStaticParams().length).toBe(18);
  });

  it("sert un PNG en cache pour 4x3 et 1x1", async () => {
    for (const format of ["4x3", "1x1"]) {
      const rep = await appel("audit", format);
      expect(rep.status).toBe(200);
      expect(rep.headers.get("content-type")).toBe("image/png");
      expect(rep.headers.get("cache-control")).toMatch(/max-age|s-maxage/);
    }
  });

  it("format inconnu : 404, jamais un rendu", async () => {
    const rep = await appel("audit", "../../etc");
    expect(rep.status).toBe(404);
  });

  it("rubrique inconnue : repli sur « generale », sans erreur", async () => {
    const rep = await appel("n-importe-quoi", "4x3");
    expect(rep.headers.get("content-type")).toBe("image/png");
  });
});
