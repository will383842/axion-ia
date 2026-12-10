import { beforeEach, describe, expect, it, vi } from "vitest";

const { actif } = vi.hoisted(() => ({ actif: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: actif,
}));

import { executerTacheAgent } from "../taches-agents";

beforeEach(() => actif.mockReset());

describe("tâches chef et analyse_locale (lot 4, sans émetteur)", () => {
  it("interrupteur éteint : « eteinte », lu sur la bonne clé", async () => {
    actif.mockResolvedValue(false);
    expect(await executerTacheAgent("chef", "a1")).toBe("eteinte");
    expect(actif).toHaveBeenLastCalledWith("equipe.preparation_auto");
    expect(await executerTacheAgent("analyse_locale", "a1")).toBe("eteinte");
    expect(actif).toHaveBeenLastCalledWith("equipe.analyse_locale");
  });
  it("allumé trop tôt : rien n'est fait", async () => {
    actif.mockResolvedValue(true);
    expect(await executerTacheAgent("chef", "a1")).toBe("non_implementee");
  });
});
