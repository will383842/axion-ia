import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({ photos: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseauSiret: { findUnique: async () => null },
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
    presentationEntreprise: { findMany: async () => [] },
    presentationCoordonnees: { findMany: async () => [] },
    pieceApporteur: { findMany: async () => [] },
    commissionApporteur: { findMany: async () => [] },
    apporteurMessageRecu: { findMany: async () => [] },
    apporteurAppel: { findMany: async () => [] },
    teamPageBrouillon: { findUnique: async () => null },
    teamPageRefus: { findUnique: async () => null },
    challengePrime: { findMany: async () => [] },
    challengeAnnonce: { findMany: async () => [] },
    apporteurConnexion: { findMany: async () => [] },
    teamMemberPhoto: { findMany: (...a: unknown[]) => m.photos(...a) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));

import { exporterReseauApporteurPour } from "../rgpd-reseau-apporteur";

describe("export art. 15 : historique des photos d'équipe", () => {
  beforeEach(() => vi.clearAllMocks());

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
    expect(appel.where).toEqual({ apporteurId: "11111111-1111-4111-8111-111111111111" });
    for (const interdit of ["originalPath", "empreinte", "jeton"]) {
      expect(appel.select).not.toHaveProperty(interdit);
    }
  });

  it("table absente (P2021) : liste vide, l'export n'échoue pas", async () => {
    m.photos.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    const r = await exporterReseauApporteurPour("a@exemple.fr");
    expect(r.apporteur?.photos).toEqual([]);
  });
});
