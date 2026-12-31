/**
 * @vitest-environment node
 *
 * Sans crédit chez le fournisseur : la synthèse garde sa version datée, réessaie une fois par jour
 * (et non à chaque passage de 6 h) et ne signale la panne qu'une fois.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProviderError } from "../../content-gen/providers/IProvider";

const h = vi.hoisted(() => ({
  reglages: new Map<string, unknown>(),
  generate: vi.fn(),
  signal: vi.fn(),
  upsertAnalyse: vi.fn(async () => ({})),
}));

vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerException: h.signal,
  capturerMessage: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    barometerAnalysis: {
      findUnique: vi.fn(async () => ({
        payload: { overview: "ancienne" },
        generatedAt: new Date("2026-12-01T00:00:00Z"),
        basedOnTotal: 10,
      })),
      upsert: h.upsertAnalyse,
    },
    setting: {
      findUnique: vi.fn(async (a: { where: { key: string } }) =>
        h.reglages.has(a.where.key) ? { value: h.reglages.get(a.where.key) } : null,
      ),
      upsert: vi.fn(async (a: { where: { key: string }; update: { value: unknown } }) => {
        h.reglages.set(a.where.key, a.update.value);
        return {};
      }),
    },
  },
}));
vi.mock("../snapshot", () => ({
  readLatestSnapshot: vi.fn(async () => ({ totalResponses: 12 })),
  countRealResponses: vi.fn(async () => 12),
}));
vi.mock("../../content-gen/providers/provider-router", () => ({ generate: h.generate }));

import { generateAndPersistAnalysis } from "../analysis";

const sansCredit = () =>
  new ProviderError("OpenAI quota épuisé", "quota_exhausted", "openai", false);
const reussite = {
  output: JSON.stringify({ overview: "Une synthèse assez longue pour être gardée." }),
  costUsd: 0.01,
  model: "m",
};

/** Les quatre passages du jour `j` de décembre. */
async function journee(j: number) {
  const rendus = [];
  for (const heure of [0, 6, 12, 18]) {
    vi.setSystemTime(new Date(Date.UTC(2026, 11, j, heure)));
    rendus.push(await generateAndPersistAnalysis());
  }
  return rendus;
}

beforeEach(() => {
  h.reglages.clear();
  h.generate.mockReset();
  h.signal.mockReset();
  h.upsertAnalyse.mockClear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("synthèse de l'observatoire sans crédit", () => {
  it("une tentative par jour, un seul signalement, l'ancienne version reste", async () => {
    h.generate.mockRejectedValue(sansCredit());
    const j1 = await journee(10);
    expect(h.generate).toHaveBeenCalledTimes(1);
    expect(j1.every((r) => !r.ok && r.reason === "quota")).toBe(true);
    await journee(11);
    await journee(12);
    expect(h.generate).toHaveBeenCalledTimes(3);
    expect(h.signal).toHaveBeenCalledTimes(1);
    expect(h.upsertAnalyse).not.toHaveBeenCalled();
  });

  it("le bouton de la console essaie toujours, sans nouveau signalement", async () => {
    h.generate.mockRejectedValue(sansCredit());
    await journee(10);
    await generateAndPersistAnalysis({ force: true });
    expect(h.generate).toHaveBeenCalledTimes(2);
    expect(h.signal).toHaveBeenCalledTimes(1);
  });

  it("crédit revenu : la synthèse repart, et une panne suivante est de nouveau signalée", async () => {
    h.generate.mockRejectedValueOnce(sansCredit()).mockResolvedValueOnce(reussite);
    await journee(10);
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 11, 0)));
    await expect(generateAndPersistAnalysis()).resolves.toMatchObject({
      ok: true,
      regenerated: true,
    });
    h.generate.mockRejectedValue(sansCredit());
    await journee(12);
    expect(h.signal).toHaveBeenCalledTimes(2);
  });

  it("une panne oubliée depuis plusieurs jours n'avale pas la suivante", async () => {
    h.generate.mockRejectedValue(sansCredit());
    await journee(10);
    await journee(20);
    expect(h.signal).toHaveBeenCalledTimes(2);
  });

  it("toute autre panne : comme avant, à chaque passage", async () => {
    h.generate.mockRejectedValue(new Error("autre panne"));
    await journee(10);
    expect(h.generate).toHaveBeenCalledTimes(4);
    expect(h.signal).toHaveBeenCalledTimes(4);
  });
});
