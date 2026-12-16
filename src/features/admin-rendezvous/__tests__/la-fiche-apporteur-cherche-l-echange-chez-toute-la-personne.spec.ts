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
import { echangeAOuvrir, echangeDuBandeau } from "../echange-a-ouvrir";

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
  findMany.mockResolvedValue([evt("evt_autre", "sub_autre")]);
});

describe("listRendezVousDeLaPersonne", () => {
  it("🔴 trouve l'échange rattaché à une autre ligne de la même personne", async () => {
    const rdvs = await listRendezVousDeLaPersonne("sub_affichee");
    expect(rdvs.map((r) => r.sourceRecordId)).toEqual(["evt_autre"]);
    expect(subFindMany.mock.calls[0]?.[0]).toMatchObject({
      where: { contactEmailHash: "h1", deletedAt: null },
    });
  });

  it("🔴 UNE seule requête sur tous les rendez-vous de la personne", async () => {
    await listRendezVousDeLaPersonne("sub_affichee");
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { linkedSubmissionId: { in: ["sub_affichee", "sub_autre"] } },
    });
  });

  it("l'échange de la fiche affichée passe avant ceux des autres lignes", async () => {
    findMany.mockResolvedValue([evt("evt_autre", "sub_autre"), evt("evt_ici", "sub_affichee")]);
    const rdvs = await listRendezVousDeLaPersonne("sub_affichee");
    expect(rdvs.map((r) => r.sourceRecordId)).toEqual(["evt_ici", "evt_autre"]);
  });

  it.each([null, ""])("empreinte vide (%j) : la fiche seule", async (hash) => {
    subFindUnique.mockResolvedValue({ contactEmailHash: hash });
    await listRendezVousDeLaPersonne("sub_affichee");
    expect(subFindMany).not.toHaveBeenCalled();
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { linkedSubmissionId: { in: ["sub_affichee"] } },
    });
  });
});

describe("échange d'où part l'ouverture du contrat", () => {
  const rdv = (id: string, typeRendezVous: string, status = "scheduled") =>
    ({ source: "calendly", sourceRecordId: id, typeRendezVous, status }) as never;

  it("🔴 un appel client plus récent de la même personne n'est pas retenu", () => {
    expect(echangeAOuvrir([rdv("evt_client", "audit"), rdv("evt_apporteur", "apporteur")])).toBe(
      "evt_apporteur",
    );
  });

  it("aucun échange apporteur : rien", () => {
    expect(echangeAOuvrir([rdv("evt_client", "audit")])).toBeNull();
    expect(echangeAOuvrir([rdv("evt_x", "apporteur", "canceled")])).toBeNull();
  });

  it("🔴 le bandeau prend l'échange « retenu » de la liste, même si un autre vient avant", async () => {
    const rdvs = [rdv("evt_premier", "apporteur"), rdv("evt_retenu", "apporteur")];
    const charger = vi.fn(async () => rdvs);
    // La liste ouvre `suivi.echangeRetenuId` ; le bandeau doit donner le même identifiant.
    expect(await echangeDuBandeau("evt_retenu", charger)).toBe("evt_retenu");
    expect(charger).not.toHaveBeenCalled();
  });

  it("aucun échange « retenu » : repli sur le premier échange apporteur non annulé", async () => {
    const rdvs = [rdv("evt_annule", "apporteur", "canceled"), rdv("evt_premier", "apporteur")];
    expect(await echangeDuBandeau(undefined, async () => rdvs)).toBe("evt_premier");
  });
});
