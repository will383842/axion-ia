import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  genererFactureDepuisDevisAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { proposerAcomptePct } from "../FacturerDevisButtons";
import { QUALIOPI_CONFIG_REGISTRY } from "@/server/qualiopi/config/registry";

describe("acompte proposé par « Facturer l'acompte »", () => {
  it("le défaut vient du registre (réglage taux_acompte_defaut_pct), 40 % au départ", () => {
    const defaut = QUALIOPI_CONFIG_REGISTRY.taux_acompte_defaut_pct.default;
    expect(defaut).toBe(40);
    expect(proposerAcomptePct(defaut, false)).toBe(defaut);
  });

  it("suit le réglage : un autre taux du registre est repris tel quel", () => {
    expect(proposerAcomptePct(25, false)).toBe(25);
    expect(proposerAcomptePct(50, false)).toBe(50);
  });

  it("particulier : borné à 30 % comme le serveur, jamais relevé", () => {
    expect(proposerAcomptePct(40, true)).toBe(30);
    expect(proposerAcomptePct(20, true)).toBe(20);
  });
});
