import { afterEach, describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { jobOffer: { findMany } } }));
import { compterOffresSansLieu } from "../offres-sans-lieu";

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
});
