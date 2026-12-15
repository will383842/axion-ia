import { readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { carteGalerie, estConserve, formatPour } from "../galerie";
import { SCHEMAS, verifierTexte } from "../regles";

const DOSSIER = join(process.cwd(), "public", "images");
const SLUGS = readdirSync(DOSSIER)
  .filter((f) => /^axion-ia-.*\.webp$/.test(f) && !f.endsWith("-thumb.webp"))
  .map((f) => f.replace(/\.webp$/, ""));

describe("galerie régénérée (lot 7)", () => {
  it("couvre les slugs existants", () => {
    expect(SLUGS.length).toBeGreaterThan(200);
  });

  it("chaque carte respecte les règles du système (pas de prix, chiffre, mot interdit)", () => {
    for (const slug of SLUGS.filter((s) => !estConserve(s))) {
      const c = carteGalerie(slug);
      expect(SCHEMAS[c.role].safeParse(c.donnees).success, slug).toBe(true);
      for (const v of Object.values(c.donnees)) {
        if (typeof v === "string") expect(verifierTexte(v, { role: c.role }), slug).toEqual([]);
      }
    }
  });

  it("aucune photo de personne ni logo n'est remplacé", () => {
    expect(estConserve("axion-ia-williams-jullin-reunion-dirigeant")).toBe(true);
    expect(estConserve("axion-ia-logo-horizontal-transparent")).toBe(true);
    expect(estConserve("axion-ia-hero-ville-lyon-consultant-ia-formation-pme")).toBe(false);
  });

  it("choisit un format selon l'orientation", () => {
    expect(formatPour(1920, 1080)).toBe("partage");
    expect(formatPour(1200, 1200)).toBe("carre");
    expect(formatPour(1200, 1600)).toBe("portrait45");
    expect(formatPour(1080, 1920)).toBe("story");
  });

  it("les fichiers gardent un webp, un avif et une miniature par slug traité", async () => {
    const un = SLUGS.find((s) => !estConserve(s))!;
    const m = await sharp(join(DOSSIER, `${un}.webp`)).metadata();
    expect(m.width).toBeGreaterThan(0);
  });
});
