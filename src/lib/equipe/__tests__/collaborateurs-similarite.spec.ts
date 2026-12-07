/**
 * @vitest-environment node
 *
 * [DUP-1b] Les lecteurs publics ajoutent `similariteMax` (une seule requête de plus pour toute la liste).
 * Interrupteur éteint, stub ou table absente : `null`, aucun effet sur l'indexation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  lire: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: { findFirst: m.findFirst, findMany: m.findMany }, authorProfile: {} },
}));
vi.mock("@/server/equipe/textes/similarites", () => ({ lireSimilarites: m.lire }));

import { getPublishedMember, listPublishedMembers } from "../collaborateurs";

const URL_AVANT = process.env["DATABASE_URL"];
beforeEach(() => {
  vi.clearAllMocks();
  process.env["DATABASE_URL"] = "postgresql://u:p@db.example:5432/x";
  m.lire.mockResolvedValue(new Map());
});
afterEach(() => {
  process.env["DATABASE_URL"] = URL_AVANT;
});

const ligne = (id: string, slug: string) => ({
  id,
  slug,
  firstName: slug,
  status: "publie",
  apporteurReseauId: null,
  photoValideeAt: null,
});

describe("similariteMax sur les fiches publiques", () => {
  it("liste : UNE lecture groupée, la valeur est portée par la bonne fiche", async () => {
    m.findMany.mockResolvedValue([ligne("a", "ana"), ligne("b", "bea"), ligne("c", "cleo")]);
    m.lire.mockResolvedValue(new Map([["b", 0.42]]));
    const l = await listPublishedMembers();
    expect(m.lire).toHaveBeenCalledTimes(1);
    expect(m.lire).toHaveBeenCalledWith(["a", "b", "c"]);
    expect(l.map((x) => x.similariteMax)).toEqual([null, 0.42, null]);
  });

  it("l'identifiant interne ne sort jamais de la fiche publique", async () => {
    m.findMany.mockResolvedValue([ligne("a", "ana")]);
    const [f] = await listPublishedMembers();
    expect(f).not.toHaveProperty("id");
    m.findFirst.mockResolvedValue(ligne("a", "ana"));
    expect(await getPublishedMember("ana")).not.toHaveProperty("id");
  });

  it("une fiche : valeur lue pour son identifiant", async () => {
    m.findFirst.mockResolvedValue(ligne("a", "ana"));
    m.lire.mockResolvedValue(new Map([["a", 0.5]]));
    expect((await getPublishedMember("ana"))?.similariteMax).toBe(0.5);
  });

  it("interrupteur éteint (carte vide) : null", async () => {
    m.findFirst.mockResolvedValue(ligne("a", "ana"));
    expect((await getPublishedMember("ana"))?.similariteMax).toBeNull();
  });

  it("base stub : null / [] sans lire les similarités", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await getPublishedMember("ana")).toBeNull();
    expect(await listPublishedMembers()).toEqual([]);
    expect(m.lire).not.toHaveBeenCalled();
  });

  it("liste vide : aucune lecture de similarités", async () => {
    m.findMany.mockResolvedValue([]);
    expect(await listPublishedMembers()).toEqual([]);
    expect(m.lire).not.toHaveBeenCalled();
  });
});
