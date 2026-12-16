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

describe("filtrerNoms : seuls les noms que l'archive sait lister", () => {
  const { filtrerNoms } = require("../../../../scripts/image-bank/manifeste-volume.cjs");
  it("garde <nom>.webp sans espace ni saut de ligne, compte les autres WebP, ignore le reste", () => {
    expect(
      filtrerNoms("u", ["image-lg.webp", "a b.webp", "x\ny.webp", "image.avif", "Thumb_2.WEBP"]),
    ).toEqual({ fichiers: ["u/image-lg.webp"], horsFormat: 3 });
  });
});
