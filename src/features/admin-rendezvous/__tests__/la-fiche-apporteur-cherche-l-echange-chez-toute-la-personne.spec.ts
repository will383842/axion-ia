// Le bandeau « Prochaine étape » cherchait l'échange sur la seule fiche affichée : si l'échange
// était rattaché à une AUTRE ligne de la même personne, il disait « Aucun échange n'est rattaché ».
// La lecture parcourt maintenant toutes les lignes de la personne (même empreinte d'adresse).

import { describe, it, expect, vi, beforeEach } from "vitest";

const findMany = vi.fn();
const subFindUnique = vi.fn();
const subFindMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findMany: (...a: unknown[]) => findMany(...a) },
    submission: {
      findUnique: (...a: unknown[]) => subFindUnique(...a),
      findMany: (...a: unknown[]) => subFindMany(...a),
    },
  },
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));

import { listRendezVousDeLaPersonne } from "../queries";

function evt(id: string, lie: string) {
  return {
    id,
    eventTypeName: "Échange apporteur (15 min)",
    status: "scheduled",
    startTime: new Date("2026-09-22T08:00:00Z"),
    endTime: new Date("2026-09-22T08:15:00Z"),
    inviteeName: "Léa",
    inviteeEmail: "lea@example.com",
    inviteePhone: null,
    location: null,
    rawPayload: {},
    notes: null,
    capturedAt: new Date("2026-09-19T08:00:00Z"),
    linkedSubmissionId: lie,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  subFindUnique.mockResolvedValue({ contactEmailHash: "h1" });
  subFindMany.mockResolvedValue([{ id: "sub_affichee" }, { id: "sub_autre" }]);
  findMany.mockImplementation(async (arg: { where: { linkedSubmissionId: string } }) =>
    arg.where.linkedSubmissionId === "sub_autre" ? [evt("evt_autre", "sub_autre")] : [],
  );
});

describe("listRendezVousDeLaPersonne", () => {
  it("🔴 trouve l'échange rattaché à une autre ligne de la même personne", async () => {
    const rdvs = await listRendezVousDeLaPersonne("sub_affichee");
    expect(rdvs.map((r) => r.sourceRecordId)).toEqual(["evt_autre"]);
    expect(subFindMany.mock.calls[0]?.[0]).toMatchObject({
      where: { contactEmailHash: "h1", deletedAt: null },
    });
  });

  it("sans empreinte d'adresse : la fiche seule", async () => {
    subFindUnique.mockResolvedValue({ contactEmailHash: null });
    await listRendezVousDeLaPersonne("sub_affichee");
    expect(subFindMany).not.toHaveBeenCalled();
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { linkedSubmissionId: "sub_affichee" },
    });
  });
});
