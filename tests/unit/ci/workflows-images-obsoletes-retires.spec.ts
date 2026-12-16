// P-images-7 : deux workflows manuels sont retirés. `indexnow-images.yml` soumettait des adresses de
// sitemaps à IndexNow (hors spécification) avec 6 URL sur 10 en 404, et seul lui utilisait SSH root ;
// `gsc-submit-image-sitemaps.yml` soumettait 2 sitemaps sur les 4 annoncés. Le plan général est soumis
// par `gsc-submit-main-sitemap.yml`. Ce test refuse leur retour et tout appel qui les viserait encore.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RETIRES = ["indexnow-images.yml", "gsc-submit-image-sitemaps.yml"];
const DOSSIER = ".github/workflows";

describe("workflows images obsolètes", () => {
  it.each(RETIRES)("%s n'existe plus", (nom) => {
    expect(existsSync(join(DOSSIER, nom))).toBe(false);
  });

  it("aucun workflow ne les appelle ni ne les cite", () => {
    const fautes: string[] = [];
    for (const f of readdirSync(DOSSIER).filter((n) => /\.ya?ml$/.test(n))) {
      const texte = readFileSync(join(DOSSIER, f), "utf8");
      for (const r of RETIRES) {
        const nu = r.replace(/\.yml$/, "");
        // le commentaire historique de gsc-submit-main-sitemap.yml est le seul renvoi toléré
        if (f === "gsc-submit-main-sitemap.yml") continue;
        if (texte.includes(nu)) fautes.push(`${f} cite ${r}`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it("le workflow du plan général reste en place", () => {
    expect(existsSync(join(DOSSIER, "gsc-submit-main-sitemap.yml"))).toBe(true);
    expect(existsSync(join(DOSSIER, "daily-indexnow-resubmit.yml"))).toBe(true);
  });
});
