import { beforeEach, describe, expect, it, vi } from "vitest";

// Aperçu avant envoi des gestes de l'avenant : rien n'est écrit, rien n'est mis en file.

const h = vi.hoisted(() => ({
  apporteur: null as Record<string, unknown> | null,
  ligne: null as Record<string, unknown> | null,
  envoyer: vi.fn(),
  apercu: vi.fn(),
  creerProposition: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: vi.fn() }));
vi.mock("../depot", () => ({
  AvenantErreur: class extends Error {},
  STATUTS_ACTIFS: ["propose", "accepte", "enregistre"],
  avenantActif: async () => h.ligne,
  creerProposition: (...a: unknown[]) => h.creerProposition(...a),
}));
vi.mock("../../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../../apercu-envoi", () => ({ apercu: (...a: unknown[]) => h.apercu(...a) }));
vi.mock("../../jeton", () => ({ urlDossier: () => "https://exemple.test/apporteur/dossier/x/J" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: async () => h.apporteur, findMany: async () => [] },
    apporteurAvenant: {
      findFirst: async () => null,
      findMany: async () => [],
      updateMany: (...a: unknown[]) => h.updateMany(...a),
    },
  },
}));

import { apercuAvenant } from "../console";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const il = (j: number) => new Date(Date.now() - j * 86_400_000);

beforeEach(() => {
  vi.clearAllMocks();
  h.apporteur = {
    id: ID,
    statut: "signe",
    signeParSocieteAt: new Date("2026-10-05T00:00:00Z"),
    resilieAt: null,
    siren: "123456789",
    signatureApporteur: { version: "2.6" },
    prenom: "Camille",
    nom: "Durand",
    email: "camille@exemple.test",
    versionLien: 1,
  };
  h.ligne = null;
  h.apercu.mockResolvedValue({ sujet: "Objet", destinataire: "camille@exemple.test" });
});

describe("apercuAvenant", () => {
  it("proposer : rend l'e-mail « avenant proposé » sans rien écrire ni envoyer", async () => {
    const r = await apercuAvenant(ID, "proposer");
    expect(r).toMatchObject({ ok: true, geste: "proposer" });
    expect(h.apercu).toHaveBeenCalledTimes(1);
    expect(h.apercu.mock.calls[0]![0]).toMatchObject({
      gabarit: "apporteur-avenant-propose",
      destinataire: "camille@exemple.test",
      entityType: "ApporteurReseau",
      entityId: ID,
    });
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.creerProposition).not.toHaveBeenCalled();
  });

  it("proposer : refus clair pour un apporteur non éligible, sans rendu", async () => {
    h.apporteur = { ...h.apporteur!, statut: "refuse" };
    const r = await apercuAvenant(ID, "proposer");
    expect(r).toMatchObject({ ok: false });
    expect(h.apercu).not.toHaveBeenCalled();
  });

  it("relancer : e-mail « relance » si la relance est possible", async () => {
    h.ligne = { id: "L1", statut: "propose", proposeAt: il(20), relanceAt: null };
    const r = await apercuAvenant(ID, "relancer");
    expect(r).toMatchObject({ ok: true, geste: "relancer" });
    expect(h.apercu.mock.calls[0]![0]).toMatchObject({ gabarit: "apporteur-avenant-relance" });
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("relancer : trop tôt → message de la règle J+14, aucun rendu", async () => {
    h.ligne = { id: "L1", statut: "propose", proposeAt: il(2), relanceAt: null };
    const r = await apercuAvenant(ID, "relancer");
    expect(r).toMatchObject({ ok: false });
    expect(h.apercu).not.toHaveBeenCalled();
  });

  it("retirer : aucun e-mail ne part, et l'aperçu le dit", async () => {
    h.ligne = { id: "L1", statut: "propose", proposeAt: il(3), relanceAt: null };
    const r = await apercuAvenant(ID, "retirer");
    expect(r).toMatchObject({ ok: true, geste: "retirer", email: null });
    expect(h.apercu).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
  });

  it("retirer : sans proposition en attente → refus", async () => {
    expect(await apercuAvenant(ID, "retirer")).toMatchObject({ ok: false });
  });
});
