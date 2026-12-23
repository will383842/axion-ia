import { describe, expect, it, vi } from "vitest";

// Audit e-mails n°13 : le nom de l'apporteur est stocké chiffré ; l'alerte doit le lire déchiffré.
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null | undefined) => (v ? v.replace(/^chiffre:/, "") : null),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { lireIdentiteAlerte } from "../identite-alerte";

describe("lireIdentiteAlerte", () => {
  it("rend le nom déchiffré (l'initiale n'est plus celle du chiffré)", async () => {
    const db = {
      teamMember: {
        findUnique: async () => ({ firstName: "Camille", apporteurReseauId: "a1" }),
      },
      apporteurReseau: { findUnique: async () => ({ nom: "chiffre:Dupont" }) },
    } as never;
    expect(await lireIdentiteAlerte("m1", db)).toEqual({ prenom: "Camille", nom: "Dupont" });
  });

  it("sans apporteur lié : nom vide", async () => {
    const db = {
      teamMember: { findUnique: async () => ({ firstName: "Léa", apporteurReseauId: null }) },
      apporteurReseau: { findUnique: async () => null },
    } as never;
    expect(await lireIdentiteAlerte("m1", db)).toEqual({ prenom: "Léa", nom: "" });
  });
});
