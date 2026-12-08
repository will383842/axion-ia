// @vitest-environment node

/**
 * C7d : la purge de la trace d'arrivée est BORNÉE (13 mois) et ne touche que la trace.
 * Jamais un contact, une demande ni un rendez-vous.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  deleteMany: vi.fn(async (_args: unknown) => ({ count: 2 })),
  executeRaw: vi.fn(async (..._args: unknown[]) => 3),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { rendezVousArrivee: { deleteMany: h.deleteMany }, $executeRaw: h.executeRaw },
}));

import { ARRIVEE_CONSERVATION_MOIS } from "@/lib/arrivee";
import { effacerArriveesEchues, limiteArrivee } from "../arrivee-purge";

describe("purge de la trace d'arrivée", () => {
  beforeEach(() => {
    h.deleteMany.mockClear();
    h.executeRaw.mockClear();
  });

  it("la durée est de 13 mois, bornée", () => {
    expect(ARRIVEE_CONSERVATION_MOIS).toBe(13);
    const limite = limiteArrivee(new Date("2026-12-08T00:00:00Z"));
    expect(limite.toISOString().slice(0, 10)).toBe("2025-11-08");
  });

  it("supprime les lignes de la trace plus anciennes que la limite, et rend les comptes", async () => {
    const bilan = await effacerArriveesEchues(new Date("2026-12-08T00:00:00Z"));
    expect(bilan).toEqual({ rendezVous: 2, demandes: 3 });
    const arg = h.deleteMany.mock.calls[0]![0] as { where: { createdAt: { lt: Date } } };
    expect(arg.where.createdAt.lt.toISOString().slice(0, 10)).toBe("2025-11-08");
  });

  it("table absente (P2021) : rien à faire, sans erreur", async () => {
    h.deleteMany.mockRejectedValueOnce(Object.assign(new Error("absente"), { code: "P2021" }));
    await expect(effacerArriveesEchues()).resolves.toMatchObject({ rendezVous: 0 });
  });

  it("une autre erreur remonte", async () => {
    h.deleteMany.mockRejectedValueOnce(new Error("panne"));
    await expect(effacerArriveesEchues()).rejects.toThrow("panne");
  });

  it("🛑 le code ne touche que la trace : aucune suppression d'un contact, d'une demande ou d'un rendez-vous", () => {
    const code = readFileSync(
      join(process.cwd(), "src", "server", "calendly", "arrivee-purge.ts"),
      "utf8",
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^[ \t]*\/\/.*$/gm, "");
    // Une seule suppression, sur la trace.
    expect(code.match(/\.\s*(deleteMany|delete)\s*\(/g)).toHaveLength(1);
    expect(code).toMatch(/rendezVousArrivee\.deleteMany/);
    expect(code).not.toMatch(/DELETE\s+FROM/i);
    expect(code).not.toMatch(/calendlyEvent|submission\./i);
    // Le SQL est un UPDATE qui retire la seule clé funnel.arrivee.
    expect(code).toContain(`#- '{funnel,arrivee}'`);
    expect(code).toMatch(/UPDATE "submissions" SET "details"/);
  });
});
