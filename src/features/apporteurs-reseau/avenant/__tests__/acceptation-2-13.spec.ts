/**
 * Acceptation côté serveur de l'avenant n° 4 (contrat 2.13) : cases exigées, contrat joint, chemin cité,
 * et rien d'acceptable interrupteur éteint.
 */
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fiche: null as { cle: string; sha256: string } | null,
  allume: true,
  allume13: true,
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
vi.mock("../../interrupteur-contrat-2-13", () => ({ contrat2_13Actif: () => h.allume13 }));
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
vi.mock("../fiche-acceptee", () => ({ ficheEnService: async () => h.fiche }));
vi.mock("../../signaler", () => ({ signalerErreurReseau: (...a: unknown[]) => h.signaler(...a) }));
vi.mock("@/lib/r2-storage", () => ({
  uploadToR2: (...a: unknown[]) => h.uploadToR2(...a),
}));

import { CONTRAT_V2_13_MARKDOWN } from "../../contrat-v2-13";
import {
  TEXTE_AVENANT_2_13,
  TEXTE_AVENANT_2_13_SHA256,
  TEXTE_CONTRAT_2_13_SHA256,
  casesAvenant2_13,
} from "../texte-avenant-2-13";
import { deciderAvenant } from "../acceptation";
import { LIBELLE_REFUS_AVENANT, type PreuveAvenant } from "../acceptation-regles";
import {
  TEXTE_AVENANT_2_11,
  TEXTE_AVENANT_2_11_SHA256,
  TEXTE_CONTRAT_2_11_SHA256,
} from "../texte-avenant-2-11";

const A = "00000000-0000-4000-8000-000000000002";
const JETON = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AbCdE";
const MAINTENANT = new Date("2027-02-10T12:00:00.000Z");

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
  h.allume13 = true;
  h.fiche = { cle: "documents-apporteurs/fiche-commissions/f.pdf", sha256: "f" };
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

const etape = (versionDepart: string, versionCible: string, le: string) => ({
  versionDepart,
  versionCible,
  enregistreAt: new Date(le),
});
const N1 = etape("2.6", "2.8", "2026-11-05T10:00:00Z");
const N2 = etape("2.8", "2.11", "2027-01-12T10:00:00Z");

const proposer = (versionDepart: string) =>
  h.findFirst.mockResolvedValue(
    ligne({
      versionDepart,
      versionCible: "2.13",
      texteAvenant: TEXTE_AVENANT_2_13,
      texteAvenantSha256: TEXTE_AVENANT_2_13_SHA256,
      texteContratSha256: TEXTE_CONTRAT_2_13_SHA256,
    }),
  );
const accepter4 = (cases: readonly string[], ficheLue = h.fiche?.sha256) =>
  accepter(cases, {
    empreinteLue: TEXTE_AVENANT_2_13_SHA256,
    ...(ficheLue === undefined ? {} : { ficheLue }),
  });
const cles = (v: string) =>
  casesAvenant2_13(v)
    .filter((c) => c.obligatoire)
    .map((c) => c.cle);

describe("avenant n° 4", () => {
  it("la fiche en service est figée dans la preuve ; absente : rien n'est accepté, alerte", async () => {
    proposer("2.6");
    h.fiche = null;
    expect(await accepter4(cles("2.6"))).toMatchObject({
      ok: false,
      message: LIBELLE_REFUS_AVENANT.fiche_absente,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
    expect(h.signaler).toHaveBeenCalledTimes(1);
    h.fiche = { cle: "k", sha256: "s" };
    expect(await accepter4(cles("2.6"))).toMatchObject({ ok: true });
    expect(preuveEcrite().ficheCommissions).toEqual({ cle: "k", sha256: "s" });
  });

  it("une autre fiche déposée depuis l'affichage, ou fiche non dite : rien n'est accepté", async () => {
    proposer("2.6");
    for (const lue of ["autre", ""])
      expect(await accepter4(cles("2.6"), lue)).toMatchObject({
        ok: false,
        message: LIBELLE_REFUS_AVENANT.texte_modifie,
      });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(h.uploadToR2).not.toHaveBeenCalled();
  });

  it("un refus garde sa date et l'empreinte du texte refusé", async () => {
    proposer("2.9");
    expect(
      await accepter([], { decision: "decline", empreinteLue: TEXTE_AVENANT_2_13_SHA256 }),
    ).toEqual({
      ok: true,
      statut: "decline",
    });
    const [, vers, champs] = h.changerStatut.mock.calls[0] as unknown as [string, string, unknown];
    expect(vers).toBe("decline");
    expect(champs).toMatchObject({
      preuve: {
        refuseAt: expect.any(String),
        empreinteTexte: TEXTE_AVENANT_2_13_SHA256,
        versionCible: "2.13",
      },
    });
  });

  it.each(["2.6", "2.8", "2.9"])("%s : trois cases obligatoires, article 14 compris", async (v) => {
    proposer(v);
    expect(await accepter4(cles(v).slice(0, 2))).toMatchObject({
      ok: false,
      message: LIBELLE_REFUS_AVENANT.cases_2_11,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
    expect(await accepter4(cles(v))).toEqual({ ok: true, statut: "accepte" });
    const p = preuveEcrite();
    expect(p.casesDetail?.map((c) => c.cochee)).toEqual([true, true, true, false]);
    expect(p.contratRempli).toContain("**4.8 — Challenges.**");
    expect(p.contratRempli).not.toContain("{{");
    expect(p.texteContratSha256).toBe(
      createHash("sha256").update(CONTRAT_V2_13_MARKDOWN).digest("hex"),
    );
    expect(p.texteRempli).toContain(`en version ${v}**`);
    expect(h.uploadToR2.mock.calls[0]?.[0]).toMatch(/\/avenant-2\.13-/);
  });

  it("2.11 par les n° 1 et 2 : deux cases, et le texte cite tout le chemin", async () => {
    proposer("2.11");
    h.findMany.mockResolvedValue([N1, N2]);
    expect(await accepter4(cles("2.11"))).toEqual({ ok: true, statut: "accepte" });
    expect(preuveEcrite().casesDetail).toHaveLength(2);
    expect(preuveEcrite().texteRempli).toContain(
      "en version 2.6, portée à la version 2.8 par l'avenant n° 1 ayant pris effet le 5 novembre 2026, puis à la version 2.11 par l'avenant n° 2 ayant pris effet le 12 janvier 2027**",
    );
  });

  it("2.13 éteint : rien à accepter", async () => {
    h.allume13 = false;
    proposer("2.9");
    expect(await accepter4(cles("2.9"))).toMatchObject({
      message: LIBELLE_REFUS_AVENANT.rien_a_accepter,
    });
    expect(h.changerStatut).not.toHaveBeenCalled();
  });
});
