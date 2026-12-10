import { beforeEach, describe, expect, it, vi } from "vitest";

const { actif, chef } = vi.hoisted(() => ({ actif: vi.fn(), chef: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: actif,
}));
vi.mock("@/server/equipe/chef/executer", () => ({ executerChef: chef }));

import { executerTacheAgent } from "../taches-agents";

beforeEach(() => {
  actif.mockReset();
  chef.mockReset();
});

describe("tâches chef et analyse_locale", () => {
  it("analyse_locale éteinte : « eteinte », lu sur la bonne clé", async () => {
    actif.mockResolvedValue(false);
    expect(await executerTacheAgent("analyse_locale", "a1")).toBe("eteinte");
    expect(actif).toHaveBeenLastCalledWith("equipe.analyse_locale");
  });
  it("analyse_locale allumée trop tôt : rien n'est fait", async () => {
    actif.mockResolvedValue(true);
    expect(await executerTacheAgent("analyse_locale", "a1")).toBe("non_implementee");
  });
  it("chef : confié à executerChef avec l'identifiant de la ligne, qui relit son interrupteur", async () => {
    chef.mockResolvedValue("eteinte");
    expect(await executerTacheAgent("chef", "c1")).toBe("eteinte");
    expect(chef).toHaveBeenCalledWith("c1");
  });
});
