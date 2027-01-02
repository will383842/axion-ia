// @vitest-environment node
// Les flyers disponibles : lecture d'en-tête seulement, avec délai, sans jamais lever.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const r2 = vi.hoisted(() => ({
  configure: true,
  objets: new Map<string, number>(),
  panne: new Set<string>(),
  lents: new Set<string>(),
  lus: 0,
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => r2.configure,
  enteteObjetR2: async (cle: string) => {
    r2.lus++;
    if (r2.panne.has(cle)) throw new Error("panne");
    if (r2.lents.has(cle)) return new Promise(() => {});
    const taille = r2.objets.get(cle);
    return taille === undefined ? null : { taille, etag: "x" };
  },
}));

import { flyersA5Disponibles } from "../disponibilite";

const cle = (c: string) => `documents-apporteurs/${c}-fond.pdf`;

beforeEach(() => {
  r2.configure = true;
  r2.objets = new Map([
    [cle("audit"), 10],
    [cle("tresorerie"), 10],
    [cle("marges"), 0],
  ]);
  r2.panne = new Set();
  r2.lents = new Set();
  r2.lus = 0;
  vi.stubEnv("APPORTEUR_FLYERS_A5_ENABLED", "true");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("flyers à remplir : disponibilité", () => {
  it("rend les fonds déposés et non vides, dans l'ordre de la liste", async () => {
    expect(await flyersA5Disponibles()).toEqual(["audit", "tresorerie"]);
    expect(r2.lus).toBe(18);
  });

  it.each(["", "TRUE", "false"])("réglage « %s » : rien, sans toucher au stockage", async (v) => {
    vi.stubEnv("APPORTEUR_FLYERS_A5_ENABLED", v);
    expect(await flyersA5Disponibles()).toEqual([]);
    expect(r2.lus).toBe(0);
  });

  it("stockage non configuré : rien", async () => {
    r2.configure = false;
    expect(await flyersA5Disponibles()).toEqual([]);
  });

  it("panne ou lenteur sur une clé : elle manque, les autres restent", async () => {
    const muet = vi.spyOn(console, "warn").mockImplementation(() => {});
    r2.panne.add(cle("audit"));
    r2.lents.add(cle("offres"));
    vi.useFakeTimers();
    const attente = flyersA5Disponibles();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await attente).toEqual(["tresorerie"]);
    muet.mockRestore();
  });
});
