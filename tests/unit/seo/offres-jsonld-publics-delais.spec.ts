// Fiche corr-offres-jsonld : le JSON-LD des offres lit ses publics dans la source unique
// et n'annonce aucun délai chiffré (R6, R8, R9, R10).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OFFRE_JOURNEE_IA } from "@/content/offre";
import { buildJourneeIaServiceJsonLd } from "@/lib/seo/journee-ia-service";

const lire = (p: string): string => readFileSync(join(process.cwd(), p), "utf-8");

describe("JSON-LD des offres : publics et délais", () => {
  it("le Service Journée IA lit la cible de l'offre, sans « PME et TPE » ni « pour PME »", () => {
    const txt = JSON.stringify(buildJourneeIaServiceJsonLd());
    expect(txt).toContain(OFFRE_JOURNEE_IA.cible.libelle);
    expect(txt).not.toMatch(/PME et TPE|pour PME/);
    expect(txt).not.toContain("totalTime");
  });

  it("le Service Cartographie lit la cible de l'offre (source du JSON-LD)", () => {
    const t = lire("src/app/[locale]/cartographie/jsonld.ts");
    expect(t).toContain("OFFRE_JOURNEE_IA.cible.libelle");
    expect(t).not.toMatch(/PME et TPE|totalTime/);
  });

  it("les pages ville n'émettent plus de totalTime pour l'audit ni la mise en place", () => {
    const t = lire("src/lib/seo/ville-service-jsonld.ts");
    expect(t).not.toMatch(/"P5D"|"P4W"/);
  });

  it("aucune heure de déroulé (R6) dans la Cartographie, le prix de l'audit et la page ville", () => {
    for (const f of [
      "src/app/[locale]/cartographie/contenu.ts",
      "src/app/[locale]/prix-audit-ia/contenu.ts",
      "src/app/[locale]/implantations/[region]/[ville]/page.tsx",
    ]) {
      const t = lire(f);
      expect(t, f).not.toMatch(/9 h – 12|2 à 4 h|de 2 à 4 h/);
    }
  });

  it("le prix d'audit lit l'effectif cible dans la source unique", () => {
    expect(lire("src/app/[locale]/prix-audit-ia/contenu.ts")).toContain("EFFECTIF_CIBLE");
  });
});
