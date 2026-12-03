// @vitest-environment node
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { construireManifeste } = require("../../../../scripts/image-bank/manifeste-volume.cjs");

describe("construireManifeste", () => {
  it("relie chaque fichier au slug de son dossier et écarte les dossiers sans fiche", () => {
    const { manifeste, sansFiche } = construireManifeste(
      ["a/image-lg.webp", "a/thumb.webp", "b/image-lg.webp"],
      new Map([["a", "slug-a"]]),
    );
    expect(manifeste).toEqual({ "a/image-lg.webp": "slug-a", "a/thumb.webp": "slug-a" });
    expect(sansFiche).toEqual(["b/image-lg.webp"]);
  });
});
