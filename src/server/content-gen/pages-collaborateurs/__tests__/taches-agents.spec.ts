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
  });
  it("analyse_locale allumée : confiée au module du lot 8", async () => {
    actif.mockResolvedValue(true);
    const executer = vi.fn().mockResolvedValue("terminee");
    vi.doMock("../analyse-locale/analyser", () => ({ executerAnalyseLocale: executer }));
    expect(await executerTacheAgent("analyse_locale", "a1")).toBe("terminee");
    expect(executer).toHaveBeenCalledWith("a1");
    vi.doUnmock("../analyse-locale/analyser");
  });
  it("chef allumé trop tôt : rien n'est fait", async () => {
    actif.mockResolvedValue(true);
    expect(await executerTacheAgent("chef", "a1")).toBe("non_implementee");
  });
});
