/** La liste filtrée des avenants : la même sélection que le compte de « À traiter ». */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  idsRetires: async () => new Set(["retire"]),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findMany: async () =>
        ["a", "retire", "resilie"].map((apporteurId) => ({ apporteurId, accepteAt: new Date() })),
    },
    apporteurReseau: {
      findMany: async (q: { where: { resilieAt?: null } }) =>
        q.where.resilieAt === null
          ? [{ id: "a" }, { id: "retire" }]
          : [{ id: "a", prenom: "Alix", nom: "Exemple", statut: "signe" }],
    },
  },
}));

import { lireAvenantsAEnregistrer } from "@/server/admin/apporteurs-files-oubliees";

import { lireLignesAvenantsAEnregistrer } from "../avenants-a-enregistrer";

describe("liste des avenants à enregistrer", () => {
  it("autant de lignes que le compte : ni retiré ni résilié", async () => {
    const lignes = await lireLignesAvenantsAEnregistrer();
    expect(lignes).toMatchObject([{ id: "a", nom: "Alix Exemple" }]);
    expect(await lireAvenantsAEnregistrer(new Set(["retire"]))).toHaveLength(lignes.length);
  });
});
