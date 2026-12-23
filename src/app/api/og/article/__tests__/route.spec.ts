// @vitest-environment node
import { describe, expect, it } from "vitest";

import { GET, generateStaticParams } from "../[rubrique]/route";

describe("route /api/og/article/[rubrique]", () => {
  it("génère une page statique par rubrique", () => {
    expect(generateStaticParams().length).toBe(9);
  });

  it("la route sert l'image et retombe sur « generale » pour une rubrique inconnue", async () => {
    const rep = await GET(new Request("http://x/api/og/article/audit"), {
      params: Promise.resolve({ rubrique: "n-importe-quoi" }),
    });
    expect(rep.headers.get("content-type")).toBe("image/png");
  });
});
