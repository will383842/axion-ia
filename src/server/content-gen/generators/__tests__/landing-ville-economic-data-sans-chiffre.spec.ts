import { beforeEach, describe, expect, it, vi } from "vitest";

const prompts: string[] = [];
const sortie = {
  topSectorsNaf: [
    { naf: "62", label: "Services informatiques", rank: 1 },
    { naf: "47", label: "Commerce", rank: 2 },
    { naf: "41", label: "Construction", rank: 3 },
    { naf: "10", label: "Agroalimentaire", rank: 4 },
  ],
  grandsGroupesImplantes: [
    { nom: "Alpha SA", secteur: "industrie" },
    { nom: "Beta SA", secteur: "services" },
  ],
  grandesEcolesEtUniversites: [{ nom: "Université Z", type: "universite" }],
  distances: { gareTgv: { nom: "Gare", distanceKm: 3 }, metroOuTram: { lignes: 2 } },
  // Le modèle « désobéit » : il renvoie quand même des chiffres.
  statsInsee: { etablissementsActifs: 99999, creationsEntreprises: 5000, anneeReference: 2024 },
  communesBassin: [
    { slug: "a-a", nameFr: "AA", distanceKm: 4 },
    { slug: "b-b", nameFr: "BB" },
    { slug: "c-c", nameFr: "CC" },
    { slug: "d-d", nameFr: "DD" },
  ],
  kbSectorTags: ["tech-numerique", "commerce"],
};

vi.mock("../../providers/provider-router", () => ({
  generate: vi.fn(async (a: { userPrompt: string; systemPrompt: string }) => {
    prompts.push(a.systemPrompt + "\n" + a.userPrompt);
    return {
      output: JSON.stringify(sortie),
      model: "m",
      costUsd: 0,
      tokensInput: 1,
      tokensOutput: 1,
    };
  }),
}));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));

import { generateVilleEconomicData } from "../landing-ville-economic-data";

describe("landing-ville-economic-data : aucun chiffre d'établissements inventé", () => {
  beforeEach(() => {
    prompts.length = 0;
  });

  it("ne demande plus de nombre « plausible » au modèle", async () => {
    await generateVilleEconomicData({
      villeSlug: "x",
      nameFr: "X",
      regionFr: "R",
      departmentFr: "D",
      population: 1000,
      inseeCode: "01001",
    });
    const p = prompts.join("\n");
    expect(p).not.toMatch(/plausible/i);
    expect(p).not.toMatch(/ORDRE DE GRANDEUR/i);
    expect(p).not.toContain("etablissementsActifs");
    expect(p).not.toContain("creationsEntreprises");
  });

  it("ignore tout chiffre renvoyé quand même et n'estampille aucune stat", async () => {
    const r = await generateVilleEconomicData({
      villeSlug: "x",
      nameFr: "X",
      regionFr: "R",
      departmentFr: "D",
      population: 1000,
      inseeCode: "01001",
    });
    expect(r).not.toBeNull();
    expect(r!.data.statsInsee).toBeUndefined();
    expect(JSON.stringify(r!.data)).not.toContain("99999");
    expect(r!.data.distances?.metroOuTram).toBeUndefined();
    expect(r!.data.communesBassin?.every((c) => c.distanceKm === undefined)).toBe(true);
  });
});
