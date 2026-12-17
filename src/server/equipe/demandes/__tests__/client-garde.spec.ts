// Écritures du client (lot L5) : conditionnelles, jamais deux fois, créneaux fermés.
import { describe, expect, it, vi } from "vitest";

import { enregistrerCreneauClient, enregistrerRienRecu } from "../client-garde";

type Faux = { teamMemberDemande: { updateMany: ReturnType<typeof vi.fn> } };
const ID = "11111111-2222-4333-8444-555555555555";
const CLIC = new Date("2026-12-16T13:00:00Z"); // mercredi

function db(ligne: Record<string, unknown> | null, count = 1) {
  return {
    teamMemberDemande: {
      findUnique: vi.fn().mockResolvedValue(ligne),
      updateMany: vi.fn().mockResolvedValue({ count }),
    },
  } as never;
}
const base = {
  regime: "garde_v3",
  rappelPersonneAt: CLIC,
  rappelPersonneIssue: "message_laisse",
  clientCreneau: null,
  clientRienRecuAt: null,
};

describe("enregistrerCreneauClient", () => {
  it("écrit sous condition (colonne à null) et rend ok", async () => {
    const d = db(base);
    expect(await enregistrerCreneauClient(ID, "2026-12-17_matin", new Date(), d)).toBe("ok");
    const arg = (d as unknown as Faux).teamMemberDemande.updateMany.mock.calls[0]![0];
    expect(arg.where).toMatchObject({ id: ID, regime: "garde_v3", clientCreneau: null });
    expect(arg.data.clientCreneau).toBe("2026-12-17_matin");
  });
  it("« peu importe » est permis", async () => {
    expect(await enregistrerCreneauClient(ID, "peu_importe", new Date(), db(base))).toBe("ok");
  });
  it("refuse un code qui n'est pas proposé, sans rien écrire", async () => {
    const d = db(base);
    expect(await enregistrerCreneauClient(ID, "2026-12-25_matin", new Date(), d)).toBe(
      "introuvable",
    );
    expect(await enregistrerCreneauClient(ID, "<script>", new Date(), d)).toBe("introuvable");
    expect((d as unknown as Faux).teamMemberDemande.updateMany).not.toHaveBeenCalled();
  });
  it("déjà choisi : « deja », sans écrire", async () => {
    const d = db({ ...base, clientCreneau: "peu_importe" });
    expect(await enregistrerCreneauClient(ID, "2026-12-17_matin", new Date(), d)).toBe("deja");
    expect((d as unknown as Faux).teamMemberDemande.updateMany).not.toHaveBeenCalled();
  });
  it("course perdue (count 0) : « deja »", async () => {
    expect(await enregistrerCreneauClient(ID, "2026-12-17_matin", new Date(), db(base, 0))).toBe(
      "deja",
    );
  });
  it("demande hors régime ou sans message laissé : introuvable", async () => {
    expect(
      await enregistrerCreneauClient(ID, "peu_importe", new Date(), db({ ...base, regime: null })),
    ).toBe("introuvable");
    expect(
      await enregistrerCreneauClient(
        ID,
        "peu_importe",
        new Date(),
        db({ ...base, rappelPersonneIssue: "joint" }),
      ),
    ).toBe("introuvable");
  });
  it("colonnes absentes (P2022) : rien n'est écrit (« introuvable »)", async () => {
    const d = {
      teamMemberDemande: { findUnique: vi.fn().mockRejectedValue({ code: "P2022" }) },
    } as never;
    expect(await enregistrerCreneauClient(ID, "peu_importe", new Date(), d)).toBe("introuvable");
  });
});

describe("enregistrerRienRecu", () => {
  it("écrit une fois, puis « deja »", async () => {
    expect(await enregistrerRienRecu(ID, new Date(), db(base))).toBe("ok");
    expect(
      await enregistrerRienRecu(ID, new Date(), db({ ...base, clientRienRecuAt: new Date() })),
    ).toBe("deja");
    expect(await enregistrerRienRecu(ID, new Date(), db(base, 0))).toBe("deja");
  });
  it("sans clic du collaborateur : introuvable", async () => {
    expect(await enregistrerRienRecu(ID, new Date(), db({ ...base, rappelPersonneAt: null }))).toBe(
      "introuvable",
    );
  });
});
