// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ lancer: vi.fn() }));

// La file réelle (base, Redis, Claude) n'est jamais chargée dans ces tests.
// Le double porte la MÊME signature que le point d'entrée réel
// (`lancerFileReecritureCas(maintenant = new Date())`) : l'argument traverse.
vi.mock("../file-reecriture-cas-io", () => ({
  lancerFileReecritureCas: (maintenant?: Date) => m.lancer(maintenant),
}));
vi.mock("@/lib/prisma", () => {
  throw new Error("Prisma ne doit pas être chargé quand la réécriture des cas est éteinte");
});

import { runReecritureCasJob } from "../file-reecriture-cas-worker";

beforeEach(() => {
  vi.clearAllMocks();
  m.lancer.mockResolvedValue({ statut: "rien-a-faire", coutUsd: 0 });
});

afterEach(() => vi.unstubAllEnvs());

describe("worker quotidien de la file de réécriture des cas", () => {
  it("éteint par défaut : sort sans appeler le point d'entrée de la file", async () => {
    vi.stubEnv("CAS_REECRITURE_ACTIVE", "");
    expect(await runReecritureCasJob({ data: {} })).toEqual({
      statut: "desactive",
      coutUsd: 0,
    });
    expect(m.lancer).not.toHaveBeenCalled();
  });

  it("seule la valeur exacte « true » allume", async () => {
    for (const v of ["1", "TRUE", "True", "true ", " true"]) {
      vi.stubEnv("CAS_REECRITURE_ACTIVE", v);
      expect(await runReecritureCasJob({ data: {} })).toEqual({
        statut: "desactive",
        coutUsd: 0,
      });
    }
    expect(m.lancer).not.toHaveBeenCalled();
  });

  it("allumé : appelle le point d'entrée UNE fois et rend son résultat", async () => {
    vi.stubEnv("CAS_REECRITURE_ACTIVE", "true");
    m.lancer.mockResolvedValue({ statut: "reecrit", slug: "cas-a1", coutUsd: 0.2 });

    expect(await runReecritureCasJob({ data: { tick: "2026-11-29T09:37:00.000Z" } })).toEqual({
      statut: "reecrit",
      slug: "cas-a1",
      coutUsd: 0.2,
    });
    expect(m.lancer).toHaveBeenCalledOnce();
  });
});
