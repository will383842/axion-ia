/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ find: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { siteSetting: { findUnique: m.find } } }));

import { lireContenuFondateurServeur } from "../fondateur-serveur";

describe("lireContenuFondateurServeur", () => {
  it("ligne absente ou base en erreur → vide, sans exception", async () => {
    m.find.mockResolvedValueOnce(null);
    expect((await lireContenuFondateurServeur()).updatedAt).toBeNull();
    m.find.mockRejectedValueOnce(new Error("db"));
    const r = await lireContenuFondateurServeur();
    expect(r.contenu.parcours).toEqual([]);
  });

  it("lit la valeur et la date", async () => {
    const d = new Date("2026-12-01T00:00:00Z");
    m.find.mockResolvedValueOnce({ value: { declic: "Réel." }, updatedAt: d });
    const r = await lireContenuFondateurServeur();
    expect(r.contenu.declic).toBe("Réel.");
    expect(r.updatedAt).toBe(d);
  });
});
