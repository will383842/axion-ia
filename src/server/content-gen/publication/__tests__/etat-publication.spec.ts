import { beforeEach, describe, expect, it, vi } from "vitest";

const getJob = vi.fn();
let queueDispo = true;
vi.mock("@/server/content-gen/publication/enfiler-publication", () => ({
  getPublishQueue: () => (queueDispo ? { getJob: (...a: unknown[]) => getJob(...a) } : null),
  avecDelai: <T>(p: Promise<T>) => p,
}));

import { etatPublication, phraseEtatPublication, prochain8hParis } from "../etat-publication";

const job = (state: string, extra: object = {}) => ({ getState: async () => state, ...extra });

beforeEach(() => {
  queueDispo = true;
  getJob.mockReset();
});

describe("etatPublication", () => {
  it("lit chaque état BullMQ", async () => {
    const t = Date.UTC(2026, 11, 22, 18, 0);
    getJob.mockImplementation(async (id: string) => {
      if (id === "publish-a") return job("waiting");
      if (id === "publish-b") return job("delayed", { processedOn: t, delay: 3_600_000 });
      if (id === "publish-c") return job("active");
      if (id === "publish-d") return job("failed", { failedReason: "boom" });
      return undefined;
    });
    const r = await etatPublication(["a", "b", "c", "d", "e"]);
    expect(r.get("a")?.etat).toBe("en_file");
    expect(r.get("b")?.etat).toBe("reportee");
    expect(r.get("b")?.reporteeJusqua?.getTime()).toBe(t + 3_600_000);
    expect(r.get("b")?.motif).toContain("plafond");
    expect(r.get("c")?.etat).toBe("en_cours");
    expect(r.get("d")).toEqual({ etat: "echouee", motif: "boom" });
    expect(r.get("e")?.etat).toBe("absente");
  });

  it("report court (pause d'urgence) : pas présenté comme plafond", async () => {
    getJob.mockResolvedValue(job("delayed", { processedOn: Date.now(), delay: 900_000 }));
    const r = await etatPublication(["y"]);
    expect(r.get("y")?.motif).not.toContain("plafond");
  });

  it("report sans durée lisible : déduit le prochain 8 h Paris", async () => {
    getJob.mockResolvedValue(job("delayed"));
    const r = await etatPublication(["x"]);
    expect(r.get("x")?.etat).toBe("reportee");
    expect(r.get("x")!.reporteeJusqua!.getTime()).toBeGreaterThan(Date.now());
  });

  it("Redis absent : inconnu sans erreur", async () => {
    queueDispo = false;
    expect((await etatPublication(["a"])).get("a")).toEqual({ etat: "inconnu" });
  });

  it("Redis qui échoue ou ne répond pas : inconnu sans lever", async () => {
    getJob.mockRejectedValue(new Error("redis_delai : getJob sans réponse"));
    expect((await etatPublication(["a"])).get("a")).toEqual({ etat: "inconnu" });
  });
});

describe("prochain8hParis / phrases", () => {
  it("à 20 h Paris (hiver), 12 h plus tard", () => {
    const d = prochain8hParis(new Date("2026-12-22T19:00:00Z"));
    expect(d.toISOString()).toBe("2026-12-23T07:00:00.000Z");
  });
  it("phrase de report", () => {
    const p = phraseEtatPublication({
      etat: "reportee",
      reporteeJusqua: new Date("2026-12-23T07:00:00Z"),
      motif: "plafond du jour atteint",
    });
    expect(p).toBe("Publication reportée au 23/12 à 08:00 (plafond du jour atteint)");
  });
  it("autres phrases", () => {
    expect(phraseEtatPublication({ etat: "en_file" })).toBe("En file de publication");
    expect(phraseEtatPublication({ etat: "echouee", motif: "x" })).toBe("Échec : x");
    expect(phraseEtatPublication({ etat: "inconnu" })).toContain("indisponible");
  });
});
