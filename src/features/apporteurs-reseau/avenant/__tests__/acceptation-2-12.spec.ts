/**
 * Acceptation côté serveur quand la 2.12 est allumée : le n° 2 inchangé, le n° 3 (deux cases, contrat 2.12 figé),
 * et rien d'acceptable interrupteur éteint.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  allume12: true,
  findMany: vi.fn(async () => [] as unknown[]),
  lireDossierParLien: vi.fn(),
  bloquee: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  changerStatut: vi.fn(),
  rendreAvenantPdf: vi.fn(),
  uploadToR2: vi.fn(),
  signaler: vi.fn(),
  poserContrat: vi.fn(async (..._a: unknown[]) => undefined),
  AvenantErreur: class AvenantErreur extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
      this.name = "AvenantErreur";
    }
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("../../registre-apporteur-actif", () => ({
  entrepriseApporteurBloquee: (...a: unknown[]) => h.bloquee(...a),
}));
vi.mock("../../donnees", () => ({
  lireDossierParLien: (...a: unknown[]) => h.lireDossierParLien(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findFirst: (...a: unknown[]) => h.findFirst(...a),
      findUnique: (...a: unknown[]) => h.findUnique(...a),
      findMany: () => h.findMany(),
    },
  },
}));
vi.mock("../../interrupteur-contrat-2-11", () => ({ contrat2_11Actif: () => h.allume }));
vi.mock("../../interrupteur-contrat-2-12", () => ({ contrat2_12Actif: () => h.allume12 }));
vi.mock("../depot", () => ({
  changerStatut: (...a: unknown[]) => h.changerStatut(...a),
  AvenantErreur: h.AvenantErreur,
}));
vi.mock("../acceptation-pdf", () => ({
  rendreAvenantPdf: (...a: unknown[]) => h.rendreAvenantPdf(...a),
}));
vi.mock("../pieces", () => ({
  poserContratAccepte: (...a: unknown[]) => h.poserContrat(...a),
}));
vi.mock("../../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));
vi.mock("@/lib/r2-storage", () => ({
  uploadToR2: (...a: unknown[]) => h.uploadToR2(...a),
}));

import { PARAGRAPHE_GARANTIE_2_12 } from "../../contrat-v2-12";
import { deciderAvenant } from "../acceptation";
import { LIBELLE_REFUS_AVENANT, type PreuveAvenant } from "../acceptation-regles";
import {
  CASES_AVENANT_2_11,
  TEXTE_AVENANT_2_11,
  TEXTE_AVENANT_2_11_SHA256,
  TEXTE_CONTRAT_2_11_SHA256,
} from "../texte-avenant-2-11";
import {
  CASES_AVENANT_2_12,
  TEXTE_AVENANT_2_12,
  TEXTE_AVENANT_2_12_SHA256,
  TEXTE_CONTRAT_2_12_SHA256,
} from "../texte-avenant-2-12";

const A = "00000000-0000-4000-8000-000000000002";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const MAINTENANT = new Date("2027-02-10T12:00:00.000Z");
const OBLIGATOIRES = CASES_AVENANT_2_11.filter((c) => c.obligatoire).map((c) => c.cle);

const ligne = (extra: Record<string, unknown> = {}) => ({
  id: "avenant-2",
  apporteurId: A,
  statut: "propose",
  numero: 2,
  versionDepart: "2.8",
  versionCible: "2.11",
  texteAvenant: TEXTE_AVENANT_2_11,
  texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
  texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
  proposeAt: MAINTENANT,
  ...extra,
});

const dossier = {
  id: A,
  statut: "signe",
  prenom: "Camille",
  nom: "Essai",
  statutJuridique: "micro_entrepreneur",
  siren: "552100554",
  adresse: "1 rue de l'Essai, 38000 Grenoble",
  signeParSocieteAt: new Date("2026-12-01T10:00:00Z"),
  contratSigneSha256: "c".repeat(64),
};

beforeEach(() => {
  vi.clearAllMocks();
  h.bloquee.mockResolvedValue(false);
  h.allume = true;
  h.allume12 = true;
  h.findMany.mockResolvedValue([]);
  h.lireDossierParLien.mockResolvedValue(dossier);
  h.findFirst.mockResolvedValue(ligne());
  h.changerStatut.mockResolvedValue(ligne({ statut: "accepte" }));
  h.rendreAvenantPdf.mockResolvedValue(Buffer.from("PDF"));
  h.uploadToR2.mockResolvedValue({ key: "cle", etag: null, sizeBytes: 3 });
});

const accepter = (cases: readonly string[], extra: Record<string, unknown> = {}) =>
  deciderAvenant({
    apporteurId: A,
    jeton: JETON,
    decision: "accepte",
    cases,
    ipHash: "ip-hachee",
    userAgent: "Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36",
    empreinteLue: TEXTE_AVENANT_2_11_SHA256,
    maintenant: MAINTENANT,
    ...extra,
  });

const preuveEcrite = (): PreuveAvenant =>
  (h.changerStatut.mock.calls[0]?.[2] as { preuve: PreuveAvenant }).preuve;

const ligne3 = () =>
  ligne({
    id: "avenant-3",
    numero: 1,
    versionDepart: "2.11",
    versionCible: "2.12",
    texteAvenant: TEXTE_AVENANT_2_12,
    texteAvenantSha256: TEXTE_AVENANT_2_12_SHA256,
    texteContratSha256: TEXTE_CONTRAT_2_12_SHA256,
  });
const CASES_3 = CASES_AVENANT_2_12.map((c) => c.cle);
const accepter3 = (cases: readonly string[] = CASES_3) =>
  accepter(cases, { empreinteLue: TEXTE_AVENANT_2_12_SHA256 });

describe("un n° 2 déjà proposé reste acceptable quand la 2.12 est allumée", () => {
  it("accepté, avec le contrat 2.11", async () => {
    expect(await accepter(OBLIGATOIRES)).toEqual({ ok: true, statut: "accepte" });
    expect(preuveEcrite().versionCible).toBe("2.11");
    expect(preuveEcrite().contratRempli).not.toContain(PARAGRAPHE_GARANTIE_2_12);
  });
});

describe("avenant n° 3", () => {
  beforeEach(() => {
    h.findFirst.mockResolvedValue(ligne3());
  });

  it("2.12 éteint : rien à accepter, rien n'est écrit", async () => {
    h.allume12 = false;
    expect(await accepter3()).toMatchObject({
      ok: false,
      message: LIBELLE_REFUS_AVENANT.rien_a_accepter,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
  });

  it("une seule case : refus « deux cases »", async () => {
    expect(await accepter3([CASES_3[0]!])).toMatchObject({
      ok: false,
      message: "Cochez les deux cases avant d'accepter.",
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("signataire direct : version « 2.11 », contrat 2.12 rempli et figé avec son empreinte, clé propre", async () => {
    expect(await accepter3()).toEqual({ ok: true, statut: "accepte" });
    const p = preuveEcrite();
    expect(p.texteRempli).toContain("apporteur d'affaires en version 2.11**");
    expect(p.contratRempli).toContain(PARAGRAPHE_GARANTIE_2_12);
    expect(p.contratRempli).not.toContain("{{");
    expect(p.contratRempliSha256).toBe(createHash("sha256").update(p.contratRempli!).digest("hex"));
    expect(p.casesDetail?.map((c) => c.cochee)).toEqual([true, true]);
    expect(h.uploadToR2.mock.calls[0]?.[0]).toMatch(/\/avenant-2\.12-/);
  });

  it("passé en 2.11 par le n° 2 : le texte dit la version signée et la date d'effet du n° 2", async () => {
    h.findMany.mockResolvedValue([
      {
        versionDepart: "2.9",
        versionCible: "2.11",
        enregistreAt: new Date("2027-01-12T10:00:00Z"),
      },
    ]);
    expect(await accepter3()).toEqual({ ok: true, statut: "accepte" });
    expect(preuveEcrite().texteRempli).toContain(
      "en version 2.9, portée à la version 2.11 par l'avenant n° 2 ayant pris effet le 12 janvier 2027",
    );
  });

  it("passé par le n° 1 puis le n° 2 : le texte cite les deux, dans l'ordre", async () => {
    h.findMany.mockResolvedValue([
      {
        versionDepart: "2.6",
        versionCible: "2.8",
        enregistreAt: new Date("2026-11-05T10:00:00Z"),
      },
      {
        versionDepart: "2.8",
        versionCible: "2.11",
        enregistreAt: new Date("2027-01-12T10:00:00Z"),
      },
    ]);
    expect(await accepter3()).toEqual({ ok: true, statut: "accepte" });
    expect(preuveEcrite().texteRempli).toContain(
      "en version 2.6, portée à la version 2.8 par l'avenant n° 1 ayant pris effet le 5 novembre 2026, puis à la version 2.11 par l'avenant n° 2 ayant pris effet le 12 janvier 2027**",
    );
  });

  it("contrat déployé différent de l'empreinte proposée : refus", async () => {
    h.findFirst.mockResolvedValue({ ...ligne3(), texteContratSha256: TEXTE_CONTRAT_2_11_SHA256 });
    expect(await accepter3()).toMatchObject({ ok: false });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });
});

describe("refuser depuis un onglet resté sur un ancien avenant", () => {
  const refuser = (empreinteLue: string) => accepter([], { decision: "decline", empreinteLue });

  beforeEach(() => {
    h.findFirst.mockResolvedValue(ligne3());
    h.changerStatut.mockResolvedValue(ligne3());
  });

  it.each([TEXTE_AVENANT_2_11_SHA256, ""])("empreinte « %s » : rien n'est écrit", async (e) => {
    expect(await refuser(e)).toEqual({
      ok: false,
      raison: "refus",
      message: LIBELLE_REFUS_AVENANT.texte_modifie,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });

  it("empreinte du texte affiché : refus enregistré, même entreprise inactive", async () => {
    h.bloquee.mockResolvedValue(true);
    expect(await refuser(TEXTE_AVENANT_2_12_SHA256)).toEqual({ ok: true, statut: "decline" });
    expect(h.changerStatut).toHaveBeenCalledWith("avenant-3", "decline", {});
  });
});
