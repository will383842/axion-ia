/**
 * @vitest-environment node
 *
 * B2 (audit ZA 09/12/2026) : `viderBrouillon` vit dans un module sans `server-only` (le worker retire des pages
 * et purge des dossiers). Il efface le FICHIER privé du brouillon et vide la ligne par `update` : rien d'autre.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const RACINE = mkdtempSync(join(tmpdir(), "vidage-"));
process.env["TEAM_PHOTO_PRIVATE_PATH"] = RACINE;
const m = vi.hoisted(() => ({ findUnique: vi.fn(), updateMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamPageBrouillon: { findUnique: m.findUnique, updateMany: m.updateMany } },
}));

import { viderBrouillon } from "../page-equipe-brouillon-vidage";

const ID = "11111111-1111-4111-8111-111111111111";
const REL = "brouillons/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg";

beforeEach(() => {
  vi.resetAllMocks();
  m.updateMany.mockResolvedValue({ count: 1 });
  mkdirSync(join(RACINE, "brouillons"), { recursive: true });
  writeFileSync(join(RACINE, REL), "x");
});
afterAll(() => rmSync(RACINE, { recursive: true, force: true }));

describe("viderBrouillon (sans server-only)", () => {
  it("retire le fichier privé et vide la ligne par update", async () => {
    m.findUnique.mockResolvedValue({ photoChemin: REL });
    await viderBrouillon(ID);
    expect(existsSync(join(RACINE, REL))).toBe(false);
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { apporteurId: ID },
      data: { reponses: {}, photoChemin: null, photoAvertissement: null },
    });
  });

  it("aucun brouillon : sans effet, sans exception", async () => {
    m.findUnique.mockResolvedValue(null);
    await expect(viderBrouillon(ID)).resolves.toBeUndefined();
  });

  it("refuse tout chemin hors du dossier des brouillons", async () => {
    writeFileSync(join(RACINE, "autre.jpg"), "x");
    m.findUnique.mockResolvedValue({ photoChemin: "../autre.jpg" });
    await viderBrouillon(ID);
    expect(existsSync(join(RACINE, "autre.jpg"))).toBe(true);
  });
});
