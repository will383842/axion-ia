// Contrat 2.3, art. 3.2 et 3.4 (relecture de a1, 2026-10-07) : une déclaration ne vaut que par
// le formulaire, et sa durée court de l'HORODATAGE PAR LE SERVEUR. La saisie console (rattrapage
// d'une déclaration faite par le formulaire et non enregistrée) ne peut donc pas être antidatée :
// la date est celle de l'enregistrement, quelle que soit la date transmise.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  apporteur: vi.fn(),
  siennes: vi.fn(),
  priseEnChargeSocieteOccupe: vi.fn(),
  mettreEnAttente: vi.fn(async (..._a: unknown[]) => "en_attente"),
  enregistrerReservation: vi.fn(async (..._a: unknown[]) => undefined),
  ordre: [] as string[],
  /** 3e argument (client) reçu par chaque lecture de la prise en charge Société. */
  clients: [] as unknown[],
}));
// Contrat 2.6 : présentations existantes d'avant la 2.6 (toute l'entreprise) ; écriture du SIRET simulée.
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    lireSiretsDevis: async () => new Map(),
    lireDecisionsAAttribuer: async () => new Map(),
    lireAAttribuerEnAttente: async () => [],
    ouvrirAAttribuer: vi.fn(async () => true),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => v, decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h" }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../file-attente", async (orig) => ({
  ...(await orig<typeof import("../file-attente")>()),
  mettreEnAttente: (...a: unknown[]) => {
    h.ordre.push("mise-en-file");
    return h.mettreEnAttente(...a);
  },
}));
vi.mock("../reservation-presentation", async (orig) => ({
  ...(await orig<typeof import("../reservation-presentation")>()),
  enregistrerReservation: (...a: unknown[]) => h.enregistrerReservation(...a),
}));
vi.mock("../rebonds", () => ({ idsPriseDeContactRebondie: vi.fn(async () => new Set()) }));
vi.mock("../occupation", () => ({
  priseEnChargeSocieteOccupe: (...a: unknown[]) => {
    h.ordre.push("lecture-societe");
    h.clients.push(a[2]);
    return h.priseEnChargeSocieteOccupe(...a);
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => h.apporteur(...a) },
    presentationEntreprise: {
      create: (...a: unknown[]) => h.create(...a),
      findMany: (...a: unknown[]) => h.siennes(...a),
    },
    presentationReservation: { findMany: async () => [], create: vi.fn() },
    apporteurAvenant: { findFirst: async () => null, findMany: async () => [] },
    $transaction: async (f: (t: unknown) => unknown) =>
      f({
        teamMemberDemande: { findMany: async () => [] },
        $executeRaw: async (chaines: TemplateStringsArray, ...valeurs: unknown[]) => {
          h.ordre.push(`verrou:${chaines.join("?")}:${valeurs.join(",")}`);
          return 0;
        },
        presentationEntreprise: {
          create: (...a: unknown[]) => {
            h.ordre.push("create");
            return h.create(...a);
          },
          // Art. 3.4 bis : doublon et terme se lisent maintenant SOUS le verrou, dans la transaction.
          findMany: (...a: unknown[]) => h.siennes(...a),
        },
        presentationReservation: { findMany: async () => [] },
        presentationEtablissement: { findMany: async () => [] },
      }),
  },
}));

import { creerPresentation } from "../presentations";

const MAINTENANT = new Date("2026-10-08T09:00:00Z");
const SAISIE = {
  apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  siret: "73282932000074",
  denomination: "Danone",
  personneNom: "Claire Durand",
  personneFonction: "DG",
  personneEmail: "claire@exemple.fr",
  personneTelephone: null,
  besoin: null,
  dateEchange: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.ordre.length = 0;
  h.clients.length = 0;
  h.apporteur.mockResolvedValue({ statut: "signe" });
  h.create.mockResolvedValue({ id: "p1" });
  h.siennes.mockResolvedValue([]);
  h.priseEnChargeSocieteOccupe.mockResolvedValue(false);
});

describe("saisie console d'une déclaration", () => {
  it("🔴 une date ANTÉRIEURE transmise est ignorée : la déclaration est horodatée par le serveur", async () => {
    const r = await creerPresentation(
      { ...SAISIE, recueAt: new Date("2026-09-01T08:00:00Z") },
      MAINTENANT,
    );
    expect(r).toMatchObject({ ok: true });
    expect(h.create.mock.calls[0]![0].data.recueAt).toEqual(MAINTENANT);
  });

  it("sans date transmise : l'heure du serveur aussi", async () => {
    await creerPresentation({ ...SAISIE } as never, MAINTENANT);
    expect(h.create.mock.calls[0]![0].data.recueAt).toEqual(MAINTENANT);
  });
});

describe("saisie console — doublon (même contrôle que le formulaire)", () => {
  it("🔴 une présentation encore RÉSERVÉE du même apporteur pour ce SIREN : refusée, rien créé", async () => {
    h.siennes.mockResolvedValue([{ statut: "reservee", protegeeJusquAt: null }]);
    const r = await creerPresentation({ ...SAISIE } as never, MAINTENANT);
    expect(r.ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
    expect(h.siennes.mock.calls[0]![0].where).toMatchObject({
      apporteurId: SAISIE.apporteurId,
      siren: SAISIE.siret.slice(0, 9),
    });
  });

  it("🔑 point 1 : la fenêtre de 30 jours d'une réservation échue ne bloque pas le même apporteur (art. 3.2, 3.4 bis)", async () => {
    await creerPresentation({ ...SAISIE } as never, MAINTENANT);
    const where = h.siennes.mock.calls[0]![0].where;
    expect(where.statut).toEqual({ in: ["reservee", "confirmee", "terminee"] });
    expect(where.OR).toBeUndefined();
    expect(h.create).toHaveBeenCalled();
  });

  it("protégée et NON échue : refusée", async () => {
    h.siennes.mockResolvedValue([
      { statut: "confirmee", protegeeJusquAt: new Date("2027-01-01T00:00:00Z") },
    ]);
    expect((await creerPresentation({ ...SAISIE } as never, MAINTENANT)).ok).toBe(false);
  });

  it("protection ÉCHUE : la nouvelle présentation est enregistrée", async () => {
    h.siennes.mockResolvedValue([
      { statut: "confirmee", protegeeJusquAt: new Date("2026-09-01T00:00:00Z") },
    ]);
    expect((await creerPresentation({ ...SAISIE } as never, MAINTENANT)).ok).toBe(true);
    expect(h.create).toHaveBeenCalledOnce();
  });

  it("art. 3.5 : une entreprise prise en charge par la Société : la saisie est enregistrée (en file)", async () => {
    h.priseEnChargeSocieteOccupe.mockResolvedValue(true);
    const r = await creerPresentation({ ...SAISIE } as never, MAINTENANT);
    expect(r.ok).toBe(true);
    expect(h.create).toHaveBeenCalledOnce();
  });
});

describe("saisie console — verrou par SIREN (même verrou que la prise en charge Société)", () => {
  it("🔴 la création prend pg_advisory_xact_lock(hashtext('apporteurs-siren:' || siren)) AVANT toute lecture sous verrou et AVANT d'écrire", async () => {
    await creerPresentation({ ...SAISIE } as never, MAINTENANT);
    // Le verrou d'abord ; la lecture de la prise en charge Société est SOUS ce verrou, avant d'écrire.
    expect(h.ordre).toHaveLength(3);
    expect(h.ordre[0]).toMatch(
      /pg_advisory_xact_lock\(hashtext\(\?\)\):apporteurs-siren:732829320$/,
    );
    expect(h.ordre[1]).toBe("lecture-societe");
    expect(h.ordre[2]).toBe("create");
  });

  it("🔴 art. 3.5 : prise en charge Société à la réception → née `deja_connue`, mise en file, AUCUNE réservation", async () => {
    process.env.APPORTEURS_VALIDATION_RDV = "true";
    h.apporteur.mockResolvedValue({
      statut: "signe",
      signatureApporteur: { version: "2.8" },
    });
    h.priseEnChargeSocieteOccupe.mockResolvedValue(true);
    try {
      const r = await creerPresentation({ ...SAISIE } as never, MAINTENANT);
      expect(r).toMatchObject({ ok: true, id: "p1" });
      expect(h.create.mock.calls[0]![0].data.statut).toBe("deja_connue");
      expect(h.mettreEnAttente).toHaveBeenCalledWith(expect.anything(), "p1", MAINTENANT);
      expect(h.enregistrerReservation).not.toHaveBeenCalled();
      // Lue À LA DATE DE RÉCEPTION, sous le verrou.
      expect(h.priseEnChargeSocieteOccupe.mock.calls[0]![1]).toEqual(MAINTENANT);
      expect(h.ordre).toEqual([
        expect.stringContaining("pg_advisory"),
        "lecture-societe",
        "create",
        "mise-en-file",
      ]);
    } finally {
      delete process.env.APPORTEURS_VALIDATION_RDV;
    }
  });

  it("sans prise en charge Société : `reservee` (défaut), réservation enregistrée en 2.8, jamais de file", async () => {
    process.env.APPORTEURS_VALIDATION_RDV = "true";
    h.apporteur.mockResolvedValue({
      statut: "signe",
      signatureApporteur: { version: "2.8" },
    });
    try {
      await creerPresentation({ ...SAISIE } as never, MAINTENANT);
      expect(h.create.mock.calls[0]![0].data.statut).toBeUndefined();
      expect(h.mettreEnAttente).not.toHaveBeenCalled();
      expect(h.enregistrerReservation).toHaveBeenCalledOnce();
    } finally {
      delete process.env.APPORTEURS_VALIDATION_RDV;
    }
  });
});
