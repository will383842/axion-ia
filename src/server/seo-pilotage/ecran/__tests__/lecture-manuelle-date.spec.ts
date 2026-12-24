// A4 / B2 : la date de lecture ne dépasse jamais le jour de Paris.
import { describe, expect, it, vi } from "vitest";
import { jourDeParis, QUESTIONS_COPILOT, clesActives } from "../lecture-manuelle";
import { deposerFiche } from "../lecture-manuelle-stockage";

const brut = (lueLe: string) => ({
  lueLe,
  lignes: Object.fromEntries(clesActives().map((c) => [c, { statut: "non_lue" }])),
  copilot: QUESTIONS_COPILOT.map((question) => ({ question, reponse: "r" })),
});
// 23 h 30 UTC le 23 : déjà le 24 à Paris.
const maintenant = new Date("2026-12-23T23:30:00Z");

describe("jour de Paris", () => {
  it("bascule avant minuit UTC", () => {
    expect(jourDeParis(maintenant)).toBe("2026-12-24");
  });
  it("le jour de Paris est accepté", async () => {
    const redis = { get: vi.fn(), set: vi.fn() };
    expect((await deposerFiche(redis, brut("2026-12-24"), maintenant)).ok).toBe(true);
    expect(redis.set).toHaveBeenCalledOnce();
  });
  it("une date postérieure est refusée, rien n'est écrit", async () => {
    const redis = { get: vi.fn(), set: vi.fn() };
    const r = await deposerFiche(redis, brut("2026-12-25"), maintenant);
    expect(r).toMatchObject({ ok: false });
    expect(redis.set).not.toHaveBeenCalled();
  });
});
