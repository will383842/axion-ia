// « L'entreprise dit ne pas connaître l'apporteur » sur une présentation DÉJÀ confirmée :
// le statut passe à `dementie` et l'e-mail « non retenue » est annoncé (motif neutre).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  updateMany: vi.fn(),
  annoncerRefus: vi.fn(async () => true),
  nee: vi.fn(async (_id: string) => false),
}));
vi.mock("../offre-acceptee", async (orig) => ({
  ...(await orig<typeof import("../offre-acceptee")>()),
  presentationNeeDUneAcceptation: h.nee,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { presentationEntreprise: { updateMany: h.updateMany } },
}));
vi.mock("../refus-annonce", () => ({ annoncerRefus: h.annoncerRefus }));

import { dementirPresentation } from "../presentations";

describe("dementirPresentation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.nee.mockResolvedValue(false);
  });

  it("T3 (c) : une réservation née d'une acceptation d'offre ne peut PAS être démentie (vaut échange, avenant [X].3)", async () => {
    h.nee.mockResolvedValue(true);
    h.updateMany.mockResolvedValue({ count: 1 });
    const r = await dementirPresentation("p1");
    expect(r).toEqual({
      ok: false,
      message: "Demande faite depuis la page : vaut échange (avenant [X].3).",
    });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.annoncerRefus).not.toHaveBeenCalled();
  });

  it("accepte une présentation confirmée, pose `dementie` et annonce le refus", async () => {
    h.updateMany.mockResolvedValue({ count: 1 });
    expect(await dementirPresentation("p1")).toEqual({ ok: true });
    expect(h.updateMany).toHaveBeenCalledWith({
      where: { id: "p1", statut: { in: ["reservee", "confirmee"] } },
      data: { statut: "dementie" },
    });
    expect(h.annoncerRefus).toHaveBeenCalledWith("p1", "dementie");
  });

  it("présentation plus en cours : rien n'est annoncé", async () => {
    h.updateMany.mockResolvedValue({ count: 0 });
    expect((await dementirPresentation("p1")).ok).toBe(false);
    expect(h.annoncerRefus).not.toHaveBeenCalled();
  });
});
