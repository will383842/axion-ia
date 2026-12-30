import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  store: new Map<string, string>(),
  dedup: new Map<string, number>(),
  horloge: 0,
  alertes: [] as Array<{ jobId: string; niveau?: string }>,
}));

vi.mock("@/lib/redis", () => ({
  redis: {
    set: vi.fn(async (k: string, v: string) => void d.store.set(k, v)),
    get: vi.fn(async (k: string) => d.store.get(k) ?? null),
    del: vi.fn(async (k: string) => (d.store.delete(k) ? 1 : 0)),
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
  // Vrai magasin à durée de vie, sur l'horloge du test (d.horloge).
  isDuplicate: vi.fn(async (_c: string, k: string, ttl: number) => {
    const fin = d.dedup.get(k);
    if (fin !== undefined && fin > d.horloge) return true;
    d.dedup.set(k, d.horloge + ttl * 1000);
    return false;
  }),
  libererDedup: vi.fn(async (_c: string, k: string) => void d.dedup.delete(k)),
}));

import {
  enRetard,
  noterPassageReussi,
  verifierPassages,
  verifierPassageDemandes,
  demandesEnRetard,
  texteDemandesAbsent,
  texteDemandesRetabli,
  SEUIL_HEURES,
} from "../surveillance-passages";

const H = 3_600_000;
const MAINT = new Date("2026-12-01T12:00:00Z");

beforeEach(() => {
  d.store.clear();
  d.alertes.length = 0;
  d.dedup.clear();
  delete process.env.REDIS_URL;
});

describe("seuils", () => {
  it("26 h pour le quotidien, 3 h pour l'horaire", () => {
    expect(SEUIL_HEURES).toEqual({
      "reseau-quotidien": 26,
      "reseau-facturation": 3,
      "reponses-entrantes": 2,
    });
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

  const envois = async () => {
    const { sendTelegramRaw } = await import("@/server/notifications/channels/telegram");
    return vi.mocked(sendTelegramRaw);
  };
  const retardDe = (min: number, a: Date) => new Date(a.getTime() - min * MIN);

  it("25 min de retard : une alerte, salon Incidents, texte exact, sans coordonnée ni tiers", async () => {
    const send = await envois();
    send.mockClear();
    d.horloge = MAINT.getTime();
    await noterPassageReussi("demandes-reprise", retardDe(25, MAINT));
    expect(await verifierPassageDemandes(MAINT)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].text).toBe(
      "⚠️ PANNE · Le passage des demandes n'a pas tourné depuis 25 min. Les relances et alertes des demandes sont en retard. Regarder les travaux en file.",
    );
    expect(send.mock.calls[0]![0].text).not.toMatch(/@|\d{6}|appeler/);
    expect(texteDemandesAbsent(25)).toContain("depuis 25 min");
  });

  it("pas de 2e alerte avant 6 h, relance après 6 h", async () => {
    const send = await envois();
    send.mockClear();
    const t0 = MAINT;
    d.horloge = t0.getTime();
    await noterPassageReussi("demandes-reprise", retardDe(25, t0));
    expect(await verifierPassageDemandes(t0)).toBe(true);
    for (const h of [1, 3, 5.9]) {
      const t = new Date(t0.getTime() + h * H);
      d.horloge = t.getTime();
      expect(await verifierPassageDemandes(t)).toBe(false);
    }
    expect(send).toHaveBeenCalledTimes(1);
    const t6 = new Date(t0.getTime() + 6.1 * H);
    d.horloge = t6.getTime();
    expect(await verifierPassageDemandes(t6)).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0].text).toContain("toujours en cours");
  });

  it("rétabli : un seul message quand l'horodatage redevient récent, puis silence", async () => {
    const send = await envois();
    send.mockClear();
    d.horloge = MAINT.getTime();
    await noterPassageReussi("demandes-reprise", retardDe(25, MAINT));
    await verifierPassageDemandes(MAINT);
    const t = new Date(MAINT.getTime() + 30 * MIN);
    d.horloge = t.getTime();
    await noterPassageReussi("demandes-reprise", retardDe(2, t));
    expect(await verifierPassageDemandes(t)).toBe(true);
    expect(send.mock.calls.at(-1)![0].text).toBe(texteDemandesRetabli());
    expect(send).toHaveBeenCalledTimes(2);
    const t2 = new Date(t.getTime() + 5 * MIN);
    d.horloge = t2.getTime();
    await noterPassageReussi("demandes-reprise", retardDe(1, t2));
    expect(await verifierPassageDemandes(t2)).toBe(false);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("jamais de « rétabli » sans alerte préalable", async () => {
    const send = await envois();
    send.mockClear();
    await noterPassageReussi("demandes-reprise", retardDe(2, MAINT));
    expect(await verifierPassageDemandes(MAINT)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("Redis absent (stub) : silence total", async () => {
    const send = await envois();
    send.mockClear();
    process.env.REDIS_URL = "redis://stub.invalid:6379";
    expect(await verifierPassageDemandes(MAINT)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("envoi refusé par Telegram : la clé est libérée, l'alerte repart au passage suivant", async () => {
    const send = await envois();
    send.mockClear();
    send.mockResolvedValueOnce(false);
    d.horloge = MAINT.getTime();
    await noterPassageReussi("demandes-reprise", retardDe(25, MAINT));
    expect(await verifierPassageDemandes(MAINT)).toBe(false);
    expect(await verifierPassageDemandes(MAINT)).toBe(true);
  });
});

describe("relevé des e-mails des apporteurs (2 h)", () => {
  const passageArgent = async () => {
    await noterPassageReussi("reseau-quotidien", new Date(MAINT.getTime() - 1 * H));
    await noterPassageReussi("reseau-facturation", new Date(MAINT.getTime() - 1 * H));
  };

  it("jamais relevé et jamais en échec : silence", async () => {
    await passageArgent();
    expect(await verifierPassages(MAINT)).toEqual([]);
  });

  it("dernier relevé réussi à plus de 2 h : alerte", async () => {
    await passageArgent();
    await noterPassageReussi("reponses-entrantes", new Date(MAINT.getTime() - 3 * H));
    expect(await verifierPassages(MAINT)).toEqual(["reponses-entrantes"]);
  });
});
