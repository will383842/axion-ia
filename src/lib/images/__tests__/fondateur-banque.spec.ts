// @vitest-environment node
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PHOTOS_FONDATEUR as BANQUE_DE_LA_PAGE } from "@/lib/equipe/photo-fondateur";
import { PHOTOS_FONDATEUR, PORTRAIT_PAR_DEFAUT_SRC } from "@/lib/equipe/photo-fondateur-banque";

import { altImage, rendreImage } from "..";
import { portraitFondateur } from "../roles/fondateur";
import { dimensionsImage } from "./aide";

const RACINE = process.cwd();

describe("carte fondateur : la banque existante, pas une copie", () => {
  it("la banque de la page « Qui dirige » et celle des cartes sont le MÊME objet", () => {
    expect(BANQUE_DE_LA_PAGE).toBe(PHOTOS_FONDATEUR);
  });

  it("aucun doublon de la banque dans le module d'images", () => {
    expect(() => statSync(join(RACINE, "src/lib/images/photos-fondateur.ts"))).toThrow();
    const source = readFileSync(join(RACINE, "src/lib/images/roles/fondateur.tsx"), "utf8");
    expect(source).toContain("photo-fondateur-banque");
    expect(source).not.toMatch(/williams-jullin-portrait-\d/);
  });

  it("même clé, même portrait ; l'alt décrit la photo servie ; les fichiers existent", () => {
    const a = portraitFondateur("implantations/lyon");
    expect(portraitFondateur("implantations/lyon")).toEqual(a);
    const entree = PHOTOS_FONDATEUR.find((p) => p.src800 === a.src);
    expect(entree).toBeDefined();
    expect(a.alt).toBe(entree!.alt);
    expect(altImage("fondateur", { cle: "implantations/lyon" })).toBe(a.alt);
    for (const p of PHOTOS_FONDATEUR) {
      expect(statSync(join(RACINE, "public", p.src800)).isFile(), p.src800).toBe(true);
    }
    expect(statSync(join(RACINE, "public", PORTRAIT_PAR_DEFAUT_SRC)).isFile()).toBe(true);
  });

  it("les clés se répartissent sur plusieurs portraits", () => {
    const vus = new Set(Array.from({ length: 40 }, (_, i) => portraitFondateur(`page-${i}`).src));
    expect(vus.size).toBeGreaterThan(2);
  });

  it("alt cohérent : aucune contradiction « dirigeante » / « dirigeant »", () => {
    const alts = [portraitFondateur(undefined).alt, ...PHOTOS_FONDATEUR.map((p) => p.alt)];
    for (const a of alts) expect(a).not.toMatch(/dirigeante/i);
    expect(alts.every((a) => a.includes("Williams Jullin"))).toBe(true);
  });

  it("clé invalide : carte « marque » neutre", async () => {
    const r = await rendreImage("fondateur", { cle: "../../etc" } as never);
    expect(r.headers.get("cache-control")).not.toContain("immutable");
  });

  it("carte rendue : 1200 × 675 sous 300 Ko, avec et sans clé", async () => {
    for (const donnees of [{}, { cle: "implantations/lyon" }]) {
      const r = await rendreImage("fondateur", donnees);
      const o = Buffer.from(await r.arrayBuffer());
      expect(o.length).toBeLessThanOrEqual(300 * 1024);
      expect(await dimensionsImage(o)).toEqual({ l: 1200, h: 675 });
    }
  }, 30_000);
});
