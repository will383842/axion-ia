// @vitest-environment node

/**
 * C7d : la purge de la trace d'arrivée est BORNÉE (13 mois) et ne touche que la trace.
 * Jamais un contact, une demande ni un rendez-vous.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  updateMany: vi.fn(async (_args: unknown) => ({ count: 2 })),
  executeRaw: vi.fn(async (..._args: unknown[]) => 3),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { rendezVousArrivee: { updateMany: h.updateMany }, $executeRaw: h.executeRaw },
}));

import { ARRIVEE_CONSERVATION_MOIS } from "@/lib/arrivee";
import { effacerArriveesEchues, limiteArrivee } from "../arrivee-purge";

describe("purge de la trace d'arrivée", () => {
  beforeEach(() => {
    h.updateMany.mockClear();
    h.executeRaw.mockClear();
  });

  it("la durée est de 13 mois, bornée", () => {
    expect(ARRIVEE_CONSERVATION_MOIS).toBe(13);
    const limite = limiteArrivee(new Date("2026-12-08T00:00:00Z"));
    expect(limite.toISOString().slice(0, 10)).toBe("2025-11-08");
  });

  it("vide page et canal des lignes plus anciennes que la limite, et rend les comptes", async () => {
    const bilan = await effacerArriveesEchues(new Date("2026-12-08T00:00:00Z"));
    expect(bilan).toEqual({ rendezVous: 2, demandes: 0 });
    expect(h.executeRaw).not.toHaveBeenCalled();
    const arg = h.updateMany.mock.calls[0]![0] as {
      where: { createdAt: { lt: Date } };
      data: unknown;
    };
    expect(arg.where.createdAt.lt.toISOString().slice(0, 10)).toBe("2025-11-08");
    expect(arg.data).toEqual({ pageArrivee: null, canalArrivee: null });
  });

  it("table absente (P2021) : rien à faire, sans erreur", async () => {
    h.updateMany.mockRejectedValueOnce(Object.assign(new Error("absente"), { code: "P2021" }));
    await expect(effacerArriveesEchues()).resolves.toMatchObject({ rendezVous: 0 });
  });

  it("une autre erreur remonte", async () => {
    h.updateMany.mockRejectedValueOnce(new Error("panne"));
    await expect(effacerArriveesEchues()).rejects.toThrow("panne");
  });

  it("🛑 le code ne touche que la trace : aucune suppression du tout (cliquet RGPD 39-5)", () => {
    const code = readFileSync(
      join(process.cwd(), "src", "server", "calendly", "arrivee-purge.ts"),
      "utf8",
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^[ \t]*\/\/.*$/gm, "");
    // Aucune suppression : la ligne reste, seuls la page et le canal sont vidés.
    expect(code).not.toMatch(/\.\s*(deleteMany|delete)\s*\(/);
    expect(code).toMatch(/rendezVousArrivee\.updateMany/);
    expect(code).not.toMatch(/DELETE\s+FROM/i);
    expect(code).not.toMatch(/calendlyEvent|submission\./i);
    // 🛑 Aucune purge ne touche `submissions` (décision de Will : on ne purge jamais les données d'une personne).
    expect(code).not.toMatch(/submissions/i);
    expect(code).not.toMatch(/\$executeRaw|\$queryRaw|\$transaction/);
    expect(code).not.toContain("funnel");
  });
});
