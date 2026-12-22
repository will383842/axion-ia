/** Plan T2, PR2 — `creerPresentation` lit le registre UNE fois, note le constat, ne casse jamais sur sa panne. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  apporteur: vi.fn(),
  lireSiret: vi.fn(),
  upsert: vi.fn(),
  signaler: vi.fn(),
}));

vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async () => new Map(),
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
  lireEtablissementParSiret: (...a: unknown[]) => h.lireSiret(...a),
}));
vi.mock("@/server/registre-entreprises/annuaire", () => ({
  lireEtablissementParSiret: (...a: unknown[]) => h.lireSiret(...a),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));
// Ce spec teste le registre, pas la prise en charge Société : jamais occupée ici.
vi.mock("../occupation", () => ({ priseEnChargeSocieteOccupe: vi.fn(async () => false) }));
vi.mock("../rebonds", () => ({ idsPriseDeContactRebondie: vi.fn(async () => new Set()) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => h.apporteur(...a) },
    presentationEntreprise: {
      create: (...a: unknown[]) => h.create(...a),
      findMany: async () => [],
    },
    presentationReservation: { findMany: async () => [], create: vi.fn() },
    presentationRegistre: { upsert: (...a: unknown[]) => h.upsert(...a) },
    apporteurAvenant: { findFirst: async () => null, findMany: async () => [] },
    $transaction: async (f: (t: unknown) => unknown) =>
      f({
        presentationEntreprise: {
          create: (...a: unknown[]) => h.create(...a),
          findMany: async () => [],
        },
        teamMemberDemande: { findMany: async () => [] },
        $executeRaw: async () => 0,
      }),
  },
}));

import { creerPresentation } from "../presentations";

const MAINTENANT = new Date("2026-12-02T09:00:00Z");
const SAISIE = {
  apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  siret: "73282932000074",
  denomination: "",
  personneNom: "Claire Durand",
  personneFonction: "DG",
  personneEmail: "claire@exemple.fr",
  personneTelephone: null,
  besoin: null,
  dateEchange: null,
};
const registre = (active: boolean) => ({
  ok: true,
  entreprise: {
    siren: "732829320",
    siret: "73282932000074",
    denomination: "SOCIETE EXEMPLE",
    adresse: "1 rue A",
    ville: "LYON 6EME",
    codePostal: "69006",
    naf: null,
    active,
    francaise: true,
    statutSuggere: null,
    diffusionPartielle: false,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  h.apporteur.mockResolvedValue({ statut: "signe" });
  h.create.mockResolvedValue({ id: "p1" });
  h.upsert.mockResolvedValue({});
  h.lireSiret.mockResolvedValue(registre(true));
});

describe("creerPresentation et le registre (T2)", () => {
  it("le registre n'est lu qu'une fois, sert au nom et à la ville, et le constat est noté", async () => {
    const r = await creerPresentation(SAISIE, MAINTENANT);
    expect(r).toEqual({ ok: true, id: "p1", ville: "LYON 6EME", etatRegistre: "active" });
    expect(h.lireSiret).toHaveBeenCalledTimes(1);
    expect(h.create.mock.calls[0]![0].data.denomination).toBe("SOCIETE EXEMPLE");
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.upsert.mock.calls[0]![0].where).toEqual({ presentationId: "p1" });
  });

  it("registre indisponible : création réussie, ville nulle", async () => {
    h.lireSiret.mockResolvedValue({ ok: false, raison: "indisponible" });
    const r = await creerPresentation({ ...SAISIE, denomination: "Danone" }, MAINTENANT);
    expect(r).toEqual({ ok: true, id: "p1", ville: null, etatRegistre: "indisponible" });
  });

  it("panne d'enregistrerConstat : ok:true quand même", async () => {
    h.upsert.mockRejectedValue(Object.assign(new Error("x"), { code: "P1001" }));
    const r = await creerPresentation(SAISIE, MAINTENANT);
    expect(r).toMatchObject({ ok: true, id: "p1" });
  });

  it("établissement fermé : accepté par défaut, refusé seulement avec l'option", async () => {
    h.lireSiret.mockResolvedValue(registre(false));
    expect(await creerPresentation(SAISIE, MAINTENANT)).toMatchObject({
      ok: true,
      etatRegistre: "fermee",
    });
    h.create.mockClear();
    const r = await creerPresentation(SAISIE, MAINTENANT, { refuserSiFerme: true });
    expect(r).toMatchObject({ ok: false, etatRegistre: "fermee" });
    expect(h.create).not.toHaveBeenCalled();
  });
});
