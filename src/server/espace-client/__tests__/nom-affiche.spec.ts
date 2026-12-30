// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { nomAffiche } from "../acces/membre";

const contact = (nom: string, prenom: string | null = null, nomFamille: string | null = null) =>
  ({ nom, prenom, nomFamille }) as Parameters<typeof nomAffiche>[0];

describe("nomAffiche", () => {
  it("un nom provisoire de nos fiches n'est jamais rendu", () => {
    expect(nomAffiche(contact("Nom à compléter"))).toBe("");
    expect(nomAffiche(contact("  Nom à compléter "))).toBe("");
    expect(nomAffiche(contact("   "))).toBe("");
  });

  it("un prénom ou un nom connu s'affiche comme avant", () => {
    expect(nomAffiche(contact("Nom à compléter", "Camille"))).toBe("Camille");
    expect(nomAffiche(contact("Camille Durand", "Camille", "Durand"))).toBe("Camille D.");
    expect(nomAffiche(contact("Camille Durand"))).toBe("Camille Durand");
  });
});
