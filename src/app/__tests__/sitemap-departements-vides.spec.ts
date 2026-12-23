/** L10 : un département vide sort du plan du site, drapeau allumé seulement. Éteint : sortie identique. */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ horsIndex: new Set<string>() }));
vi.mock("@/lib/equipe/departements-sans-contenu", () => ({
  departementsHorsIndex: async () => h.horsIndex,
}));

import { tousLesCodesDepartement } from "@/lib/equipe/departements-limitrophes";

import sitemap from "../sitemap";

const plan = async () =>
  (await sitemap({ id: Promise.resolve("implantations") })).map((e) => new URL(e.url).pathname);
const departements = (l: string[]) => l.filter((u) => u.includes("/departement/"));

afterEach(() => {
  h.horsIndex = new Set();
});

describe("plan des implantations : départements vides", () => {
  it("aucun département hors index : le plan est celui d'aujourd'hui, les 101", async () => {
    expect(departements(await plan())).toHaveLength(tousLesCodesDepartement().length);
  });

  it("les départements vides sortent, et eux seuls", async () => {
    const avant = await plan();
    h.horsIndex = new Set(["23", "2A"]);
    const apres = await plan();
    expect(apres).toEqual(
      avant.filter(
        (u) =>
          !u.endsWith("/nouvelle-aquitaine/departement/23") && !u.endsWith("/corse/departement/2a"),
      ),
    );
    expect(avant.length - apres.length).toBe(2);
  });
});
