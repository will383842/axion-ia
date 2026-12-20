/**
 * F147 — ville-hub-copy, interrupteur CONTENU_GUIDE_CONVICTION_V1 ÉTEINT : comportement exact
 * d'avant la PR (aucun rejet de doctrine, prompt sans section « chiffres vérifiés »).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../kb/chiffres-verifies", async (orig) => ({
  ...(await orig<typeof import("../../kb/chiffres-verifies")>()),
  sectionChiffresVerifies: () => "\n## CHIFFRES VÉRIFIÉS (test)\n- 12 % : exemple (Insee)\n",
}));

const generate = vi.fn();
const upsert = vi.fn(async (..._a: unknown[]) => ({}));
const checkDoctrineMock = vi.fn();

vi.mock("../../providers/provider-router", () => ({
  generate: (...a: unknown[]) => generate(...a),
}));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("../../quality/doctrine-check", () => ({
  checkDoctrine: (...a: unknown[]) => checkDoctrineMock(...a),
}));
vi.mock("@/content/villes", () => ({
  getVille: vi.fn(async () => ({
    slug: "lyon",
    nameFr: "Lyon",
    region: "Auvergne-Rhône-Alpes",
    departement: "69",
    inseeCode: "69123",
    population: 520000,
    geo: { lat: 45.7, lon: 4.8 },
  })),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []) },
    generatedVilleCopy: { upsert: (...a: unknown[]) => upsert(...a) },
  },
}));

import { buildUserPrompt, generateVilleHubCopy } from "../ville-hub-copy";

const mot = (n: number) => Array.from({ length: n }, () => "mot").join(" ");
const SORTIE = JSON.stringify({
  pitchFr: `Axion-IA à Lyon ${mot(30)}`,
  directAnswerFr: `Réponse directe Lyon ${mot(40)}`,
  ecosystemFr: `Écosystème lyonnais ${mot(30)}`,
  distancesFr: `Distances Lyon Part-Dieu ${mot(10)}`,
  topSectorsNaf: ["Services", "Commerce", "Industrie"],
  servicesContext: Object.fromEntries(
    ["audit", "interventions", "implementation", "unAUn"].map((k) => [
      k,
      { fr: `Service ${k} à Lyon ${mot(15)}` },
    ]),
  ),
  faqGeolocalisee: Array.from({ length: 4 }, (_, i) => ({
    q: `Question numéro ${i} sur Lyon ?`,
    a: `Réponse ${i} ${mot(25)}`,
  })),
});

const ville = {
  slug: "lyon",
  nameFr: "Lyon",
  region: "Auvergne-Rhône-Alpes",
  departement: "69",
  inseeCode: "69123",
  population: 520000,
  geo: { lat: 45.7, lon: 4.8 },
} as unknown as Parameters<typeof buildUserPrompt>[0];

describe("ville-hub-copy : interrupteur éteint", () => {
  const sauve = process.env.CONTENU_GUIDE_CONVICTION_V1;
  beforeEach(() => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "false";
    generate.mockReset();
    upsert.mockClear();
    checkDoctrineMock.mockReset();
    generate.mockResolvedValue({
      output: SORTIE,
      costUsd: 0.001,
      model: "m",
      tokensInput: 1,
      tokensOutput: 1,
    });
    checkDoctrineMock.mockResolvedValue({
      passed: false,
      blockingViolations: [{ pattern: "garanti", reason: "test" }],
    });
  });
  afterEach(() => {
    if (sauve === undefined) delete process.env.CONTENU_GUIDE_CONVICTION_V1;
    else process.env.CONTENU_GUIDE_CONVICTION_V1 = sauve;
  });

  it("une passe que checkDoctrine refuserait est quand même enregistrée", async () => {
    const r = await generateVilleHubCopy({ villeSlug: "lyon" } as never);
    expect(r.output.pitchFr).toContain("Axion-IA à Lyon");
    expect(checkDoctrineMock).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("allumé : la même passe est rejetée (« aucune passe valide »)", async () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    await expect(generateVilleHubCopy({ villeSlug: "lyon" } as never)).rejects.toThrow(
      /aucune passe valide/,
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it("le prompt est identique à celui de main (extrait figé), sans chiffres vérifiés", () => {
    const prompt = buildUserPrompt(ville, "KB", "", "");
    expect(prompt).not.toContain("CHIFFRES VÉRIFIÉS");
    // Extrait de main : « Tarifs » puis une ligne vide puis « CONTRAINTES STRICTES ».
    expect(prompt).toMatch(/## Tarifs Axion-IA\n[\s\S]+\n\n## CONTRAINTES STRICTES \(word counts/);
    expect(prompt).not.toMatch(/\n\n\n## CONTRAINTES/);
  });

  it("allumé : la section chiffres vérifiés est ajoutée", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    expect(buildUserPrompt(ville, "KB", "", "")).toContain("## CHIFFRES VÉRIFIÉS");
  });
});
