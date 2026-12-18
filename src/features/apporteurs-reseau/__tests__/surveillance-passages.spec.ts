import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  store: new Map<string, string>(),
  alertes: [] as Array<{ jobId: string; niveau?: string }>,
}));

vi.mock("@/lib/redis", () => ({
  redis: {
    set: vi.fn(async (k: string, v: string) => void d.store.set(k, v)),
    get: vi.fn(async (k: string) => d.store.get(k) ?? null),
  },
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: { jobId: string; niveau?: string }) => {
    d.alertes.push(a);
    return true;
  }),
}));
vi.mock("@/server/notifications/routing", () => ({
  resolveTelegramTarget: (g: string) => (g === "incidents" ? { chatId: "c", botToken: "t" } : null),
}));
vi.mock("@/server/notifications/channels/telegram", () => ({
  sendTelegramRaw: vi.fn(async () => true),
}));
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: vi.fn(async () => false),
  libererDedup: vi.fn(),
}));

import {
  enRetard,
  noterPassageReussi,
  verifierPassages,
  verifierPassageDemandes,
  demandesEnRetard,
  texteDemandesAbsent,
  SEUIL_HEURES,
} from "../surveillance-passages";

const H = 3_600_000;
const MAINT = new Date("2026-12-01T12:00:00Z");

beforeEach(() => {
  d.store.clear();
  d.alertes.length = 0;
  delete process.env.REDIS_URL;
});

describe("seuils", () => {
  it("26 h pour le quotidien, 3 h pour l'horaire", () => {
    expect(SEUIL_HEURES).toEqual({ "reseau-quotidien": 26, "reseau-facturation": 3 });
    expect(enRetard(new Date(MAINT.getTime() - 25 * H), "reseau-quotidien", MAINT)).toBe(false);
    expect(enRetard(new Date(MAINT.getTime() - 27 * H), "reseau-quotidien", MAINT)).toBe(true);
    expect(enRetard(new Date(MAINT.getTime() - 2 * H), "reseau-facturation", MAINT)).toBe(false);
    expect(enRetard(new Date(MAINT.getTime() - 4 * H), "reseau-facturation", MAINT)).toBe(true);
  });
  it("clé absente (Redis vidé) = en retard", () => {
    expect(enRetard(null, "reseau-facturation", MAINT)).toBe(true);
  });
});

describe("verifierPassages", () => {
  it("tout est à jour : silence", async () => {
    await noterPassageReussi("reseau-quotidien", new Date(MAINT.getTime() - 5 * H));
    await noterPassageReussi("reseau-facturation", new Date(MAINT.getTime() - 1 * H));
    expect(await verifierPassages(MAINT)).toEqual([]);
    expect(d.alertes).toEqual([]);
  });

  it("horaire à 4 h : une alerte critique, clé du jour ; le quotidien à jour ne dit rien", async () => {
    await noterPassageReussi("reseau-quotidien", new Date(MAINT.getTime() - 5 * H));
    await noterPassageReussi("reseau-facturation", new Date(MAINT.getTime() - 4 * H));
    expect(await verifierPassages(MAINT)).toEqual(["reseau-facturation"]);
    expect(d.alertes).toHaveLength(1);
    expect(d.alertes[0]!.jobId).toBe(
      "apporteur-surveillance-passage-reseau-facturation-2026-12-01",
    );
    expect(d.alertes[0]!.niveau).toBe("critique");
  });

  it("Redis vide : les deux passages sont signalés", async () => {
    expect(await verifierPassages(MAINT)).toEqual(["reseau-quotidien", "reseau-facturation"]);
  });

  it("Redis en panne à la lecture : signalé, sans lever", async () => {
    const { redis } = await import("@/lib/redis");
    vi.mocked(redis.get).mockRejectedValue(new Error("down"));
    await expect(verifierPassages(MAINT)).resolves.toHaveLength(2);
  });
});

describe("passage des demandes (toutes les 5 min, seuil 20 min)", () => {
  const MIN = 60_000;
  beforeEach(async () => {
    // Le test « Redis en panne » précédent laisse `get` en erreur : on le remet sur le magasin.
    const { redis } = await import("@/lib/redis");
    vi.mocked(redis.get).mockImplementation(async (k) => d.store.get(String(k)) ?? null);
  });
  it("retard > 20 min : en retard ; à l'heure ou clé absente : non", () => {
    expect(demandesEnRetard(new Date(MAINT.getTime() - 25 * MIN), MAINT)).toBe(true);
    expect(demandesEnRetard(new Date(MAINT.getTime() - 20 * MIN), MAINT)).toBe(false);
    expect(demandesEnRetard(new Date(MAINT.getTime() - 5 * MIN), MAINT)).toBe(false);
    expect(demandesEnRetard(null, MAINT)).toBe(false);
  });

  it("à l'heure : rien ne part", async () => {
    const { sendTelegramRaw } = await import("@/server/notifications/channels/telegram");
    vi.mocked(sendTelegramRaw).mockClear();
    await noterPassageReussi("demandes-reprise", new Date(MAINT.getTime() - 5 * MIN));
    expect(await verifierPassageDemandes(MAINT)).toBe(false);
    expect(sendTelegramRaw).not.toHaveBeenCalled();
  });

  it("25 min de retard : une alerte, salon Incidents, texte exact et sans donnée personnelle", async () => {
    const { sendTelegramRaw } = await import("@/server/notifications/channels/telegram");
    vi.mocked(sendTelegramRaw).mockClear();
    await noterPassageReussi("demandes-reprise", new Date(MAINT.getTime() - 25 * MIN));
    expect(await verifierPassageDemandes(MAINT)).toBe(true);
    expect(sendTelegramRaw).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendTelegramRaw).mock.calls[0]![0].text).toBe(
      "⚠️ PANNE · Le passage des demandes (toutes les 5 min) n'a pas tourné depuis 25 min. Les alertes « à appeler » ne partent plus. Vérifier le worker.",
    );
    expect(texteDemandesAbsent(25)).toContain("depuis 25 min");
  });

  it("dédoublonnage par heure : la clé porte l'heure, une alerte déjà partie ne repart pas", async () => {
    const { sendTelegramRaw } = await import("@/server/notifications/channels/telegram");
    const dedup = await import("@/server/notifications/dedup");
    vi.mocked(sendTelegramRaw).mockClear();
    vi.mocked(dedup.isDuplicate).mockClear();
    await noterPassageReussi("demandes-reprise", new Date(MAINT.getTime() - 25 * MIN));
    await verifierPassageDemandes(MAINT);
    expect(vi.mocked(dedup.isDuplicate).mock.calls[0]).toEqual([
      "apporteurs-surveillance",
      "demandes-reprise-2026-12-01T12",
      3600,
    ]);
    vi.mocked(dedup.isDuplicate).mockResolvedValueOnce(true);
    vi.mocked(sendTelegramRaw).mockClear();
    expect(await verifierPassageDemandes(new Date(MAINT.getTime() + 10 * MIN))).toBe(false);
    expect(sendTelegramRaw).not.toHaveBeenCalled();
  });

  it("envoi refusé par Telegram : la clé est libérée pour le passage suivant", async () => {
    const { sendTelegramRaw } = await import("@/server/notifications/channels/telegram");
    const dedup = await import("@/server/notifications/dedup");
    vi.mocked(dedup.libererDedup).mockClear();
    vi.mocked(sendTelegramRaw).mockResolvedValueOnce(false);
    await noterPassageReussi("demandes-reprise", new Date(MAINT.getTime() - 25 * MIN));
    expect(await verifierPassageDemandes(MAINT)).toBe(false);
    expect(dedup.libererDedup).toHaveBeenCalledTimes(1);
  });
});
