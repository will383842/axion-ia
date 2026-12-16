import { afterEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { jobOffer: { findMany } } }));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteurs-lecture", () => ({
  lireEtatsEntree: async () => ({ formulaire_freelance: true, nature_offre: true }),
}));
import { compterOffresSansLieu, offreAUnLieu } from "../offres-sans-lieu";

describe("compterOffresSansLieu", () => {
  afterEach(() => {
    delete process.env.JSONLD_VALIDATEUR_ENABLED;
    findMany.mockReset();
    vi.restoreAllMocks();
  });

  it("drapeau coupé : null, aucune requête", async () => {
    expect(await compterOffresSansLieu()).toBeNull();
    expect(findMany).not.toHaveBeenCalled();
  });

  it("drapeau actif : compte les offres sans ville ni lieux multiples", async () => {
    process.env.JSONLD_VALIDATEUR_ENABLED = "true";
    vi.spyOn(console, "warn").mockImplementation(() => {});
    findMany.mockResolvedValue([
      { jobLocations: null },
      { jobLocations: [] },
      { jobLocations: [{ city: "Lyon" }] },
    ]);
    expect(await compterOffresSansLieu()).toBe(2);
  });

  it("compte une mission freelance non distante avec jobLocations mais sans city", async () => {
    process.env.JSONLD_VALIDATEUR_ENABLED = "true";
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const base = { workMode: "onsite", city: null, jobLocations: [{ city: "Lyon" }] };
    findMany.mockResolvedValue([
      {
        ...base,
        natureCollaboration: "freelance",
        slug: "x",
        titleFr: "Formateur",
        employmentType: "CONTRACTOR",
      },
      {
        ...base,
        natureCollaboration: "salarie",
        slug: "y",
        titleFr: "Chargé",
        employmentType: "FULL_TIME",
      },
    ]);
    expect(await compterOffresSansLieu()).toBe(1);
  });
});

describe("offreAUnLieu", () => {
  const o = (x: object) => ({ workMode: "onsite", city: null, jobLocations: null, ...x }) as never;
  it("ville, distance ou lieux multiples : un lieu", () => {
    expect(offreAUnLieu(o({ city: "Lyon" }))).toBe(true);
    expect(offreAUnLieu(o({ workMode: "remote" }))).toBe(true);
    expect(offreAUnLieu(o({ jobLocations: [{ city: "Nice" }] }))).toBe(true);
  });
  it("rien : pas de lieu ; freelance : jobLocations ne compte pas", () => {
    expect(offreAUnLieu(o({}))).toBe(false);
    expect(
      offreAUnLieu(o({ jobLocations: [{ city: "Nice" }] }), { formateurFreelance: true }),
    ).toBe(false);
  });
});
