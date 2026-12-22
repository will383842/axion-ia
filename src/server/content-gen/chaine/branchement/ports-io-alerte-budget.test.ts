/** C33 — la porte « avant écriture » alerte quand le plafond du jour refuse, sans changer le report. */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("../../shared/generation-log", () => ({ logStep: vi.fn() }));
vi.mock("../../strategie/carte-requetes-source", () => ({ chargerCarteRequetes: vi.fn() }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("../../porte-qualite-contexte-reel-io", () => ({ enrichirContexteReel: vi.fn() }));
vi.mock("../../porte-qualite-coupe-circuit-io", () => ({
  lireVueCoupeCircuitIo: vi.fn(async () => ({ interrupteurActif: false })),
}));
vi.mock("../../queue/plafond-jour", () => ({
  depenseDuJourParisUsd: vi.fn(async () => 15),
  plafondJourUsd: vi.fn(),
  plafondJourUsdEffectif: vi.fn(async () => 15),
  verifierPlafondJour: vi.fn(),
}));
vi.mock("../../alertes-budget", () => ({
  signalerBlocageJour: vi.fn(async () => undefined),
  leverBlocageJour: vi.fn(async () => undefined),
}));

import { leverBlocageJour, signalerBlocageJour } from "../../alertes-budget";
import { verifierPlafondJour } from "../../queue/plafond-jour";
import { chargerCarteRequetes } from "../../strategie/carte-requetes-source";
import { creerPortsChaine } from "./ports-io";

async function porte() {
  vi.mocked(chargerCarteRequetes).mockResolvedValue({
    carte: new Map(),
    proprietaire: () => null,
  } as never);
  return creerPortsChaine("j1", "blog_article");
}

beforeEach(() => vi.clearAllMocks());

describe("verifierAvantEcriture × alertes de budget", () => {
  it("plafond refusé : alerte appelée, report inchangé (même message)", async () => {
    vi.mocked(verifierPlafondJour).mockResolvedValue({
      retenu: true,
      motif: "plafond_atteint",
      message: "Plafond du jour atteint",
    });
    const ports = await porte();
    expect(await ports.verifierAvantEcriture!()).toBe("Plafond du jour atteint");
    expect(signalerBlocageJour).toHaveBeenCalledWith("plafond_atteint", 15, expect.any(Function));
    expect(leverBlocageJour).not.toHaveBeenCalled();
  });

  it("l'alerte qui lève ne change pas la décision de report", async () => {
    vi.mocked(verifierPlafondJour).mockResolvedValue({
      retenu: true,
      motif: "registre_illisible",
      message: "illisible",
    });
    vi.mocked(signalerBlocageJour).mockRejectedValueOnce(new Error("HS"));
    const ports = await porte();
    expect(await ports.verifierAvantEcriture!()).toBe("illisible");
  });

  it("plafond qui laisse passer : la bannière « bloqué » est levée, pas de report", async () => {
    vi.mocked(verifierPlafondJour).mockResolvedValue({ retenu: false });
    const ports = await porte();
    expect(await ports.verifierAvantEcriture!()).toBeNull();
    expect(leverBlocageJour).toHaveBeenCalledTimes(1);
    expect(signalerBlocageJour).not.toHaveBeenCalled();
  });
});
