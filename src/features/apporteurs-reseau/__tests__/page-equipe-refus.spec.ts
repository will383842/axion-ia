/**
 * @vitest-environment node
 *
 * Refus d'une page (`team_page_refus`) : actif tant que `annuleAt` est nul, réversible, table absente = aucun refus.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  upsert: vi.fn(),
  updateMany: vi.fn(),
  fiche: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamPageRefus: { findUnique: m.findUnique, upsert: m.upsert, updateMany: m.updateMany },
    teamMember: { updateMany: m.fiche },
    $transaction: m.transaction,
  },
}));

import { annulerRefus, enregistrerRefus, refusActif } from "../page-equipe-refus";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => vi.resetAllMocks());

describe("page-equipe-refus", () => {
  it("refusActif : vrai tant que annuleAt est nul, faux après annulation, faux sans ligne", async () => {
    const depuis = new Date("2026-12-05T10:00:00Z");
    m.findUnique.mockResolvedValueOnce({ refuseAt: depuis, annuleAt: null });
    expect(await refusActif(ID)).toEqual({ depuis });
    m.findUnique.mockResolvedValueOnce({ refuseAt: depuis, annuleAt: new Date() });
    expect(await refusActif(ID)).toBeNull();
    m.findUnique.mockResolvedValueOnce(null);
    expect(await refusActif(ID)).toBeNull();
  });

  it("table absente (P2021) : null ; autre erreur : relancée", async () => {
    m.findUnique.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "P2021" }));
    expect(await refusActif(ID)).toBeNull();
    m.findUnique.mockRejectedValueOnce(new Error("panne"));
    await expect(refusActif(ID)).rejects.toThrow("panne");
  });

  it("enregistrerRefus : upsert, refuseAt = maintenant, annuleAt = null, source espace", async () => {
    await enregistrerRefus(ID, "espace");
    const a = m.upsert.mock.calls[0]![0];
    expect(a.where).toEqual({ apporteurId: ID });
    expect(a.create).toMatchObject({ apporteurId: ID, annuleAt: null, source: "espace" });
    expect(a.update).toMatchObject({ annuleAt: null, source: "espace" });
    expect(a.update.refuseAt).toBeInstanceOf(Date);
  });

  it("enregistrerRefus : la version de la fiche avance dans la MÊME transaction", async () => {
    m.upsert.mockReturnValue("refus");
    m.fiche.mockReturnValue("fiche");
    await enregistrerRefus(ID, "espace");
    expect(m.transaction).toHaveBeenCalledWith(["refus", "fiche"]);
    const a = m.fiche.mock.calls[0]![0];
    expect(a.where).toEqual({ apporteurReseauId: ID });
    expect(a.data.updatedAt).toEqual(m.upsert.mock.calls[0]![0].update.refuseAt);
  });

  it("annulerRefus : pose annuleAt sur le refus actif, ne supprime rien", async () => {
    await annulerRefus(ID);
    const a = m.updateMany.mock.calls[0]![0];
    expect(a.where).toEqual({ apporteurId: ID, annuleAt: null });
    expect(a.data.annuleAt).toBeInstanceOf(Date);
  });
});
