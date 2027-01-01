/**
 * Console, avenant n° 4 (contrat 2.13) : allumé, il part avec ses propres textes ; éteint, ni ligne ni e-mail.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  allume13: true,
  apporteurs: [] as Record<string, unknown>[],
  enregistres: new Map<string, unknown[]>(),
  enCours: [] as { apporteurId: string }[],
  declines: [] as { apporteurId: string }[],
  creerProposition: vi.fn(),
  avenantActif: vi.fn(),
  lireAvenantsEnregistres: vi.fn(),
  envoyer: vi.fn(),
  findFirstAvenant: vi.fn(),
  findManyAvenant: vi.fn(),
  updateMany: vi.fn(),
  lireR2: vi.fn(),
  fiche: null as { cle: string; sha256: string } | null,
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "U1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../pieces", () => ({ piecesDeLAvenantEnregistre: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/r2-storage", () => ({
  getObjectBufferR2: (...a: unknown[]) => h.lireR2(...a),
}));
vi.mock("../fiche-acceptee", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ficheEnService: async () => h.fiche,
}));
vi.mock("../../interrupteur-contrat-2-11", () => ({ contrat2_11Actif: () => h.allume }));
vi.mock("../../interrupteur-contrat-2-13", () => ({ contrat2_13Actif: () => h.allume13 }));
vi.mock("../depot", () => {
  class AvenantErreur extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
    }
  }
  return {
    AvenantErreur,
    STATUTS_ACTIFS: ["propose", "accepte", "enregistre"],
    STATUTS_EN_COURS: ["propose", "accepte"],
    avenantActif: (...a: unknown[]) => h.avenantActif(...a),
    creerProposition: (...a: unknown[]) => h.creerProposition(...a),
    lireAvenantsEnregistres: (...a: unknown[]) => h.lireAvenantsEnregistres(...a),
  };
});
vi.mock("../../envois", () => ({ envoyer: (...a: unknown[]) => h.envoyer(...a) }));
vi.mock("../../jeton", () => ({ urlDossier: () => "https://exemple.test/apporteur/dossier/x/J" }));
vi.mock("../../registre-apporteur-actif", () => ({
  entrepriseApporteurBloquee: async () => false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        h.apporteurs.find((a) => a["id"] === where.id) ?? null,
      findMany: async () => h.apporteurs,
    },
    apporteurAvenant: {
      findFirst: (...a: unknown[]) => h.findFirstAvenant(...a),
      findMany: (...a: unknown[]) => h.findManyAvenant(...a),
      updateMany: (...a: unknown[]) => h.updateMany(...a),
    },
  },
}));

import {
  apercuAvenant,
  lireEligiblesAvenant,
  lirePdfAvenant,
  proposerAvenant,
  proposerAvenantATous,
  relancerAvenant,
} from "../console";
import { apercuTousEligiblesAction } from "../console-actions";
import {
  TEXTE_AVENANT_2_13,
  TEXTE_AVENANT_2_13_SHA256,
  TEXTE_CONTRAT_2_13_SHA256,
} from "../texte-avenant-2-13";
import { TEXTE_CONTRAT_SHA256 } from "../console-texte";

const ID_26 = "11111111-1111-4111-8111-111111111111"; // signé 2.6, aucun avenant
const ID_26_N1 = "22222222-2222-4222-8222-222222222222"; // signé 2.6, avenant n° 1 enregistré
const ID_29 = "33333333-3333-4333-8333-333333333333"; // signé 2.9
const ID_210 = "44444444-4444-4444-8444-444444444444"; // signé 2.10
const ID_211 = "55555555-5555-4555-8555-555555555555"; // signé 2.11

const apporteur = (id: string, version: string) => ({
  id,
  statut: "signe",
  signeParSocieteAt: new Date("2026-10-05T00:00:00Z"),
  resilieAt: null,
  siren: "123456789",
  signatureApporteur: { version },
  prenom: "Camille",
  nom: id.slice(0, 4),
  email: "camille@exemple.fr",
  versionLien: 1,
  creeAt: new Date("2026-01-01T00:00:00Z"),
});

beforeEach(() => {
  vi.clearAllMocks();
  h.allume = true;
  h.allume13 = true;
  h.fiche = { cle: "k", sha256: "s" };
  h.apporteurs = [
    apporteur(ID_26, "2.6"),
    apporteur(ID_26_N1, "2.6"),
    apporteur(ID_29, "2.9"),
    apporteur(ID_210, "2.10"),
    apporteur(ID_211, "2.11"),
  ];
  h.enregistres = new Map([
    [
      ID_26_N1,
      [
        {
          apporteurId: ID_26_N1,
          statut: "enregistre",
          versionCible: "2.8",
          enregistreAt: new Date("2026-11-05T09:00:00Z"),
          texteContratSha256: TEXTE_CONTRAT_SHA256,
        },
      ],
    ],
  ]);
  h.enCours = [];
  h.lireAvenantsEnregistres.mockImplementation(async (ids: string[]) => {
    const m = new Map<string, unknown[]>();
    for (const id of ids) if (h.enregistres.has(id)) m.set(id, h.enregistres.get(id) ?? []);
    return m;
  });
  h.declines = [];
  h.findManyAvenant.mockImplementation(async (a: { where?: { statut?: unknown } }) =>
    a?.where?.statut === "decline" ? h.declines : h.enCours,
  );
  h.findFirstAvenant.mockResolvedValue(null);
  h.creerProposition.mockResolvedValue({ id: "L", statut: "propose" });
  h.envoyer.mockResolvedValue("envoye");
});

const ligne213 = {
  id: "L3",
  statut: "propose",
  versionCible: "2.13",
  versionDepart: "2.11",
  proposeAt: new Date("2027-01-01T00:00:00Z"),
  relanceAt: null,
  accepteAt: null,
  enregistreAt: null,
  preuve: null,
  pdfCle: null,
};

describe("allumé : avenant n° 4", () => {
  it.each([
    [ID_26, "2.6"],
    [ID_26_N1, "2.8"],
    [ID_29, "2.9"],
    [ID_211, "2.11"],
  ])("%s, en vigueur en %s : n° 4, avec SES textes", async (id, versionDepart) => {
    expect(await proposerAvenant(id)).toMatchObject({
      ok: true,
      message: expect.stringContaining("n° 4"),
    });
    expect(h.creerProposition).toHaveBeenCalledWith({
      apporteurId: id,
      versionCible: "2.13",
      versionDepart,
      texteAvenant: TEXTE_AVENANT_2_13,
      texteAvenantSha256: TEXTE_AVENANT_2_13_SHA256,
      texteContratSha256: TEXTE_CONTRAT_2_13_SHA256,
    });
    expect(h.envoyer.mock.calls[0]?.[0].payload).toMatchObject({ versionCible: "2.13" });
  });

  it("« Proposer à tous » : jamais la 2.10 ; ceux qui ont refusé la 2.13 sont exclus", async () => {
    expect((await lireEligiblesAvenant(4)).map((e) => e.id)).toEqual([
      ID_26,
      ID_26_N1,
      ID_29,
      ID_211,
    ]);
    h.declines = [{ apporteurId: ID_211 }];
    expect((await lireEligiblesAvenant(4)).map((e) => e.id)).not.toContain(ID_211);
    const appel = h.findManyAvenant.mock.calls.find(([a]) => a?.where?.statut === "decline");
    expect(appel?.[0].where.versionCible).toBe("2.13");
  });
});

describe("aucune fiche des commissions enregistrée : l'avenant n° 4 ne part pas", () => {
  it("proposer, à tous, aperçu, relancer : refus, ni ligne ni e-mail", async () => {
    h.fiche = null;
    const refus = { ok: false, message: expect.stringContaining("fiche des commissions") };
    expect(await proposerAvenant(ID_29)).toMatchObject(refus);
    expect(await proposerAvenantATous(4)).toMatchObject(refus);
    expect(await apercuAvenant(ID_29, "proposer")).toMatchObject(refus);
    h.avenantActif.mockResolvedValue(ligne213);
    const plusTard = new Date("2027-02-01T00:00:00Z");
    expect(await relancerAvenant(ID_211, plusTard)).toMatchObject(refus);
    expect(await apercuAvenant(ID_211, "relancer", plusTard)).toMatchObject(refus);
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("2.13 éteint : ni ligne, ni e-mail", () => {
  beforeEach(() => {
    h.allume13 = false;
  });

  it("proposer le n° 4, un par un ou à tous : refusé", async () => {
    expect(await proposerAvenant(ID_211)).toMatchObject({ ok: false });
    expect(await proposerAvenant(ID_29, 4)).toMatchObject({ ok: false });
    expect(await proposerAvenantATous(4)).toMatchObject({ ok: false });
    expect(await lireEligiblesAvenant(4)).toEqual([]);
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("une ligne 2.13 déjà écrite : aucune relance", async () => {
    h.avenantActif.mockResolvedValue(ligne213);
    h.findFirstAvenant.mockResolvedValue(ligne213);
    for (const r of [await relancerAvenant(ID_211), await apercuAvenant(ID_211, "relancer")])
      expect(r).toMatchObject({ ok: false, message: expect.stringContaining("n° 4") });
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("la fiche jointe à l'avenant n° 4, ouverte depuis la console", () => {
  const CLE = `documents-apporteurs/fiche-commissions/${"a".repeat(64)}.pdf`;

  it("celle de la preuve, sur une ligne de CET apporteur ; sans fiche dans la preuve : rien", async () => {
    h.lireR2.mockImplementation(async (cle: string) => Buffer.from(cle));
    h.findFirstAvenant.mockResolvedValue({
      id: "L4",
      preuve: { ficheCommissions: { cle: CLE, sha256: "a".repeat(64) } },
    });
    expect((await lirePdfAvenant(ID_29, "fiche", "L4"))?.toString()).toBe(CLE);
    expect(h.findFirstAvenant.mock.calls[0]?.[0]).toMatchObject({
      where: { id: "L4", apporteurId: ID_29 },
    });
    h.findFirstAvenant.mockResolvedValue({ id: "L4", preuve: { texteRempliSha256: "s" } });
    expect(await lirePdfAvenant(ID_29, "fiche", "L4")).toBeNull();
  });
});

describe("aperçu de « Proposer à tous », avenant n° 4", () => {
  it("sans fiche enregistrée : refusé dès l'aperçu ; avec la fiche : la liste", async () => {
    h.fiche = null;
    expect(await apercuTousEligiblesAction(4)).toMatchObject({
      ok: false,
      message: expect.stringContaining("fiche des commissions"),
    });
    h.fiche = { cle: "k", sha256: "s" };
    expect(await apercuTousEligiblesAction(4)).toMatchObject({ ok: true });
  });
});

describe("dépôt dans l'espace, sans e-mail", () => {
  it("la même ligne est écrite, aucun e-mail ne part, et le message le dit", async () => {
    await proposerAvenant(ID_211);
    const avecEmail = h.creerProposition.mock.calls[0];
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    h.creerProposition.mockClear();
    h.envoyer.mockClear();
    const r = await proposerAvenant(ID_211, undefined, new Date(), "2.13", true);
    expect(h.creerProposition.mock.calls).toEqual([avecEmail]);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(r).toEqual({
      ok: true,
      message: "Avenant n° 4 (version 2.13) déposé dans son espace, aucun e-mail envoyé.",
    });
  });

  it("à tous : une ligne par éligible, aucun e-mail", async () => {
    const eligibles = await lireEligiblesAvenant(4);
    const r = await proposerAvenantATous(4, true);
    expect(eligibles.length).toBeGreaterThan(0);
    expect(h.creerProposition).toHaveBeenCalledTimes(eligibles.length);
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, proposes: eligibles.length, enEchec: 0 });
    expect(r.message).toContain("aucun e-mail envoyé");
  });

  it("mêmes refus : fiche absente ou version changée, rien n'est écrit", async () => {
    expect((await proposerAvenant(ID_211, undefined, new Date(), "2.12", true)).ok).toBe(false);
    h.fiche = null;
    expect((await proposerAvenant(ID_211, undefined, new Date(), "2.13", true)).ok).toBe(false);
    expect((await proposerAvenantATous(4, true)).ok).toBe(false);
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});
