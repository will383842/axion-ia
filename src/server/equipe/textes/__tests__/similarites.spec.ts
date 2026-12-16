/**
 * @vitest-environment node
 *
 * [DUP-1b] Lecture groupée de la dernière similarité mesurée par fiche.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ actif: vi.fn(), findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamPageAmelioration: { findMany: m.findMany } } }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { antiDoublon: "equipe.anti_doublon" },
  interrupteurEquipeActif: m.actif,
}));

import { lireSimilarites } from "../similarites";

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env["DATABASE_URL"];
  m.actif.mockResolvedValue(true);
  m.findMany.mockResolvedValue([]);
});

describe("lireSimilarites", () => {
  it("interrupteur éteint : carte vide, aucune requête", async () => {
    m.actif.mockResolvedValue(false);
    expect((await lireSimilarites(["a"])).size).toBe(0);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("base stub : carte vide, aucune requête", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect((await lireSimilarites(["a"])).size).toBe(0);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("aucune fiche : carte vide, aucune requête", async () => {
    expect((await lireSimilarites([])).size).toBe(0);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it("table absente (P2021) : carte vide", async () => {
    m.findMany.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    expect((await lireSimilarites(["a"])).size).toBe(0);
  });

  it("une requête pour toutes les fiches ; la plus récente mesure non nulle gagne", async () => {
    m.findMany.mockResolvedValue([
      { memberId: "a", similariteMax: "0.420" }, // la plus récente d'abord
      { memberId: "a", similariteMax: "0.100" },
      { memberId: "b", similariteMax: 0.05 },
    ]);
    const r = await lireSimilarites(["a", "b", "c"]);
    expect(m.findMany).toHaveBeenCalledTimes(1);
    const arg = m.findMany.mock.calls[0]![0];
    expect(arg.where).toMatchObject({
      memberId: { in: ["a", "b", "c"] },
      nature: "similarite",
      similariteMax: { not: null },
    });
    expect(arg.orderBy).toEqual({ creeLe: "desc" });
    expect(r.get("a")).toBe(0.42);
    expect(r.get("b")).toBe(0.05);
    expect(r.has("c")).toBe(false);
  });
});
