import { describe, expect, it } from "vitest";
import { buildPersonCollaborateurJsonLd } from "@/lib/seo/collaborateur-jsonld";
import { libelleLieuComplet, nomRegionDuDepartement } from "../departements";
import { metaFicheV2, titreFicheV2 } from "../depuis-membre";
import { phraseLieu } from "../presence";

const nantes = { nom: "Camille", accord: "f" as const, ville: "Nantes", departement: "44" };
const masquee = { nom: "Camille", accord: "f" as const, departement: "44" };

describe("L4 : lieu complet (ville, département, région)", () => {
  it("libellé : Nantes → Loire-Atlantique (44), Pays de la Loire", () => {
    expect(libelleLieuComplet("Nantes", "44")).toBe(
      "Nantes, Loire-Atlantique (44), Pays de la Loire",
    );
    expect(libelleLieuComplet("Paris", "75")).toBe("Paris (75), Île-de-France");
    expect(libelleLieuComplet("Nantes", null)).toBe("Nantes");
    expect(nomRegionDuDepartement("99")).toBeNull();
  });
  it("phraseLieu porte département et région ; ville masquée : département seul", () => {
    expect(phraseLieu("Camille", { ville: "Nantes", departement: "44" })).toContain(
      "Nantes, Loire-Atlantique (44), Pays de la Loire",
    );
    const seul = phraseLieu("Camille", { departement: "44" }) ?? "";
    expect(seul).toContain("Loire-Atlantique");
    expect(seul).not.toContain("Pays de la Loire");
  });
  it("titre ≤ 60 avec le département ; méta ≤ 155 avec département et région, sans mot coupé", () => {
    const t = titreFicheV2(nantes);
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t).toContain("Loire-Atlantique");
    const m = metaFicheV2(nantes);
    expect(m.length).toBeLessThanOrEqual(155);
    expect(m).toContain("Loire-Atlantique (44)");
    expect(m).toContain("Pays de la Loire");
    expect(m.endsWith(".")).toBe(true);
    const longue = metaFicheV2({
      ...nantes,
      nom: "Marie-Charlotte",
      ville: "Saint-Rémy-lès-Chevreuse",
      departement: "78",
    });
    expect(longue.length).toBeLessThanOrEqual(155);
    expect(longue.endsWith(".")).toBe(true);
  });
  it("ville masquée : département seul dans titre et méta", () => {
    expect(titreFicheV2(masquee)).toContain("Loire-Atlantique");
    const m = metaFicheV2(masquee);
    expect(m).toContain("Loire-Atlantique");
    expect(m).not.toContain("Pays de la Loire");
  });
  it("JSON-LD : City → département → région ; areaServed ville, département, région, France ; pas d'adresse", () => {
    const fiche = {
      ...nantes,
      slug: "camille-nantes",
      categorie: "apporteur",
      fonction: "x",
      reponseQui: "y",
      afficherSurCarte: false,
    } as never;
    const noeud = buildPersonCollaborateurJsonLd(fiche, {
      v2: { secteurs: [], langues: [] },
      liens: {},
    } as never) as Record<string, unknown>;
    expect(noeud.workLocation).toEqual({
      "@type": "City",
      name: "Nantes",
      containedInPlace: {
        "@type": "AdministrativeArea",
        name: "Loire-Atlantique",
        containedInPlace: { "@type": "AdministrativeArea", name: "Pays de la Loire" },
      },
    });
    expect((noeud.areaServed as Array<{ name: string }>).map((z) => z.name)).toEqual([
      "Nantes",
      "Loire-Atlantique",
      "Pays de la Loire",
      "France",
    ]);
    expect(JSON.stringify(noeud)).not.toContain("PostalAddress");
  });
});
