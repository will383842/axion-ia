/**
 * Accord enregistré sans montant : le montant se saisit ensuite (`enregistrerMontantAccordeAction`).
 * Module `dossier-financement` RÉEL, Prisma doublé. On complète, on n'écrase jamais ; le même montant
 * relance le recalcul des parts.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  findUniqueOrThrow: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  log: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    dossierFinancement: {
      findUniqueOrThrow: (...a: unknown[]) => h.findUniqueOrThrow(...a),
      updateMany: (...a: unknown[]) => h.updateMany(...a),
      // Lu par le recalcul des parts ; sans session rattachée, il n'a rien à faire.
      findUnique: (...a: unknown[]) => h.findUnique(...a),
    },
  },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireHabilitation: vi.fn(),
  logQualiopiActivity: (...a: unknown[]) => h.log(...a),
}));

import { enregistrerMontantAccordeAction, transitionnerDossierAction } from "./facturation-hub";
import { AVERTISSEMENT_PARTS_NON_RECALCULEES } from "@/server/qualiopi/financements/dossier-financement";
import { requireHabilitation } from "@/server/actions/qualiopi/_guards";

const DOSSIER = "11111111-1111-4111-8111-111111111111";
const saisir = (montantAccordeCents: unknown = 60_000) =>
  enregistrerMontantAccordeAction({ dossierId: DOSSIER, montantAccordeCents });
const enBase = (statut: string, montantAccordeCents: number | null = null, plus: object = {}) =>
  h.findUniqueOrThrow.mockResolvedValue({
    statut,
    montantAccordeCents,
    montantDemandeCents: null,
    trainingSession: null,
    ...plus,
  });
const session = (surcharge: object = {}) => ({
  trainingSession: {
    clientId: "c-1",
    montantHtCents: 60_000,
    interEntreprises: false,
    financementType: "opco",
    opcoSubrogation: true,
    client: { id: "c-1", raisonSociale: "Acme", opco: null, opcoIdentifie: "atlas" },
    enrollments: [],
    ...surcharge,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireHabilitation).mockResolvedValue({
    userId: "admin-1",
    role: "super_admin",
  } as never);
  enBase("accord_recu");
  h.updateMany.mockResolvedValue({ count: 1 });
  h.findUnique.mockResolvedValue({ trainingSession: null });
});

describe("enregistrerMontantAccordeAction", () => {
  it.each(["accord_recu", "facture", "paiement_recu"])(
    "dossier « %s » : montant écrit, statut inchangé, journalisé",
    async (statut) => {
      enBase(statut);
      expect(await saisir()).toEqual({ data: { dossierId: DOSSIER } });
      expect(requireHabilitation).toHaveBeenCalledWith("deposer_demande_financeur");
      expect(h.updateMany.mock.calls).toEqual([
        [
          {
            where: { id: DOSSIER, statut, montantAccordeCents: null },
            data: { montantAccordeCents: 60_000 },
          },
        ],
      ]);
      expect(h.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "facturation.dossier.montant_accorde_saisi",
          targetType: "DossierFinancement",
          targetId: DOSSIER,
          changes: { montantAccordeCents: 60_000, partsAJour: true },
        }),
      );
    },
  );

  it("habilitation refusée : rien n'est lu ni écrit", async () => {
    vi.mocked(requireHabilitation).mockRejectedValue(new Error("Accès refusé"));
    await expect(saisir()).rejects.toThrow("Accès refusé");
    expect(h.findUniqueOrThrow).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it.each([0, -1, 600.5, "60000", null, 2_147_483_648])("montant %j refusé", async (montant) => {
    expect(await saisir(montant)).toHaveProperty("error");
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it.each(["a_monter", "envoye", "refuse", "clos"])(
    "dossier « %s » : refus, rien n'est écrit",
    async (statut) => {
      enBase(statut);
      expect(await saisir()).toEqual({ error: expect.stringContaining("accord") });
      expect(h.updateMany).not.toHaveBeenCalled();
      expect(h.log).not.toHaveBeenCalled();
    },
  );

  it("montant déjà enregistré : refus, jamais écrasé", async () => {
    enBase("accord_recu", 50_000);
    expect(await saisir()).toEqual({ error: expect.stringContaining("déjà enregistré") });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("même montant de nouveau : rien n'est écrit, les parts sont recalculées", async () => {
    enBase("facture", 60_000, { montantDemandeCents: 50_000 });
    expect(await saisir()).toEqual({ data: { dossierId: DOSSIER } });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.findUnique).toHaveBeenCalledTimes(1);
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.findUnique.mockRejectedValueOnce(new Error("verrou non obtenu"));
    expect(await saisir()).toMatchObject({
      data: { avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES },
    });
    journal.mockRestore();
  });

  const place = (montantHtCents: number) => ({
    financementType: null,
    montantHtCents,
    client: null,
  });
  it.each([
    ["montant demandé", { montantDemandeCents: 60_000, ...session({ montantHtCents: 90_000 }) }],
    ["prix de la session", session()],
    [
      "prix de la session",
      session({ interEntreprises: true, enrollments: [place(20_000), place(40_000)] }),
    ],
  ])("au-dessus du %s : refus qui le dit ; égal : accepté", async (quoi, plus) => {
    enBase("accord_recu", null, plus);
    const r = await saisir(60_001);
    expect(r).toEqual({ error: expect.stringContaining(`ne peut pas dépasser le ${quoi}`) });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(await saisir(60_000)).toHaveProperty("data");
  });

  it("transition vers « accord reçu » : un montant hors de la colonne est refusé", async () => {
    const accorder = (montantAccordeCents: number) =>
      transitionnerDossierAction({ dossierId: DOSSIER, vers: "accord_recu", montantAccordeCents });
    expect(await accorder(2_147_483_648)).toEqual({ error: "Entrée invalide." });
    expect(h.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it("dossier modifié entre-temps : « rechargez la page », aucune trace", async () => {
    h.updateMany.mockResolvedValue({ count: 0 });
    expect(await saisir()).toEqual({ error: expect.stringContaining("rechargez la page") });
    expect(h.findUnique).not.toHaveBeenCalled();
    expect(h.log).not.toHaveBeenCalled();
  });

  it("recalcul des parts impossible : le montant reste, l'écran et le journal le disent", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.findUnique.mockRejectedValue(new Error("verrou non obtenu"));
    expect(await saisir()).toEqual({
      data: { dossierId: DOSSIER, avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES },
    });
    expect(h.log).toHaveBeenCalledWith(
      expect.objectContaining({ changes: { montantAccordeCents: 60_000, partsAJour: false } }),
    );
    journal.mockRestore();
  });
});
