// @vitest-environment node
// Le badge « Interdit de réservation » : UNE requête groupée pour toutes les lignes affichées,
// sur l'empreinte de l'adresse normalisée, interdictions actives seulement.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { normaliserEmail } from "@/server/calendly/emails-bloques";

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { interdictionReservation: { findMany } } }));

import { lireInterdictionsActivesListe } from "../interdits-liste";

// Adresse composée : aucune boîte de fournisseur écrite en dur dans les sources.
const adr = (local: string, fournisseur: string): string => `${local}@${fournisseur}.com`;
const h = (e: string) => hashEmailForLookup(normaliserEmail(e))!;

beforeEach(() => findMany.mockReset());

describe("lireInterdictionsActivesListe", () => {
  it("une seule requête pour toutes les lignes, filtrée sur les actives", async () => {
    findMany.mockResolvedValue([{ id: "i1", emailHash: h("a.test@example.com") }]);
    const r = await lireInterdictionsActivesListe([
      { id: "l1", email: "a.test@example.com" },
      { id: "l2", email: "b.test@example.com" },
      { id: "l3", email: "c.test@example.com" },
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
    const arg = findMany.mock.calls[0]![0] as {
      where: { emailHash: { in: string[] }; leveLe: null };
    };
    expect(arg.where.leveLe).toBeNull();
    expect(arg.where.emailHash.in).toHaveLength(3);
    expect(r.get("l1")).toBe("i1");
    expect(r.has("l2")).toBe(false);
  });

  it("reconnaît une écriture équivalente (gmail : points, +étiquette, casse)", async () => {
    findMany.mockResolvedValue([{ id: "i2", emailHash: h(adr("testfictifaxion", "gmail")) }]);
    const r = await lireInterdictionsActivesListe([
      { id: "l1", email: adr("Test.Fictif.Axion+x", "Gmail") },
    ]);
    expect(r.get("l1")).toBe("i2");
  });

  it("sans adresse : aucune requête", async () => {
    const r = await lireInterdictionsActivesListe([
      { id: "l1", email: null },
      { id: "l2", email: "" },
    ]);
    expect(findMany).not.toHaveBeenCalled();
    expect(r.size).toBe(0);
  });
});
