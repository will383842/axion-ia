/** Avenant n° 4 : la fiche des commissions acceptée est figée dans la preuve, jointe, et EXIGÉE. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  objets: new Map<string, number>(),
  alertes: [] as string[],
  courante: null as { cleR2: string; sha256: string } | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  enteteObjetR2: async (cle: string) =>
    h.objets.has(cle) ? { taille: h.objets.get(cle), etag: "e" } : null,
  uploadToR2: async (cle: string, b: Buffer) => void h.objets.set(cle, b.byteLength),
}));
vi.mock("../../annexes-versions", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  versionCourante: async () => h.courante,
}));
vi.mock("../../signaler", () => ({
  signalerErreurReseau: (nom: string) => void h.alertes.push(nom),
}));
vi.mock("../acceptation-pdf", () => ({
  rendreContratAvenantPdf: async () => Buffer.from("contrat"),
  rendrePreuveAvenantPdf: async () => Buffer.from("preuve"),
}));

import { sha256Texte } from "../console-texte";
import { cleFicheDeLaPreuve, ficheEnService } from "../fiche-acceptee";
import { NOM_FICHE_4_JOINTE, PIECE_AVENANT_PAR_NOM } from "../noms-pieces";
import { piecesDeLAvenantEnregistre } from "../pieces";
import { TEXTE_AVENANT_2_13_SHA256, TEXTE_CONTRAT_2_13_SHA256 } from "../texte-avenant-2-13";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const PDF_CLE = `apporteurs/${ID}/avenant-2.13-2-${TEXTE_AVENANT_2_13_SHA256.slice(0, 8)}.pdf`;
const SHA = "a".repeat(64);
const FICHE = `documents-apporteurs/fiche-commissions/${SHA}.pdf`;
const ligne = (ficheCommissions?: { cle: string; sha256: string }) => ({
  id: "L4",
  pdfCle: PDF_CLE,
  texteAvenantSha256: TEXTE_AVENANT_2_13_SHA256,
  texteContratSha256: TEXTE_CONTRAT_2_13_SHA256,
  versionDepart: "2.6",
  versionCible: "2.13",
  preuve: {
    cases: [],
    ipHash: null,
    navigateur: null,
    accepteAt: "2027-02-10T10:00:00.000Z",
    texteAvenantSha256: TEXTE_AVENANT_2_13_SHA256,
    texteRempli: "x",
    texteRempliSha256: sha256Texte("x"),
    texteContratSha256: TEXTE_CONTRAT_2_13_SHA256,
    ...(ficheCommissions ? { ficheCommissions } : {}),
  },
});

beforeEach(() => {
  h.objets.clear();
  h.objets.set(PDF_CLE, 5000);
  h.alertes.length = 0;
  h.courante = null;
});

describe("e-mail d'enregistrement du n° 4", () => {
  it("quatre pièces exigées, la fiche étant celle de la preuve", async () => {
    h.objets.set(FICHE, 900);
    h.courante = { cleR2: "documents-apporteurs/fiche-commissions/autre.pdf", sha256: "b" };
    const r = await piecesDeLAvenantEnregistre(ID, ligne({ cle: FICHE, sha256: SHA }));
    if (!r.ok) throw new Error(r.message);
    expect(r.pieces).toHaveLength(4);
    expect(r.pieces[3]).toMatchObject({ filename: NOM_FICHE_4_JOINTE, r2Key: FICHE });
    expect(r.pieces.every((p) => p.facultative === undefined)).toBe(true);
    expect(PIECE_AVENANT_PAR_NOM[NOM_FICHE_4_JOINTE]).toBe("fiche");
  });

  it.each([
    ["absente de la preuve", undefined],
    ["disparue du stockage", { cle: FICHE, sha256: SHA }],
  ])("fiche %s : refus et alerte, aucune pièce rendue", async (_n, f) => {
    const r = await piecesDeLAvenantEnregistre(ID, ligne(f));
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.message).toContain("fiche des commissions introuvable");
    expect(h.alertes).toHaveLength(1);
  });
});

describe("la fiche en service", () => {
  it("version enregistrée ET présente, sinon rien", async () => {
    expect(await ficheEnService()).toBeNull();
    h.courante = { cleR2: FICHE, sha256: SHA };
    expect(await ficheEnService()).toBeNull();
    h.objets.set(FICHE, 900);
    expect(await ficheEnService()).toEqual({ cle: FICHE, sha256: SHA });
  });
  it("une clé d'un autre document n'est jamais lue", () => {
    const f = (cle: string) => cleFicheDeLaPreuve({ ficheCommissions: { cle, sha256: SHA } });
    expect(f(FICHE)).toBe(FICHE);
    expect(f(FICHE.replace("fiche-commissions", "livret"))).toBeNull();
    expect(f("apporteurs/autre/contrat.pdf")).toBeNull();
  });
});
