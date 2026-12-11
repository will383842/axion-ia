import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/supports/kit-pour-vue", () => ({
  lireKitPourVue: async () => ({ kit: null, kitRaison: "indisponible" }),
}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux", () => ({
  kitDe: () => ({ reseaux: [] }),
  lirePersonneKit: async () => ({ etat: "indisponible" }),
  rendreVisuelKit: async () => null,
}));

import { etatVisuel } from "../VueKitReseauxConsole";

describe("kit réseaux en console", () => {
  it("visuel dont la photo EST le visuel, sans photo : « photo manquante »", () => {
    expect(etatVisuel("gbp-couverture", null)).toBe("photo-manquante");
    expect(etatVisuel("gbp-couverture", "jeton")).toBe("pret");
    // Les autres montrent le monogramme de l'initiale sans photo.
    expect(etatVisuel("photo-profil", null)).toBe("pret");
  });
  it("visuel sans photo requise : prêt même sans photo", () => {
    expect(etatVisuel("gbp-logo", null)).toBe("pret");
    expect(etatVisuel("instagram-a-la-une-contact", null)).toBe("pret");
  });
});
