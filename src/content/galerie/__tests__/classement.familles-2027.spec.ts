import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FAMILLE_DES_IMAGES_2027, FAMILLES_TRANSFORMATION } from "@/content/galerie/classement";

const RACINE = process.cwd();
const lire = (dossier: string): { slug: string; famille?: string }[] =>
  JSON.parse(readFileSync(join(RACINE, "docs/image-bank", dossier, "fiches.json"), "utf8"));

describe("familles des 32 visuels transformation et architecte IA", () => {
  const fiches = [...lire("banque-transfo-2026-12"), ...lire("banque-archi-2026-12")];

  it("six familles déclarées, chacune utilisée", () => {
    expect(FAMILLES_TRANSFORMATION.map((f) => f.cle)).toEqual([
      "charges-couts",
      "marge-rentabilite",
      "chiffre-affaires-ventes",
      "productivite",
      "transformation",
      "architecture-ia",
    ]);
    const utilisees = new Set(Object.values(FAMILLE_DES_IMAGES_2027));
    for (const f of FAMILLES_TRANSFORMATION) expect(utilisees.has(f.cle), f.cle).toBe(true);
  });

  it("les 32 fiches sont classées, ni plus ni moins, dans la famille que porte leur fiche", () => {
    expect(fiches).toHaveLength(32);
    expect(Object.keys(FAMILLE_DES_IMAGES_2027).sort()).toEqual(fiches.map((f) => f.slug).sort());
    for (const f of fiches) expect(FAMILLE_DES_IMAGES_2027[f.slug], f.slug).toBe(f.famille);
  });

  it("chaque image classée a son fichier", () => {
    for (const slug of Object.keys(FAMILLE_DES_IMAGES_2027)) {
      expect(existsSync(join(RACINE, "public", "images", `${slug}.webp`)), slug).toBe(true);
    }
  });
});
