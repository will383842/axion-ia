// @vitest-environment node
import { describe, expect, it } from "vitest";

import { rendreImage } from "..";
import { OCTETS_MAX } from "../borne";
import { TOUTES_LES_FIXTURES } from "../fixtures";
import { FORMATS, NOMS_FORMATS } from "../formats";
import { CACHE_NON_VERSIONNE, CACHE_VERSIONNE } from "../cache";
import { ROLES } from "../regles";

import { dimensionsImage } from "./aide";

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
    "%s : image 1200 × 675 sous 300 Ko",
    async (_nom, f) => {
      const reponse = await rendreImage(f.role, f.donnees as never);
      const octets = Buffer.from(await reponse.arrayBuffer());
      expect(reponse.status).toBe(200);
      expect(octets.length).toBeLessThanOrEqual(OCTETS_MAX);
      const type = reponse.headers.get("content-type");
      expect(["image/png", "image/jpeg"]).toContain(type);
      if (type === "image/png") expect(octets.subarray(0, 4).equals(PNG)).toBe(true);
      expect(await dimensionsImage(octets)).toEqual({ l: 1200, h: 675 });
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
        const octets = Buffer.from(
          await (await rendreImage(f.role, f.donnees as never, format)).arrayBuffer(),
        );
        expect(octets.length).toBeLessThanOrEqual(OCTETS_MAX);
        expect(await dimensionsImage(octets)).toEqual({
          l: FORMATS[format].l,
          h: FORMATS[format].h,
        });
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
      expect(await dimensionsImage(Buffer.from(await reponse.arrayBuffer()))).toEqual({
        l: 1200,
        h: 675,
      });
    }
  }, 30_000);

  it("en-têtes de cache : versionné = immuable, sinon revalidation", async () => {
    expect(
      (await rendreImage("marque", {}, "partage", { versionnee: true })).headers.get(
        "cache-control",
      ),
    ).toBe(CACHE_VERSIONNE);
    expect((await rendreImage("marque", {})).headers.get("cache-control")).toBe(
      CACHE_NON_VERSIONNE,
    );
  }, 30_000);

  it("repli (signature fausse, données refusées) : jamais de cache immuable", async () => {
    const explicite = await rendreImage("marque", {}, "partage", { versionnee: true, repli: true });
    expect(explicite.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
    const refuse = await rendreImage("service", { titre: "Nos apporteurs partout" }, "partage", {
      versionnee: true,
    });
    expect(refuse.headers.get("cache-control")).toBe(CACHE_NON_VERSIONNE);
  }, 30_000);
});
