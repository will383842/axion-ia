import { afterEach, describe, expect, it, vi } from "vitest";
import { UnrecoverableError } from "bullmq";

import {
  DELAI_JOB_DEFAUT_MS,
  DelaiJobDepasseError,
  delaiJobMs,
  executerAvecDelai,
  leverSiDelaiDepasse,
} from "../delai-job";

afterEach(() => {
  vi.useRealTimers();
});

describe("delaiJobMs", () => {
  it("rend la valeur par défaut prudente (20 min) sans variable", () => {
    expect(delaiJobMs({})).toBe(DELAI_JOB_DEFAUT_MS);
    expect(DELAI_JOB_DEFAUT_MS).toBe(20 * 60_000);
  });
  it("lit CONTENT_GEN_JOB_TIMEOUT_MS", () => {
    expect(delaiJobMs({ CONTENT_GEN_JOB_TIMEOUT_MS: "300000" })).toBe(300_000);
  });
  it("ignore une valeur illisible, négative ou trop basse (jamais de délai qui tue tout)", () => {
    expect(delaiJobMs({ CONTENT_GEN_JOB_TIMEOUT_MS: "abc" })).toBe(DELAI_JOB_DEFAUT_MS);
    expect(delaiJobMs({ CONTENT_GEN_JOB_TIMEOUT_MS: "-5" })).toBe(DELAI_JOB_DEFAUT_MS);
    expect(delaiJobMs({ CONTENT_GEN_JOB_TIMEOUT_MS: "1000" })).toBe(DELAI_JOB_DEFAUT_MS);
  });
  it("plafonne à 2 h", () => {
    expect(delaiJobMs({ CONTENT_GEN_JOB_TIMEOUT_MS: "999999999" })).toBe(2 * 60 * 60_000);
  });
});

describe("executerAvecDelai", () => {
  it("rend le résultat du travail s'il finit à temps, sans appeler onDelai", async () => {
    const onDelai = vi.fn(async () => undefined);
    const r = await executerAvecDelai("j1", 1000, async () => "ok", onDelai);
    expect(r).toBe("ok");
    expect(onDelai).not.toHaveBeenCalled();
  });

  it("au dépassement : signal annulé, onDelai appelé une fois, erreur non relancable", async () => {
    vi.useFakeTimers();
    const onDelai = vi.fn(async () => undefined);
    let signal: AbortSignal | undefined;
    const p = executerAvecDelai(
      "j2",
      1000,
      (s) => {
        signal = s;
        return new Promise<string>(() => undefined);
      },
      onDelai,
    );
    const attendu = expect(p).rejects.toBeInstanceOf(UnrecoverableError);
    await vi.advanceTimersByTimeAsync(1001);
    await attendu;
    expect(signal?.aborted).toBe(true);
    expect(onDelai).toHaveBeenCalledTimes(1);
    await expect(p).rejects.toBeInstanceOf(DelaiJobDepasseError);
    await expect(p).rejects.toThrow(/délai maximal/);
  });

  it("le travail abandonné ne peut plus avancer : leverSiDelaiDepasse lève", async () => {
    vi.useFakeTimers();
    let fin!: () => void;
    const vu: unknown[] = [];
    const p = executerAvecDelai(
      "j3",
      1000,
      async () => {
        leverSiDelaiDepasse("j3"); // avant le délai : ne lève pas
        await new Promise<void>((r) => (fin = r));
        try {
          leverSiDelaiDepasse("j3");
        } catch (e) {
          vu.push(e);
        }
      },
      async () => undefined,
    );
    const attendu = expect(p).rejects.toBeInstanceOf(DelaiJobDepasseError);
    await vi.advanceTimersByTimeAsync(1001);
    await attendu;
    fin();
    await vi.advanceTimersByTimeAsync(0);
    expect(vu).toHaveLength(1);
    expect(vu[0]).toBeInstanceOf(DelaiJobDepasseError);
    // hors du travail du job, rien à signaler
    expect(() => leverSiDelaiDepasse("j3")).not.toThrow();
  });

  it("un échec du travail avant le délai est propagé tel quel", async () => {
    const e = new Error("boom");
    await expect(
      executerAvecDelai(
        "j4",
        1000,
        async () => {
          throw e;
        },
        async () => undefined,
      ),
    ).rejects.toBe(e);
  });

  it("un onDelai qui échoue ne masque pas l'erreur de délai", async () => {
    vi.useFakeTimers();
    const p = executerAvecDelai(
      "j5",
      1000,
      () => new Promise<void>(() => undefined),
      async () => {
        throw new Error("db down");
      },
    );
    const attendu = expect(p).rejects.toBeInstanceOf(DelaiJobDepasseError);
    await vi.advanceTimersByTimeAsync(1001);
    await attendu;
  });
});
