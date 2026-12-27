import { describe, expect, it, vi } from "vitest";

import { CLE_CONTROLE, CLE_OUVERTURE_AUTO } from "@/features/pages-apporteurs/vagues/etat";

import { reconcilierPagesAuDemarrage } from "../reconcilier-au-demarrage";
import { demarrerVeilleurPages, passerVeilleur } from "../veilleur";

const passer = async (lignes: Array<{ key: string; value: unknown }>) => {
  const messages: string[] = [];
  const vus = new Set<string>();
  const deps = {
    maintenant: () => new Date("2027-01-10T09:00:00Z"),
    lireReglages: async () => lignes,
    reserver: async (c: string) => !vus.has(c) && Boolean(vus.add(c)),
    liberer: async () => undefined,
    alerter: async (m: string) => Boolean(messages.push(m)),
  };
  await passerVeilleur(deps);
  await passerVeilleur(deps);
  return messages;
};
const controle = (fin: string) => ({
  key: CLE_CONTROLE,
  value: {
    debut: fin,
    fin,
    sha: "a",
    vert: true,
    derniereVague: "plancher",
    pages: 13,
    defauts: [],
  },
});

describe("veilleur", () => {
  it("aucun contrôle depuis plus de 26 h : un seul message par jour", async () => {
    expect(await passer([controle("2027-01-09T06:00:00Z")])).toHaveLength(1);
    expect(await passer([])).toHaveLength(1);
  });

  it("contrôle récent, ou arrêt : silence", async () => {
    expect(await passer([controle("2027-01-10T06:00:00Z")])).toEqual([]);
    expect(await passer([{ key: CLE_OUVERTURE_AUTO, value: { mode: "arret" } }])).toEqual([]);
  });
});

describe("démarrage du veilleur", () => {
  it("premier passage à cinq minutes, puis toutes les heures ; rien à la construction", () => {
    vi.useFakeTimers();
    try {
      vi.stubEnv("DATABASE_URL", "postgresql://x@stub.invalid/x");
      demarrerVeilleurPages();
      expect(vi.getTimerCount()).toBe(0);
      vi.stubEnv("DATABASE_URL", "postgresql://x@base/x");
      const unique = vi.spyOn(globalThis, "setTimeout");
      const repete = vi.spyOn(globalThis, "setInterval");
      demarrerVeilleurPages();
      expect(unique).toHaveBeenCalledWith(expect.any(Function), 5 * 60_000);
      expect(repete).toHaveBeenCalledWith(expect.any(Function), 60 * 60_000);
    } finally {
      // Les espions d'abord : l'inverse remettrait les fausses minuteries en place.
      vi.restoreAllMocks();
      vi.clearAllTimers();
      vi.useRealTimers();
      vi.unstubAllEnvs();
    }
  });
});

describe("réconciliation au démarrage", () => {
  const env = { REVALIDATE_SECRET: "s", NODE_ENV: "production" };

  it("relit puis purge", async () => {
    const actions: string[] = [];
    const appeler = vi.fn(async (u: string, init: RequestInit) => {
      expect(u).toContain("/api/internal/pages-apporteurs/vagues");
      actions.push((JSON.parse(String(init.body)) as { action: string }).action);
      return new Response(JSON.stringify({ adresses: 2 }));
    });
    expect(
      await reconcilierPagesAuDemarrage({
        env,
        appeler: appeler as unknown as typeof fetch,
        attendreMs: 0,
      }),
    ).toBe(true);
    expect(actions).toEqual(["reconcilier", "purger"]);
  });

  it("jamais à la construction ni sans secret", async () => {
    const appeler = vi.fn();
    for (const e of [
      { NODE_ENV: "production" },
      { ...env, NEXT_PHASE: "phase-production-build" },
      { ...env, DATABASE_URL: "postgresql://x@stub.invalid/x" },
    ])
      expect(await reconcilierPagesAuDemarrage({ env: e, appeler })).toBe(false);
    expect(appeler).not.toHaveBeenCalled();
  });
});
