import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
type Ligne = Record<string, unknown>;
type Ecriture = { where: Ligne; create: Ligne; update: Ligne };
const h = vi.hoisted(() => ({
  generate: vi.fn(),
  upsert: vi.fn(async (_a: Ecriture) => ({})),
  findFirst: vi.fn(),
  ville: {
    slug: "ville-test",
    nameFr: "Ville-Test",
    region: "Région",
    departement: "00",
    inseeCode: "00000",
    population: 50000,
    geo: { lat: 45, lon: 4 },
  },
}));
vi.mock("../../providers/provider-router", () => ({ generate: h.generate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));
vi.mock("@/content/villes", () => ({ getVille: () => h.ville }));
vi.mock("@/content/villes/index", () => ({ getVille: () => h.ville }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []) },
    bannedPhrase: { findMany: vi.fn(async () => []) },
    generatedVilleCopy: { upsert: h.upsert, findFirst: h.findFirst },
  },
}));
import { generateVilleHubCopy } from "../../generators/ville-hub-copy";
import { generateVilleEconomicData } from "../../generators/landing-ville-economic-data";
import { resolveVilleWithCopy } from "@/content/villes/resolve-with-copy";
const mots = (d: string, n: number) =>
  `${d} ${Array.from({ length: n }, () => "texte").join(" ")}.`;
const COPIE = {
  pitchFr: mots("Pitch", 40),
  directAnswerFr: mots("Réponse", 65),
  ecosystemFr: mots("Tissu", 48),
  distancesFr: mots("Distances", 20),
  topSectorsNaf: ["Services", "Commerce", "Industrie"],
  servicesContext: Object.fromEntries(
    ["audit", "interventions", "implementation", "unAUn"].map((k) => [
      k,
      { fr: mots(`Service ${k}`, 28) },
    ]),
  ),
  faqGeolocalisee: Array.from({ length: 4 }, (_, i) => ({
    q: `Question numéro ${i + 1} sur la ville ?`,
    a: mots(`Réponse ${i + 1}`, 40),
  })),
};
const rep = (o: unknown) => ({
  output: JSON.stringify(o),
  model: "modele-factice",
  costUsd: 0.001,
  tokensInput: 1,
  tokensOutput: 2,
});
beforeEach(() => {
  vi.stubEnv("CONTENU_GUIDE_CONVICTION_V1", "false");
  h.generate.mockReset();
  h.upsert.mockClear();
  h.findFirst.mockReset();
});
afterEach(() => vi.unstubAllEnvs());
describe("ville-hub-copy", () => {
  const lancer = () => generateVilleHubCopy({ villeSlug: "ville-test" } as never);
  it("copie conforme : une passe, note 100, ligne « generated » complète", async () => {
    h.generate.mockResolvedValue(rep(COPIE));
    const r = await lancer();
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(r.qualityScore).toBe(100);
    expect(r.output).toEqual(COPIE);
    const { create, update, where } = h.upsert.mock.calls[0]![0];
    expect(where).toEqual({ villeSlug: "ville-test" });
    const { servicesContext, faqGeolocalisee, ...plats } = COPIE;
    for (const l of [create, update])
      expect(l).toMatchObject({
        ...plats,
        servicesContextJson: servicesContext,
        faqGeolocaliseeJson: faqGeolocalisee,
        status: "generated",
        qualityScore: 100,
      });
    expect(update).toMatchObject({ reviewedAt: null, reviewedBy: null });
  });
  it.each([
    ["champ absent", { ...COPIE, pitchFr: undefined }],
    ["service absent", { ...COPIE, servicesContext: { audit: COPIE.servicesContext.audit } }],
    ["3 questions", { ...COPIE, faqGeolocalisee: COPIE.faqGeolocalisee.slice(0, 3) }],
    ["7 questions", { ...COPIE, faqGeolocalisee: Array(7).fill(COPIE.faqGeolocalisee[0]) }],
    ["2 secteurs", { ...COPIE, topSectorsNaf: ["Aa", "Bb"] }],
    ["pitch trop long", { ...COPIE, pitchFr: "x".repeat(551) }],
  ])("%s : refusé, rien n'est enregistré", async (_n, mauvais) => {
    h.generate.mockResolvedValue(rep(mauvais));
    await expect(lancer()).rejects.toThrow(/aucune passe valide/);
    expect(h.upsert).not.toHaveBeenCalled();
  });
  it.each(["notre antenne", "présence locale", "en partenariat avec"])(
    "« %s » coûte 10 points",
    async (f) => {
      h.generate.mockResolvedValue(rep({ ...COPIE, ecosystemFr: `${COPIE.ecosystemFr} ${f}` }));
      expect((await lancer()).qualityScore).toBe(90);
    },
  );
  it("ce qui est enregistré est ce que la page ville relit", async () => {
    h.generate.mockResolvedValue(rep(COPIE));
    await lancer();
    h.findFirst.mockResolvedValue(h.upsert.mock.calls[0]![0].create);
    const v = await resolveVilleWithCopy("ville-test");
    expect(h.findFirst.mock.calls[0]![0].where).toEqual({
      villeSlug: "ville-test",
      status: "approved",
    });
    expect(v?.copy).toMatchObject({
      pitchFr: COPIE.pitchFr,
      directAnswerFr: COPIE.directAnswerFr,
      ecosystemFr: COPIE.ecosystemFr,
      distancesFr: COPIE.distancesFr,
      topSectorsNaf: COPIE.topSectorsNaf,
      faqGeolocalisee: COPIE.faqGeolocalisee,
    });
    expect(Object.keys(v!.copy!.servicesContext!).sort()).toEqual([
      "audit",
      "implementation",
      "interventions",
      "unAUn",
    ]);
    h.findFirst.mockResolvedValue(null);
    expect((await resolveVilleWithCopy("ville-test"))?.copy).toBeUndefined();
  });
});
describe("landing-ville-economic-data", () => {
  const E = {
    topSectorsNaf: [1, 2, 3, 4].map((rank) => ({
      naf: `6${rank}`,
      label: `Secteur ${rank}`,
      rank,
    })),
    grandsGroupesImplantes: [
      { nom: "Alpha", secteur: "industrie" },
      { nom: "Beta", secteur: "services" },
    ],
    grandesEcolesEtUniversites: [{ nom: "École Z", type: "type-inconnu" }],
    distances: { gareTgv: { nom: "Gare", distanceKm: 3 } },
    communesBassin: ["aa", "bb", "cc", "dd"].map((s) => ({ slug: s, nameFr: s })),
    kbSectorTags: ["industrie", "commerce"],
  };
  const lancer = () =>
    generateVilleEconomicData({
      villeSlug: "ville-test",
      nameFr: "Ville-Test",
      regionFr: "R",
      departmentFr: "D",
      population: 1,
      inseeCode: "00000",
    });
  it("clés, provenance et valeurs de repli", async () => {
    h.generate.mockResolvedValue(rep(E));
    const r = await lancer();
    const d = r!.data;
    expect(Object.keys(d).sort()).toEqual([
      "communesBassin",
      "distances",
      "grandesEcolesEtUniversites",
      "grandsGroupesImplantes",
      "incubateursAccelerateurs",
      "kbSectorTags",
      "lastReviewedOn",
      "polesCompetitivite",
      "polesRechercheRD",
      "reviewedBy",
      "topSectorsNaf",
      "zonesActivitesParcs",
    ]);
    expect(d.reviewedBy).toBe("llm-generator:landing-ville-economic-data@1.0");
    expect(d.grandesEcolesEtUniversites![0]!.type).toBe("autre");
    expect(d.grandsGroupesImplantes![0]!.typeImplantation).toBe("site_majeur");
    for (const l of [
      d.topSectorsNaf,
      d.grandsGroupesImplantes,
      d.grandesEcolesEtUniversites,
      d.communesBassin,
    ])
      for (const x of l!) {
        expect((x as { source?: string; verifiedOn?: string }).source).toBeTruthy();
        expect((x as { source?: string; verifiedOn?: string }).verifiedOn).toMatch(
          /^\d{4}-\d{2}-\d{2}/,
        );
      }
  });
  it("forme refusée à chaque passe : null", async () => {
    h.generate.mockResolvedValue(rep({ ...E, topSectorsNaf: [] }));
    expect(await lancer()).toBeNull();
    expect(h.generate).toHaveBeenCalledTimes(3);
  });
});
