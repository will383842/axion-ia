import { afterEach, describe, expect, it, vi } from "vitest";

import { plafondVerifications, verifierActif } from "../interrupteur-verifier";
import { aDureeFixe, DUREE_REPONSE_MS } from "../verifier-disponibilite";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("aDureeFixe", () => {
  it("la durée de réponse est de deux secondes", () => {
    expect(DUREE_REPONSE_MS).toBe(2000);
  });

  it("un travail immédiat, réussi ou en erreur, ne rend rien avant la durée", async () => {
    vi.useFakeTimers();
    for (const travail of [async () => "ok", async () => Promise.reject(new Error("panne"))]) {
      let fini = false;
      const p = aDureeFixe(1000, travail)
        .catch(() => "erreur")
        .finally(() => {
          fini = true;
        });
      await vi.advanceTimersByTimeAsync(999);
      expect(fini).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await p;
      expect(fini).toBe(true);
    }
  });
});

describe("interrupteur et plafond", () => {
  it("absent = éteint, seul « true » allume", () => {
    for (const v of ["", "1", "TRUE", " true "]) {
      vi.stubEnv("APPORTEUR_VERIFIER_ENABLED", v);
      expect(verifierActif()).toBe(false);
    }
    vi.stubEnv("APPORTEUR_VERIFIER_ENABLED", "true");
    expect(verifierActif()).toBe(true);
  });

  it("plafond : 50 par défaut, jamais illimité sur une valeur illisible", () => {
    for (const v of ["", "0", "-3", "beaucoup", "2.5"]) {
      vi.stubEnv("APPORTEUR_VERIFIER_PLAFOND", v);
      expect(plafondVerifications()).toBe(50);
    }
    vi.stubEnv("APPORTEUR_VERIFIER_PLAFOND", "7");
    expect(plafondVerifications()).toBe(7);
  });
});
