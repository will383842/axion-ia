import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ etat: vi.fn() }));
vi.mock("@/server/pages-apporteurs/ouverture", () => ({ etatOuverturePages: h.etat }));
vi.mock("@/server/actions/pages-apporteurs/ouverture-auto", () => ({
  changerOuverturePagesAction: async () => ({ ok: true, message: "" }),
}));

import { PanneauOuverturePages } from "../_v2/PanneauOuverturePages";

const rendre = async (peutModifier = true) =>
  renderToStaticMarkup((await PanneauOuverturePages({ peutModifier })) as ReactElement);

describe("panneau d'ouverture des pages", () => {
  it("base en panne : affiché quand même, avec le bouton Arrêter", async () => {
    h.etat.mockRejectedValue(new Error("base en panne"));
    const html = await rendre();
    expect(html).toContain("n&#x27;a pas répondu");
    expect(html).toContain("Arrêter les ouvertures");
  });

  it("état : pages sur 103, attente, Google non mesuré, droit en attente", async () => {
    h.etat.mockResolvedValue({
      mode: "arret",
      ouvertes: new Array(13).fill({ slug: "a" }),
      prochaine: {
        nom: "vague-2",
        slugs: ["a", "b"],
        decision: { attendre: "ouvertures automatiques arrêtées", code: "arret" },
      },
      droitEnAttente: ["vdi-ou-apporteur-d-affaires"],
      controle: null,
      google: null,
      contrat: "2.11",
    });
    const html = await rendre();
    expect(html).toContain("Pages ouvertes : 13 sur 103.");
    expect(html).toContain("vague 2, 2 pages");
    expect(html).toContain("Google : non mesuré.");
    expect(html).toContain("en attente de relecture : 1");
    expect(html).toContain("Reprendre les ouvertures");
    expect(await rendre(false)).not.toContain("<button");
  });
});
