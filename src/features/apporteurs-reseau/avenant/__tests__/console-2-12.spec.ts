/**
 * Console, avenant n° 3 (contrat 2.12) : allumé, il suit la version EN VIGUEUR 2.11 ; éteint, ni ligne ni e-mail,
 * et la relance comme l'aperçu sont refusés côté serveur.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  allume12: true,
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
}));

vi.mock("../pieces", () => ({ piecesDeLAvenantEnregistre: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: vi.fn() }));
vi.mock("../../interrupteur-contrat-2-11", () => ({ contrat2_11Actif: () => h.allume }));
vi.mock("../../interrupteur-contrat-2-12", () => ({ contrat2_12Actif: () => h.allume12 }));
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
  enregistrerAcceptationAvenant,
  lireAvenantPourLaConsole,
  lireAvenantsDesApporteurs,
  lireEligiblesAvenant,
  proposerAvenant,
  proposerAvenantATous,
  relancerAvenant,
} from "../console";
import {
  TEXTE_AVENANT_2_12,
  TEXTE_AVENANT_2_12_SHA256,
  TEXTE_CONTRAT_2_12_SHA256,
} from "../texte-avenant-2-12";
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
  h.allume12 = true;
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

const ligne212 = {
  id: "L3",
  statut: "propose",
  versionCible: "2.12",
  versionDepart: "2.11",
  proposeAt: new Date("2027-01-01T00:00:00Z"),
  relanceAt: null,
  accepteAt: null,
  enregistreAt: null,
  preuve: null,
  pdfCle: null,
};

describe("allumé : avenant n° 3", () => {
  it("signé 2.11 : n° 3, textes du n° 3, e-mail en 2.12", async () => {
    expect(await proposerAvenant(ID_211)).toMatchObject({
      ok: true,
      message: expect.stringContaining("n° 3"),
    });
    expect(h.creerProposition).toHaveBeenCalledWith({
      apporteurId: ID_211,
      versionCible: "2.12",
      versionDepart: "2.11",
      texteAvenant: TEXTE_AVENANT_2_12,
      texteAvenantSha256: TEXTE_AVENANT_2_12_SHA256,
      texteContratSha256: TEXTE_CONTRAT_2_12_SHA256,
    });
    expect(h.envoyer.mock.calls[0]?.[0].payload).toMatchObject({ versionCible: "2.12" });
  });

  it("« Proposer à tous » le n° 3 : seuls les 2.11 ; ceux qui ont refusé la 2.12 sont exclus", async () => {
    expect((await lireEligiblesAvenant(3)).map((e) => e.id)).toEqual([ID_211]);
    h.declines = [{ apporteurId: ID_211 }];
    expect(await lireEligiblesAvenant(3)).toEqual([]);
    const appel = h.findManyAvenant.mock.calls.find(([a]) => a?.where?.statut === "decline");
    expect(appel?.[0].where.versionCible).toBe("2.12");
  });
});

describe("2.12 éteint : aucun bloc, aucune ligne, aucun e-mail", () => {
  beforeEach(() => {
    h.allume12 = false;
  });

  it("proposer, un par un ou à tous : refusé", async () => {
    expect(await proposerAvenant(ID_211)).toMatchObject({ ok: false });
    expect(await proposerAvenant(ID_211, 3)).toMatchObject({ ok: false });
    expect(await proposerAvenantATous(3)).toMatchObject({ ok: false });
    expect(await lireEligiblesAvenant(3)).toEqual([]);
    expect(h.creerProposition).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("la fiche ne propose rien ; l'aperçu est refusé", async () => {
    const v = await lireAvenantPourLaConsole(ID_211);
    expect(v?.aProposer).toBeNull();
    expect(v?.eligibilite).toBe(false);
    expect(await apercuAvenant(ID_211, "proposer")).toMatchObject({ ok: false });
  });

  it("une ligne 2.12 déjà écrite : ni relance, ni aperçu de relance, ni e-mail", async () => {
    h.avenantActif.mockResolvedValue(ligne212);
    h.findFirstAvenant.mockResolvedValue(ligne212);
    for (const r of [await relancerAvenant(ID_211), await apercuAvenant(ID_211, "relancer")]) {
      expect(r).toMatchObject({ ok: false, message: expect.stringContaining("n° 3") });
    }
    expect((await lireAvenantPourLaConsole(ID_211))?.relancePossible).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});

describe("liste « Actifs » : pas de relance d'un avenant dont le contrat est fermé", () => {
  const lignes = (versionCible: string) => [{ ...ligne212, apporteurId: ID_211, versionCible }];
  const APRES = new Date("2027-02-01T00:00:00Z");

  it.each([
    ["2.12", true, false],
    ["2.11", false, true],
  ])("ligne %s, contrat fermé", async (version, allume, allume12) => {
    h.findManyAvenant.mockResolvedValue(lignes(version));
    expect((await lireAvenantsDesApporteurs([ID_211], APRES))[ID_211]?.relancePossible).toBe(true);
    h.allume = allume;
    h.allume12 = allume12;
    expect((await lireAvenantsDesApporteurs([ID_211], APRES))[ID_211]?.relancePossible).toBe(false);
  });
});

describe("apporteur résilié : ni relance ni enregistrement", () => {
  const APRES = new Date("2027-02-01T00:00:00Z");
  const acceptee = { ...ligne212, statut: "accepte", accepteAt: APRES, pdfCle: "cle" };
  const resilier = () => {
    h.apporteurs = [
      { ...apporteur(ID_211, "2.11"), statut: "resilie", resilieAt: new Date("2027-01-20") },
    ];
  };

  it("relance (et son aperçu) : refusée, rien d'écrit, aucun e-mail", async () => {
    resilier();
    h.avenantActif.mockResolvedValue(ligne212);
    for (const r of [
      await relancerAvenant(ID_211, APRES),
      await apercuAvenant(ID_211, "relancer", APRES),
    ]) {
      expect(r).toMatchObject({ ok: false, message: expect.stringContaining("résilié") });
    }
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("enregistrement : refusé, rien d'écrit, aucun e-mail", async () => {
    resilier();
    h.avenantActif.mockResolvedValue(acceptee);
    expect(await enregistrerAcceptationAvenant(ID_211, APRES)).toMatchObject({
      ok: false,
      message: expect.stringContaining("résilié"),
    });
    expect(h.updateMany).not.toHaveBeenCalled();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("contre-témoin non résilié : la relance part", async () => {
    h.avenantActif.mockResolvedValue(ligne212);
    h.updateMany.mockResolvedValue({ count: 1 });
    expect(await relancerAvenant(ID_211, APRES)).toEqual({ ok: true, message: "Relance envoyée." });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });
});
