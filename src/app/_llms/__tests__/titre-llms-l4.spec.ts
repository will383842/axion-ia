import { describe, expect, it } from "vitest";
import { precisionLieu } from "@/lib/equipe/departements";
import { titreLlms } from "../collaborateurs";

const nantes = { nom: "Camille", accord: "f" as const, ville: "Nantes", departement: "44" };
const masquee = { nom: "Camille", accord: "f" as const, departement: "44" };

describe("llms.txt : lieu des collaborateurs", () => {
  it("llms.txt : « (Loire-Atlantique, Pays de la Loire) » ; masquée : rien en plus", () => {
    expect(titreLlms(nantes)).toMatch(/Nantes \(Loire-Atlantique, Pays de la Loire\) — intervient/);
    // Ville masquée : pas de précision de ville ; la région et ses grandes villes restent (G9).
    expect(titreLlms(masquee)).not.toContain("(Loire-Atlantique");
    expect(titreLlms(masquee)).toContain(
      "dans la Loire-Atlantique — intervient dans toute la région Pays de la Loire",
    );
    expect(precisionLieu("zz")).toBeNull();
  });
  it("Paris (75) : jamais « Paris (Paris, Île-de-France) »", () => {
    const paris = { nom: "Camille", accord: "f" as const, ville: "Paris", departement: "75" };
    expect(titreLlms(paris)).toMatch(/à Paris \(Île-de-France\) — intervient/);
    expect(titreLlms(nantes)).toMatch(
      /toute la région Pays de la Loire : Nantes, Angers, Le Mans, Saint-Nazaire, La Roche-sur-Yon\.$/,
    );
    expect(titreLlms(paris)).not.toContain("Paris, Île-de-France");
    expect(precisionLieu("75", "Paris")).toBe("(Île-de-France)");
    expect(precisionLieu("44", "Nantes")).toBe("(Loire-Atlantique, Pays de la Loire)");
  });
});
