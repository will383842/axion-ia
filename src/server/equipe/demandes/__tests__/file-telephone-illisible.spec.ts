/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string) => {
    if (v === "ILLISIBLE") throw new Error("abîmé");
    return v;
  },
}));

import { lireFileRappel } from "../file-rappel";
import { lireTelephone } from "../telephone-lisible";

const maintenant = new Date("2026-12-08T10:00:00+01:00");

function demande(id: string, submissionId: string) {
  return {
    id,
    submissionId,
    memberId: "m1",
    rappelSouhaite: true,
    informe: "avec_coordonnees",
    creeAt: new Date("2026-12-08T09:30:00+01:00"),
    transmiseAt: new Date("2026-12-08T09:31:00+01:00"),
    fenetreRappelFinAt: new Date("2026-12-08T13:31:00+01:00"),
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
  };
}

describe("téléphone illisible dans les files de la console", () => {
  it("lireTelephone : illisible → null + drapeau ; absent ou lisible → pas de drapeau", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(lireTelephone("ILLISIBLE", "t")).toEqual({ telephone: null, illisible: true });
    expect(JSON.stringify(err.mock.calls)).not.toContain("ILLISIBLE");
    expect(lireTelephone(null, "t")).toEqual({ telephone: null, illisible: false });
    expect(lireTelephone("0102030405", "t")).toEqual({
      telephone: "0102030405",
      illisible: false,
    });
    err.mockRestore();
  });

  it("une ligne illisible ne casse pas la file : carte gardée, autres intactes", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = {
      teamMemberDemande: { findMany: async () => [demande("d1", "s1"), demande("d2", "s2")] },
      submission: {
        findMany: async () => [
          { id: "s1", companyName: "A", submittedAt: maintenant, contactPhone: "ILLISIBLE" },
          { id: "s2", companyName: "B", submittedAt: maintenant, contactPhone: "0102030405" },
        ],
      },
      teamMember: { findMany: async () => [{ id: "m1", firstName: "Marie", locationLabel: null }] },
      emailLog: { findMany: async () => [] },
      apporteurAffectationForcee: { findMany: async () => [] },
    } as never;
    const r = await lireFileRappel(maintenant, db);
    expect(r.cartes).toHaveLength(2);
    const a = r.cartes.find((c) => c.id === "d1")!;
    const b = r.cartes.find((c) => c.id === "d2")!;
    expect(a.telephone).toBeNull();
    expect(a.telephoneIllisible).toBe(true);
    expect(b.telephone).toBe("0102030405");
    expect(b.telephoneIllisible).toBe(false);
    err.mockRestore();
  });
});
