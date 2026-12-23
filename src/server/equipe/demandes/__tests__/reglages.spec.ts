/**
 * @vitest-environment node
 */
import { describe, it, expect, vi } from "vitest";

import { ecrireInformation, jjmmaaaa, lireInformation } from "../reglages";

const MEMBRE = "11111111-1111-4111-8111-111111111111";

describe("lireInformation", () => {
  it("sans ligne : active", async () => {
    const db = { teamMemberReglage: { findUnique: vi.fn().mockResolvedValue(null) } };
    expect(await lireInformation(MEMBRE, db as never)).toEqual({
      etat: "active",
      motif: null,
      depuisAt: null,
    });
  });
  it("table absente (P2021) : active", async () => {
    const db = { teamMemberReglage: { findUnique: vi.fn().mockRejectedValue({ code: "P2021" }) } };
    expect((await lireInformation(MEMBRE, db as never)).etat).toBe("active");
  });
  it("erreur de base : pause", async () => {
    const db = {
      teamMemberReglage: { findUnique: vi.fn().mockRejectedValue(new Error("connexion")) },
    };
    expect((await lireInformation(MEMBRE, db as never)).etat).toBe("pause");
  });
  it("ligne en pause : état, motif et date", async () => {
    const depuisAt = new Date("2026-12-01T10:00:00Z");
    const db = {
      teamMemberReglage: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ information: "pause", motif: "fin_de_contrat", depuisAt }),
      },
    };
    expect(await lireInformation(MEMBRE, db as never)).toEqual({
      etat: "pause",
      motif: "fin_de_contrat",
      depuisAt,
    });
  });
});

function fauxDb() {
  const tx = { teamMemberReglage: { upsert: vi.fn() }, teamMemberEvent: { create: vi.fn() } };
  return { tx, db: { $transaction: async (cb: (t: unknown) => unknown) => cb(tx) } };
}

describe("ecrireInformation", () => {
  it("pause sans motif : refusée, rien d'écrit", async () => {
    const { tx, db } = fauxDb();
    await expect(
      ecrireInformation(MEMBRE, "pause", null, "admin-1", new Date(), db as never),
    ).rejects.toThrow("motif_requis");
    await expect(
      ecrireInformation(MEMBRE, "pause", "libre" as never, "admin-1", new Date(), db as never),
    ).rejects.toThrow();
    expect(tx.teamMemberReglage.upsert).not.toHaveBeenCalled();
    expect(tx.teamMemberEvent.create).not.toHaveBeenCalled();
  });
  it("pause : ligne et événement sans nom", async () => {
    const { tx, db } = fauxDb();
    await ecrireInformation(
      MEMBRE,
      "pause",
      "choix_commercial",
      "admin-1",
      new Date("2026-12-05T00:00:00Z"),
      db as never,
    );
    expect(tx.teamMemberReglage.upsert.mock.calls[0]![0].create).toMatchObject({
      memberId: MEMBRE,
      information: "pause",
      motif: "choix_commercial",
      parId: "admin-1",
    });
    expect(tx.teamMemberEvent.create.mock.calls[0]![0].data).toEqual({
      memberId: MEMBRE,
      action: "information.pause",
      actor: "admin-1",
      details: { motif: "choix_commercial" },
    });
  });
  it("reprise : motif vidé, événement information.reprise", async () => {
    const { tx, db } = fauxDb();
    await ecrireInformation(MEMBRE, "active", null, "admin-1", new Date(), db as never);
    expect(tx.teamMemberReglage.upsert.mock.calls[0]![0].update).toMatchObject({
      information: "active",
      motif: null,
    });
    expect(tx.teamMemberEvent.create.mock.calls[0]![0].data.action).toBe("information.reprise");
  });
});

describe("jjmmaaaa", () => {
  it("date à l'heure de Paris, pas en UTC", () => {
    // 23 h 30 UTC le 31/12 = 00 h 30 le 01/01 à Paris
    expect(jjmmaaaa(new Date("2026-12-31T23:30:00Z"))).toBe("01/01/2027");
    expect(jjmmaaaa(new Date("2026-07-14T10:00:00Z"))).toBe("14/07/2026");
  });
});
