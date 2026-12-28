// @vitest-environment node
/** Espace client (ADR 0086, lot L4) : avec le VRAI limiteur, un Redis en panne ferme les trois portes. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ exec: vi.fn(), cles: [] as string[] }));
vi.mock("@/lib/redis", () => {
  const pipe: Record<string, unknown> = { exec: d.exec };
  for (const c of ["zremrangebyscore", "zadd", "zcard", "pexpire"]) {
    pipe[c] = (cle: string) => (d.cles.push(cle), pipe);
  }
  return { redis: { pipeline: () => pipe, zrem: async () => 1 } };
});
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));

import { limiterParAdresse, limiterParIp, limiterRetrait } from "../acces/http";

const H = new Headers({ "x-real-ip": "203.0.113.7" });
const compte = (n: number) => [
  [null, 0],
  [null, 1],
  [null, n],
  [null, 1],
];

beforeEach(() => {
  d.cles.length = 0;
  d.exec.mockReset();
});

const PORTES = [
  ["le lien", () => limiterParIp("lien", H), 10],
  ["l'entrée", () => limiterParIp("entree", H), 10],
  ["la demande", () => limiterParIp("demande", H), 5],
  ["l'adresse", () => limiterParAdresse("e".repeat(64)), 5],
] as const;

describe.each(PORTES)("%s", (_, limiter, max) => {
  it("laisse passer jusqu'à la limite, refuse au-delà", async () => {
    d.exec.mockResolvedValueOnce(compte(max)).mockResolvedValueOnce(compte(max + 1));
    expect((await limiter()).allowed).toBe(true);
    expect((await limiter()).allowed).toBe(false);
  });

  it("Redis en panne : refus", async () => {
    d.exec.mockRejectedValue(new Error("ECONNREFUSED"));
    expect(await limiter()).toMatchObject({ allowed: false, panne: true });
  });
});

it("retirer un accès : limité par session, mais une panne ne l'empêche pas", async () => {
  d.exec.mockResolvedValueOnce(compte(20)).mockResolvedValueOnce(compte(21));
  expect((await limiterRetrait("JETON-A")).allowed).toBe(true);
  expect((await limiterRetrait("JETON-B")).allowed).toBe(false);
  expect(new Set(d.cles).size).toBe(2);
  expect(d.cles.join()).not.toContain("JETON");
  d.exec.mockRejectedValue(new Error("ECONNREFUSED"));
  expect(await limiterRetrait("JETON-A")).toMatchObject({ allowed: true });
});

it("chaque porte a sa clé", async () => {
  d.exec.mockResolvedValue(compte(1));
  for (const [, limiter] of PORTES) await limiter();
  expect(new Set(d.cles).size).toBe(4);
});
