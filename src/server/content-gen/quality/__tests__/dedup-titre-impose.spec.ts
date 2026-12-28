import { describe, expect, it, vi } from "vitest";

const trouver = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { findMany: (...a: unknown[]) => trouver(...a) } },
}));

import { checkDedup } from "../dedup-guard";

const titre = "Comment préparer une journée IA dans votre entreprise ?";
const autrePublic = {
  id: "j1",
  inputPayload: { title: titre },
  anchorVilleSlug: null,
  targetAudienceSize: "TPE",
  targetAudienceOrganisation: "entreprise_privee",
};
const entree = {
  title: titre,
  targetAudienceSize: "PME",
  targetAudienceOrganisation: "entreprise_privee",
} as const;

describe("titre imposé par une campagne : l'exception de public ne joue pas", () => {
  it("même titre, autre public : refusé avant dépense", async () => {
    trouver.mockResolvedValue([autrePublic]);
    expect((await checkDedup({ ...entree, tousPublics: true })).passed).toBe(false);
  });

  it("sans titre imposé : comportement inchangé", async () => {
    trouver.mockResolvedValue([autrePublic]);
    expect((await checkDedup(entree)).passed).toBe(true);
  });
});
