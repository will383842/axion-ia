import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  objets: new Map<string, number>(),
  configure: true,
  alertes: [] as string[],
  rendus: [] as string[],
  panneR2: false,
}));

vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => h.configure,
  enteteObjetR2: async (cle: string) => {
    if (h.panneR2) throw new Error("R2 en panne");
    const t = h.objets.get(cle);
    return t === undefined ? null : { taille: t, etag: "e" };
  },
  uploadToR2: async (cle: string, buf: Buffer) => {
    h.objets.set(cle, buf.byteLength);
    return { key: cle, etag: "e", sizeBytes: buf.byteLength };
  },
}));
vi.mock("../../signaler", () => ({
  signalerErreurReseau: (nom: string) => void h.alertes.push(nom),
}));
vi.mock("../acceptation-pdf", () => ({
  rendreContratAvenantPdf: async () => (h.rendus.push("contrat"), Buffer.from("contrat-pdf")),
  rendrePreuveAvenantPdf: async () => (h.rendus.push("preuve"), Buffer.from("preuve-pdf")),
}));

import { CONTRAT_V2_MARKDOWN } from "../../contrat-v2";
import { sha256Texte, TEXTE_AVENANT_SHA256, TEXTE_CONTRAT_SHA256 } from "../console-texte";
import { piecesDeLAvenantEnregistre } from "../pieces";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const rempli = "Avenant rempli au nom de l'apporteur.";
const PDF_CLE = `apporteurs/${ID}/avenant-2.8-1-${TEXTE_AVENANT_SHA256.slice(0, 8)}.pdf`;

const ligne = (surcharge: Record<string, unknown> = {}) => ({
  id: "L1",
  pdfCle: PDF_CLE,
  texteAvenantSha256: TEXTE_AVENANT_SHA256,
  texteContratSha256: TEXTE_CONTRAT_SHA256,
  versionDepart: "2.6",
  versionCible: "2.8",
  preuve: {
    cases: ["a", "b"],
    ipHash: null,
    navigateur: null,
    accepteAt: "2026-11-28T10:00:00.000Z",
    texteAvenantSha256: TEXTE_AVENANT_SHA256,
    texteRempli: rempli,
    texteRempliSha256: sha256Texte(rempli),
    texteContratSha256: TEXTE_CONTRAT_SHA256,
    versionDepart: "2.6",
    versionCible: "2.8",
  },
  ...surcharge,
});

beforeEach(() => {
  h.objets.clear();
  h.objets.set(PDF_CLE, 5000);
  h.configure = true;
  h.panneR2 = false;
  h.alertes.length = 0;
  h.rendus.length = 0;
});

describe("pièces de « Votre acceptation est enregistrée »", () => {
  it("joint l'avenant, le contrat 2.8 et la preuve, tous exigés et non vides", async () => {
    const r = await piecesDeLAvenantEnregistre(ID, ligne());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces).toHaveLength(3);
    expect(r.pieces[0]!.r2Key).toBe(PDF_CLE);
    expect(r.pieces.every((p) => p.facultative === undefined)).toBe(true);
    for (const p of r.pieces) expect(h.objets.get(p.r2Key)).toBeGreaterThan(0);
  });

  it("un second clic réutilise les objets déjà posés (aucun nouveau rendu)", async () => {
    await piecesDeLAvenantEnregistre(ID, ligne());
    h.rendus.length = 0;
    expect((await piecesDeLAvenantEnregistre(ID, ligne())).ok).toBe(true);
    expect(h.rendus).toHaveLength(0);
  });

  it("PDF de l'avenant introuvable : échec visible, alerte, aucune pièce", async () => {
    h.objets.delete(PDF_CLE);
    const r = await piecesDeLAvenantEnregistre(ID, ligne());
    expect(r.ok).toBe(false);
    expect(h.alertes.length).toBeGreaterThan(0);
  });

  it("PDF de l'avenant vide : refus", async () => {
    h.objets.set(PDF_CLE, 0);
    expect((await piecesDeLAvenantEnregistre(ID, ligne())).ok).toBe(false);
  });

  it("sans PDF, sans preuve, ou stockage non configuré : refus", async () => {
    expect((await piecesDeLAvenantEnregistre(ID, ligne({ pdfCle: null }))).ok).toBe(false);
    expect((await piecesDeLAvenantEnregistre(ID, ligne({ preuve: null }))).ok).toBe(false);
    h.configure = false;
    expect((await piecesDeLAvenantEnregistre(ID, ligne())).ok).toBe(false);
  });

  it("empreintes différentes de la preuve (avenant, texte rempli, contrat) : refus", async () => {
    const mauvaise = "0".repeat(64);
    const p = ligne().preuve;
    expect(
      (
        await piecesDeLAvenantEnregistre(
          ID,
          ligne({ preuve: { ...p, texteAvenantSha256: mauvaise } }),
        )
      ).ok,
    ).toBe(false);
    expect(
      (await piecesDeLAvenantEnregistre(ID, ligne({ preuve: { ...p, texteRempli: "autre" } }))).ok,
    ).toBe(false);
    expect(
      (
        await piecesDeLAvenantEnregistre(
          ID,
          ligne({ preuve: { ...p, texteContratSha256: mauvaise } }),
        )
      ).ok,
    ).toBe(false);
    expect((await piecesDeLAvenantEnregistre(ID, ligne({ texteContratSha256: mauvaise }))).ok).toBe(
      false,
    );
  });

  it("contrat 2.8 retouché APRÈS l'acceptation : l'enregistrement passe si le PDF accepté est déjà posé", async () => {
    const autre = "a".repeat(64);
    const p = ligne().preuve;
    const cle = `apporteurs/${ID}/contrat-2.8-${autre.slice(0, 16)}.pdf`;
    h.objets.set(cle, 11); // posé au clic d'acceptation
    const r = await piecesDeLAvenantEnregistre(
      ID,
      ligne({ texteContratSha256: autre, preuve: { ...p, texteContratSha256: autre } }),
    );
    expect(r.ok).toBe(true);
    expect(h.rendus).not.toContain("contrat");
  });

  it("contrat retouché et PDF jamais posé : refus qui dit la marche à suivre, sans promettre une reprise", async () => {
    const autre = "b".repeat(64);
    const p = ligne().preuve;
    const r = await piecesDeLAvenantEnregistre(
      ID,
      ligne({ texteContratSha256: autre, preuve: { ...p, texteContratSha256: autre } }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message).toMatch(/équipe technique/i);
      expect(r.message).not.toMatch(/Réessayez ensuite/);
    }
  });

  it("le contrat joint est bien celui dont l'empreinte est celle de la preuve", () => {
    expect(TEXTE_CONTRAT_SHA256).toBe(sha256Texte(CONTRAT_V2_MARKDOWN));
  });

  it("stockage en panne : refus avec alerte, jamais de levée", async () => {
    h.panneR2 = true;
    const r = await piecesDeLAvenantEnregistre(ID, ligne());
    expect(r.ok).toBe(false);
    expect(h.alertes.length).toBeGreaterThan(0);
  });
});
