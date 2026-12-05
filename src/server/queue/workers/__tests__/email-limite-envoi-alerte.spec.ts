/**
 * Quand la limite d'envoi (40/h) retient la file des e-mails, une alerte console part, au plus
 * une fois par heure ; une panne de l'alerte ne touche jamais un envoi ; aucun e-mail n'est
 * utilisé pour prévenir (il serait lui-même retenu).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  creer: vi.fn(),
  trouver: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { alerteSysteme: { findFirst: d.trouver, create: d.creer } },
}));
vi.mock("bullmq", () => ({ Queue: class {} }));
vi.mock("../../connection", () => ({ getBullConnectionOrThrow: () => ({}) }));
vi.mock("@/lib/redis", () => ({ redis: { set: d.set, del: d.del } }));

import { ALERTE_CATALOGUE } from "@/server/qualiopi/alertes/catalogue";

import { CODE_ALERTE_LIMITE_ENVOI, verifierLimiteEnvoi } from "../email-limite-envoi-alerte";

function file(o: { ttl?: number; attente?: number; erreur?: boolean } = {}) {
  return {
    getRateLimitTtl: vi.fn(async () => {
      if (o.erreur) throw new Error("redis down");
      return o.ttl ?? 0;
    }),
    getWaitingCount: vi.fn(async () => o.attente ?? 0),
    add: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  d.set.mockResolvedValue("OK");
  d.creer.mockResolvedValue({ id: "x" });
  d.trouver.mockResolvedValue(null);
});

describe("alerte « envois retardés par la limite »", () => {
  it("le code est au catalogue, sans résolution auto, avec un guichet", () => {
    expect(ALERTE_CATALOGUE[CODE_ALERTE_LIMITE_ENVOI]?.resolutionAuto).toBe(false);
    expect(ALERTE_CATALOGUE[CODE_ALERTE_LIMITE_ENVOI]?.guichet).toBeTruthy();
  });

  it("limite active et envois en attente : une alerte, sans cibleId", async () => {
    const q = file({ ttl: 1_200_000, attente: 12 });
    expect(await verifierLimiteEnvoi(q as never, 40)).toBe(true);
    expect(d.creer).toHaveBeenCalledTimes(1);
    const a = d.creer.mock.calls[0]![0].data;
    expect(a.code).toBe(CODE_ALERTE_LIMITE_ENVOI);
    expect(a.cibleId).toBeUndefined();
    expect(q.add).not.toHaveBeenCalled(); // aucun e-mail, aucun job
  });

  it("une alerte déjà ouverte : pas de doublon", async () => {
    d.trouver.mockResolvedValue({ id: "ouverte" });
    expect(await verifierLimiteEnvoi(file({ ttl: 5000, attente: 3 }) as never, 40)).toBe(false);
    expect(d.creer).not.toHaveBeenCalled();
  });

  it("pas de limite active, ou file vide : aucune alerte", async () => {
    expect(await verifierLimiteEnvoi(file({ ttl: 0, attente: 5 }) as never, 40)).toBe(false);
    expect(await verifierLimiteEnvoi(file({ ttl: 5000, attente: 0 }) as never, 40)).toBe(false);
    expect(d.creer).not.toHaveBeenCalled();
  });

  it("au plus une par heure : le marqueur Redis déjà posé bloque", async () => {
    d.set.mockResolvedValue(null);
    expect(await verifierLimiteEnvoi(file({ ttl: 5000, attente: 3 }) as never, 40)).toBe(false);
    expect(d.creer).not.toHaveBeenCalled();
    expect(d.set).toHaveBeenCalledWith(expect.any(String), "1", "EX", 3600, "NX");
  });

  it("une panne de l'alerte ne lève jamais et libère le marqueur", async () => {
    d.creer.mockRejectedValue(new Error("base down"));
    await expect(verifierLimiteEnvoi(file({ ttl: 5000, attente: 3 }) as never, 40)).resolves.toBe(
      false,
    );
    expect(d.del).toHaveBeenCalled();
  });

  it("une panne Redis ne lève jamais", async () => {
    await expect(verifierLimiteEnvoi(file({ erreur: true }) as never, 40)).resolves.toBe(false);
  });
});
