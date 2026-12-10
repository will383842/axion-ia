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
  it("analyse_locale allumée : confiée au module du lot 8", async () => {
    actif.mockResolvedValue(true);
    const executer = vi.fn().mockResolvedValue("terminee");
    vi.doMock("../analyse-locale/analyser", () => ({ executerAnalyseLocale: executer }));
    expect(await executerTacheAgent("analyse_locale", "a1")).toBe("terminee");
    expect(executer).toHaveBeenCalledWith("a1");
    vi.doUnmock("../analyse-locale/analyser");
  });
  it("chef : confié à executerChef avec l'identifiant de la ligne, qui relit son interrupteur", async () => {
    chef.mockResolvedValue("eteinte");
    expect(await executerTacheAgent("chef", "c1")).toBe("eteinte");
    expect(chef).toHaveBeenCalledWith("c1");
  });
});
