import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ photos: vi.fn(), fiches: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurListe: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurListeInterlocuteur: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    apporteurTransmission: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    presentationContact: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    crmReseauCandidatSynchro: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    submission: { findMany: async () => [] },
    apporteurReseauSiret: { findUnique: async () => null },
    crmReseauSynchro: { findUnique: async () => null },
    apporteurReseau: {
      findUnique: async () => ({
        id: "11111111-1111-4111-8111-111111111111",
        prenom: "p",
        nom: "n",
        email: "e",
        telephone: null,
        iban: null,
        noteInterne: null,
        signatureApporteur: null,
        siren: "123456782",
        denomination: "X",
        adresse: null,
        statut: "actif",
        regimeTva: "franchise",
        signeParApporteurAt: null,
        signeParSocieteAt: null,
      }),
    },
    presentationComplement: {
      findMany: async () => [],
      updateMany: async () => ({ count: 0 }),
    },
    presentationEntreprise: { findMany: async () => [] },
    presentationCoordonnees: { findMany: async () => [] },
    pieceApporteur: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    apporteurRetour: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurVerification: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurMessageRecu: { findMany: async () => [] },
    apporteurAppel: { findMany: async () => [] },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    challengePrime: { findMany: async () => [] },
    challengeDecisionJournee: { findMany: async () => [] },
    apporteurReseauOpposition: { findUnique: async () => null },
    apporteurAvenant: { findMany: async () => [] },
    teamPageAvenant: { findMany: async () => [] },
    apporteurPageProvisoireAccord: { findUnique: async () => null },
    challengeAnnonce: { findMany: async () => [] },
    challengeAcceptation: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    apporteurConnexion: { findMany: async () => [] },
    apporteurBlocageDeclaration: { findMany: async () => [] },
    teamMemberDemandeAppel: { findMany: async () => [] },
    apporteurIndisponibilite: { findMany: async () => [] },
    apporteurChangementEmail: {
      findMany: async () => [],
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    teamMember: { findMany: (...a: unknown[]) => m.fiches(...a) },
    teamMemberPhoto: { findMany: (...a: unknown[]) => m.photos(...a) },
  },
}));
vi.mock("@/lib/chiffrer-parole", () => ({ dechiffrerParoleOuNull: (v: string | null) => v }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

describe("export art. 15 : historique des photos d'équipe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.fiches.mockResolvedValue([{ id: "fiche-1" }]);
  });

  it("restitue ses photos (métadonnées) filtrées par son identifiant, sans chemin ni empreinte", async () => {
    m.photos.mockResolvedValue([
      {
        id: "p1",
        etat: "publiee",
        origine: "ma_page",
        creeAt: new Date("2026-12-01T10:00:00Z"),
        publieeAt: new Date("2026-12-01T10:05:00Z"),
        retireeAt: null,
      },
    ]);
    const r = await exporterReseauApporteurPour("a@exemple.fr");
    expect(r.apporteur?.photos).toEqual([
      {
        id: "p1",
        etat: "publiee",
        origine: "ma_page",
        creeLe: new Date("2026-12-01T10:00:00Z"),
        publieeLe: new Date("2026-12-01T10:05:00Z"),
        retireeLe: null,
      },
    ]);
    const appel = m.photos.mock.calls[0]![0];
    expect(m.fiches.mock.calls[0]![0].where).toEqual({
      apporteurReseauId: "11111111-1111-4111-8111-111111111111",
    });
    expect(appel.where).toEqual({
      OR: [
        { apporteurId: "11111111-1111-4111-8111-111111111111" },
        { memberId: { in: ["fiche-1"] } },
      ],
    });
    for (const interdit of ["originalPath", "empreinte", "jeton"]) {
      expect(appel.select).not.toHaveProperty(interdit);
    }
  });

  it("photo de reprise (apporteurId nul) portée par SA fiche : restituée ; témoin : photo d'une AUTRE fiche jamais restituée", async () => {
    const base = {
      etat: "publiee",
      origine: "reprise",
      creeAt: new Date("2026-11-01T10:00:00Z"),
      publieeAt: null,
      retireeAt: null,
    };
    const lignes = [
      { id: "reprise", apporteurId: null, memberId: "fiche-1", ...base },
      { id: "autre-fiche", apporteurId: null, memberId: "fiche-autre", ...base },
    ];
    // Simule la base : ne renvoie que ce que le filtre OR autorise.
    m.photos.mockImplementation(async (q: { where: { OR: Array<Record<string, unknown>> } }) =>
      lignes.filter((l) =>
        q.where.OR.some((c) =>
          "apporteurId" in c
            ? l.apporteurId === c.apporteurId
            : (c.memberId as { in: string[] }).in.includes(l.memberId),
        ),
      ),
    );
    const r = await exporterReseauApporteurPour("a@exemple.fr");
    expect((r.apporteur?.photos ?? []).map((p: { id: string }) => p.id)).toEqual(["reprise"]);
    expect(JSON.stringify(r.apporteur?.photos ?? [])).not.toContain("autre-fiche");
  });

  it("table absente (P2021) : liste vide, l'export n'échoue pas", async () => {
    m.photos.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await exporterReseauApporteurPour("a@exemple.fr");
    expect(r.apporteur?.photos).toEqual([]);
  });
});
