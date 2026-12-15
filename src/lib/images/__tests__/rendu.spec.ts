// @vitest-environment node
import { describe, expect, it } from "vitest";

import { rendreImage } from "..";
import { TOUTES_LES_FIXTURES } from "../fixtures";
import { FORMATS, NOMS_FORMATS } from "../formats";
import { CACHE_NON_VERSIONNE, CACHE_VERSIONNE } from "../cache";
import { ROLES } from "../regles";

import { dimensionsPng } from "./aide";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("rendu PNG", () => {
  it("chaque rôle a au moins une fixture", () => {
    for (const role of ROLES)
      expect(
        TOUTES_LES_FIXTURES.some((f) => f.role === role),
        role,
      ).toBe(true);
  });

  it("échauffement (polices, WASM)", async () => {
    await (await rendreImage("marque", {})).arrayBuffer();
  }, 30_000);

  it.each(TOUTES_LES_FIXTURES.map((f) => [`${f.role}/${f.nom}`, f] as const))(
    "%s : PNG 1200 × 675 en moins de 2 s",
    async (_nom, f) => {
      const debut = performance.now();
      const reponse = await rendreImage(f.role, f.donnees as never);
      const octets = Buffer.from(await reponse.arrayBuffer());
      expect(performance.now() - debut).toBeLessThan(2000);
      expect(reponse.status).toBe(200);
      expect(reponse.headers.get("content-type")).toBe("image/png");
      expect(octets.subarray(0, 4).equals(PNG)).toBe(true);
      expect(dimensionsPng(octets)).toEqual({ l: 1200, h: 675 });
    },
    15_000,
  );

  it.each(NOMS_FORMATS)(
    "format %s : dimensions exactes",
    async (format) => {
      for (const f of [
        TOUTES_LES_FIXTURES.find((x) => x.role === "collaborateur")!,
        TOUTES_LES_FIXTURES.find((x) => x.role === "article")!,
      ]) {
        const debut = performance.now();
        const octets = Buffer.from(
          await (await rendreImage(f.role, f.donnees as never, format)).arrayBuffer(),
        );
        // 2 s pour le format de référence 1200 × 675 ; proportionnel à la surface au-delà
        // (le story fait 2,5 fois plus de pixels : 2 s fixes y mesuraient le runner).
        const budget = 2000 * Math.max(1, (FORMATS[format].l * FORMATS[format].h) / (1200 * 675));
        expect(performance.now() - debut).toBeLessThan(budget);
        expect(dimensionsPng(octets)).toEqual({ l: FORMATS[format].l, h: FORMATS[format].h });
      }
    },
    30_000,
  );

  it("données interdites ou invalides : carte « marque » neutre, jamais d'erreur", async () => {
    for (const donnees of [
      { titre: "Nos apporteurs partout" },
      { titre: 42 },
      null,
      undefined,
      "x",
    ]) {
      const reponse = await rendreImage("service", donnees as never);
      expect(dimensionsPng(Buffer.from(await reponse.arrayBuffer()))).toEqual({ l: 1200, h: 675 });
    }
  });

  it("en-têtes de cache : versionné = immuable, sinon revalidation", async () => {
    expect(
      (await rendreImage("marque", {}, "partage", { versionnee: true })).headers.get(
        "cache-control",
      ),
    ).toBe(CACHE_VERSIONNE);
    expect((await rendreImage("marque", {})).headers.get("cache-control")).toBe(
      CACHE_NON_VERSIONNE,
    );
  });
});
