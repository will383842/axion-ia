/** Délai maximal dépassé : plus aucun appel payant de l'exécution abandonnée. */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { executerAvecDelai } from "@/server/queue/lib/delai-job";
import { withRetry } from "../../lib/retry";
import { inscrirePlafondJob, verifierPlafondJob } from "../plafond-job";

afterEach(() => {
  vi.useRealTimers();
});

describe("appels payants après le délai maximal", () => {
  it("(i) l'ancienne exécution est refusée, la relance passe malgré la même clé", async () => {
    vi.useFakeTimers();
    let reveiller: () => void = () => undefined;
    const attente = new Promise<void>((ok) => (reveiller = ok));
    let tardif: Promise<unknown> = Promise.resolve();
    const paye = vi.fn(async () => "payé");
    let tardifRetry: Promise<unknown> = Promise.resolve();
    const a = executerAvecDelai(
      "job-1",
      1000,
      async () => {
        await attente;
        tardif = verifierPlafondJob("job-1");
        tardif.catch(() => undefined);
        tardifRetry = withRetry(paye);
        tardifRetry.catch(() => undefined);
      },
      async () => undefined,
    );
    a.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1001);
    await expect(a).rejects.toThrow();

    const gardeB = vi.fn(async () => undefined);
    const retirer = inscrirePlafondJob("job-1", gardeB);
    await executerAvecDelai(
      "job-1",
      1000,
      async () => {
        await verifierPlafondJob("job-1");
        await expect(withRetry(async () => "ok")).resolves.toBe("ok");
        reveiller();
      },
      async () => undefined,
    );
    await vi.advanceTimersByTimeAsync(0);
    await expect(tardif).rejects.toMatchObject({ name: "JobAnnuleError" });
    await expect(tardifRetry).rejects.toMatchObject({ name: "JobAnnuleError" });
    expect(paye).not.toHaveBeenCalled();
    expect(gardeB).toHaveBeenCalledTimes(1);
    retirer();
  });
});
