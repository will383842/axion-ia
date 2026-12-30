/** Une panne de lecture n'est pas « rien à attribuer » : seule une table absente rend une liste vide. */
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { commandeAAttribuer: { findMany: h.lire } } }));

import { lireCommandesAAttribuer } from "../commandes-a-attribuer";

describe("lireCommandesAAttribuer", () => {
  it.each(["P2021", "P2022"])("%s : liste vide", async (code) => {
    h.lire.mockRejectedValueOnce(Object.assign(new Error("absente"), { code }));
    await expect(lireCommandesAAttribuer()).resolves.toEqual([]);
  });

  it("autre panne : lève", async () => {
    h.lire.mockRejectedValueOnce(new Error("base muette"));
    await expect(lireCommandesAAttribuer()).rejects.toThrow("base muette");
  });
});
