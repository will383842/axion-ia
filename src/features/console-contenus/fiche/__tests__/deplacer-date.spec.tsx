import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/plan-365", () => ({
  deplacerSujetPlan365Action: async () => {},
}));
vi.mock("@/components/admin/content-gen/SubmitButton", () => ({
  SubmitButton: ({ children }: { children: React.ReactNode }) => (
    <button type="submit">{children}</button>
  ),
}));

import { DeplacerDate } from "../DeplacerDate";

const BASE = {
  idSujet: "C035",
  jourActuel: "2027-01-05",
  retour: "/fr/pfx/contenus/article/s-C035",
  aujourdhui: "2026-12-20",
  estAdmin: true,
  dejaEnfile: false,
};
const rendre = (p: Partial<React.ComponentProps<typeof DeplacerDate>> = {}) =>
  renderToStaticMarkup(<DeplacerDate {...BASE} {...p} />);

describe("DeplacerDate", () => {
  it("administrateur, sujet sans job : formulaire, min = demain, max = +366 jours", () => {
    const h = rendre();
    expect(h).toContain("Changer la date");
    expect(h).toContain('type="date"');
    expect(h).toContain('min="2026-12-21"');
    expect(h).toContain('max="2027-12-21"');
    expect(h).toContain('name="id" value="C035"');
    expect(h).toContain('name="retour" value="/fr/pfx/contenus/article/s-C035"');
    expect(h).toContain('name="jour"');
  });

  it("absent pour un rôle non administrateur", () => {
    expect(rendre({ estAdmin: false })).toBe("");
  });

  it("absent pour un sujet déjà enfilé", () => {
    expect(rendre({ dejaEnfile: true })).toBe("");
  });

  it("annonce la charge du jour seulement après un déplacement et au-delà de la cadence", () => {
    const sans = rendre({ chargeDuJour: 6, parJour: 5 });
    expect(sans).not.toContain("compte déjà");
    const avec = rendre({ deplaceMaintenant: true, chargeDuJour: 6, parJour: 5 });
    expect(avec).toContain("Ce jour compte déjà 6 sujets");
    expect(avec).toContain("au-delà de 5 par jour");
    // À la cadence exacte, rien à signaler : le message ne vient qu'au-delà.
    expect(rendre({ deplaceMaintenant: true, chargeDuJour: 5, parJour: 5 })).not.toContain(
      "compte déjà",
    );
    expect(rendre({ deplaceMaintenant: true, chargeDuJour: 3, parJour: 5 })).not.toContain(
      "compte déjà",
    );
  });

  it("un seul bouton : « Changer la date » (aucun geste de masse)", () => {
    const h = rendre({ deplaceMaintenant: true, chargeDuJour: 9, parJour: 5 });
    expect(h.match(/<button/g)).toHaveLength(1);
    expect(h.match(/<form/g)).toHaveLength(1);
  });
});
