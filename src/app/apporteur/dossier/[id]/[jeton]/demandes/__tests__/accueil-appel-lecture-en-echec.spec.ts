// @vitest-environment node
// Lecture de l'accueil en échec : l'accueil s'affiche sans rien affirmer, et une trace existe.
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ trace: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findMany: async () => {
        throw new Error("lecture impossible pour personne@exemple.test");
      },
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: h.trace }));

import { lireAccueilAppel } from "../lecture-accueil-appel";

describe("lireAccueilAppel en échec", () => {
  it("rend l'accueil vide et trace l'erreur", async () => {
    expect(await lireAccueilAppel("a", new Date("2026-12-07T09:00:00Z"))).toEqual({
      attendUnGeste: false,
      rubrique: false,
    });
    expect(h.trace).toHaveBeenCalledTimes(1);
    expect(h.trace.mock.calls[0]![0]).toBe("accueil apporteur : lecture des demandes d'appel");
  });
});
