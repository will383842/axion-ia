// Deux alertes critiques (passage quotidien / passage horaire) avaient le MÊME objet une fois borné à
// 45 caractères : la différence arrivait après la coupure. Elle est maintenant au début du titre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ alertes: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/redis", () => ({
  redis: { set: vi.fn(), get: vi.fn(async () => null) },
}));
vi.mock("../alerte-interne", () => ({
  alerteInterne: vi.fn(async (a: Record<string, unknown>) => {
    d.alertes.push(a);
    return true;
  }),
}));
vi.mock("@/server/notifications/routing", () => ({ resolveTelegramTarget: () => null }));
vi.mock("@/server/notifications/channels/telegram", () => ({ sendTelegramRaw: vi.fn() }));
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: vi.fn(async () => false),
  libererDedup: vi.fn(),
}));

import { qualiopiAlerteInterneSubject } from "@/lib/email/templates/qualiopi-alerte-interne";
import { verifierPassages } from "../surveillance-passages";

beforeEach(() => {
  d.alertes.length = 0;
  delete process.env.REDIS_URL;
});

describe("objets des alertes de passage absent", () => {
  it("les deux passages ont des objets différents, après bornage à 45 caractères", async () => {
    await verifierPassages(new Date("2026-12-01T12:00:00Z"));
    expect(d.alertes).toHaveLength(2);
    const objets = d.alertes.map((a) =>
      qualiopiAlerteInterneSubject("fr", {
        niveau: a.niveau ?? "critique",
        code: a.code,
        titre: a.titre,
        rubrique: "apporteurs",
      }),
    );
    expect(new Set(objets).size).toBe(2);
    expect(objets.find((o) => /quotidien/i.test(o))).toBeDefined();
    expect(objets.find((o) => /horaire/i.test(o))).toBeDefined();
    for (const o of objets) expect(o.length).toBeLessThanOrEqual(45);
  });
});
