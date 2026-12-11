import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux", () => ({
  kitDe: () => ({ reseaux: [] }),
  lirePersonneKit: async () => ({ etat: "indisponible" }),
  rendreVisuelKit: async () => null,
}));

import { etatVisuel } from "../VueKitReseauxConsole";

describe("kit réseaux en console", () => {
  it("visuel à photo sans photo : « photo manquante »", () => {
    expect(etatVisuel("photo-profil", null)).toBe("photo-manquante");
    expect(etatVisuel("photo-profil", "jeton")).toBe("pret");
  });
  it("visuel sans photo requise : prêt même sans photo", () => {
    expect(etatVisuel("gbp-logo", null)).toBe("pret");
    expect(etatVisuel("instagram-a-la-une-contact", null)).toBe("pret");
  });
});
