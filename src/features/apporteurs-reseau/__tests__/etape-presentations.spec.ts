// Passage quotidien : les présentations dont le rattachement a échoué sont reprises.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  rattacher: vi.fn(async (_id: string) => {}),
  liens: vi.fn(),
  candidatures: vi.fn(),
  fiches: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationContact: { findMany: h.liens },
    submission: { findMany: h.candidatures },
    apporteurReseau: { findMany: h.fiches },
  },
}));
vi.mock("../presentation-lien", () => ({ rattacherPresentation: h.rattacher }));

import { passerPresentations } from "../etape-presentations";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
  h.liens.mockResolvedValue([
    { submissionId: "s1", presenteId: null },
    { submissionId: "s2", presenteId: "f2" },
  ]);
  h.candidatures.mockResolvedValue([{ contactEmailHash: "h1" }]);
  h.fiches.mockResolvedValue([{ id: "f1" }]);
});
afterEach(() => vi.unstubAllEnvs());

describe("rattrapage des présentations", () => {
  it("la fiche d'une présentation non reliée est reprise, par sa candidature ou son adresse", async () => {
    await passerPresentations(new Date("2027-03-10T06:00:00Z"));
    expect(h.liens).toHaveBeenCalledWith(
      expect.objectContaining({ where: { coupeLe: null, presentateurId: { not: null } } }),
    );
    expect(h.candidatures).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ["s1"] } } }),
    );
    expect(h.fiches).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          effaceLe: null,
          OR: [
            { submissionId: { in: ["s1"] } },
            { emailHash: { in: ["h1"] } },
            // Déjà reliée et contresignée depuis peu : le contrôle « soi-même » est repris.
            {
              id: { in: ["f2"] },
              statut: "signe",
              signeParSocieteAt: { gte: new Date("2027-03-03T06:00:00Z") },
            },
          ],
        },
      }),
    );
    expect(h.rattacher.mock.calls).toEqual([["f1"]]);
  });

  it("réglage éteint : rien n'est lu", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "false");
    await passerPresentations();
    expect(h.liens).not.toHaveBeenCalled();
  });

  it("aucune présentation : aucune autre lecture", async () => {
    h.liens.mockResolvedValue([]);
    await passerPresentations();
    expect(h.fiches).not.toHaveBeenCalled();
  });
});
