import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  objets: new Map<string, number>(),
  alertes: [] as string[],
  rendus: [] as { quoi: string; arg: unknown }[],
}));

vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  enteteObjetR2: async (cle: string) => {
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
  rendreContratAvenantPdf: async (arg: unknown) => (
    h.rendus.push({ quoi: "contrat", arg }),
    Buffer.from("contrat-pdf")
  ),
  rendrePreuveAvenantPdf: async (arg: unknown) => (
    h.rendus.push({ quoi: "preuve", arg }),
    Buffer.from("preuve-pdf")
  ),
}));

import { CONTRAT_V2_MARKDOWN } from "../../contrat-v2";
import { CONTRAT_V2_11_MARKDOWN } from "../../contrat-v2-11";
import { sha256Texte, TEXTE_CONTRAT_SHA256 } from "../console-texte";
import {
  NOM_AVENANT_2_JOINT,
  NOM_AVENANT_JOINT,
  NOM_CONTRAT_2_11_JOINT,
  NOM_CONTRAT_2_8_JOINT,
  NOM_PREUVE_2_JOINTE,
  NOM_PREUVE_JOINTE,
} from "../noms-pieces";
import { clePreuveAvenant, piecesDeLAvenantEnregistre, texteContratCible } from "../pieces";
import { TEXTE_AVENANT_2_11_SHA256, TEXTE_CONTRAT_2_11_SHA256 } from "../texte-avenant-2-11";

const ID = "6f1f6f1f-6f1f-4f1f-8f1f-6f1f6f1f6f1f";
const rempli = "Avenant n° 2 rempli au nom de l'apporteur.";
const PDF_CLE = `apporteurs/${ID}/avenant-2.11-2-${TEXTE_AVENANT_2_11_SHA256.slice(0, 8)}.pdf`;

const ligne = (surcharge: Record<string, unknown> = {}) => ({
  id: "L2",
  pdfCle: PDF_CLE,
  texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
  texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
  versionDepart: "2.9",
  versionCible: "2.11",
  preuve: {
    cases: ["resume_lu", "avenant_accepte", "article_14_accepte"],
    ipHash: null,
    navigateur: null,
    accepteAt: "2027-01-05T10:00:00.000Z",
    texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
    texteRempli: rempli,
    texteRempliSha256: sha256Texte(rempli),
    texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
    versionDepart: "2.9",
    versionCible: "2.11",
  },
  ...surcharge,
});

beforeEach(() => {
  h.objets.clear();
  h.objets.set(PDF_CLE, 5000);
  h.alertes.length = 0;
  h.rendus.length = 0;
});

describe("pièces de l'e-mail d'enregistrement d'un avenant n° 2", () => {
  it("joint trois pièces aux noms propres au n° 2, exigées et non vides", async () => {
    const r = await piecesDeLAvenantEnregistre(ID, ligne());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.pieces.map((p) => p.filename)).toEqual([
      NOM_AVENANT_2_JOINT,
      NOM_CONTRAT_2_11_JOINT,
      NOM_PREUVE_2_JOINTE,
    ]);
    expect(r.pieces.every((p) => p.facultative === undefined)).toBe(true);
    for (const p of r.pieces) expect(h.objets.get(p.r2Key)).toBeGreaterThan(0);
  });

  it("aucun nom, aucune clé n'est celui du n° 1", async () => {
    const r = await piecesDeLAvenantEnregistre(ID, ligne());
    if (!r.ok) throw new Error("pièces attendues");
    const noms1 = [NOM_AVENANT_JOINT, NOM_CONTRAT_2_8_JOINT, NOM_PREUVE_JOINTE];
    for (const p of r.pieces) expect(noms1).not.toContain(p.filename);
    const cles = r.pieces.map((p) => p.r2Key);
    expect(cles[1]).toBe(
      `apporteurs/${ID}/contrat-2.11-${TEXTE_CONTRAT_2_11_SHA256.slice(0, 16)}.pdf`,
    );
    expect(cles[2]).toBe(clePreuveAvenant(ID, "L2", sha256Texte(rempli)));
    expect(cles.some((c) => c.includes("contrat-2.8-"))).toBe(false);
  });

  it("rend le contrat 2.11 (et non le 2.8) avec sa version, et la preuve avec les deux versions", async () => {
    await piecesDeLAvenantEnregistre(ID, ligne());
    const contrat = h.rendus.find((x) => x.quoi === "contrat")?.arg as {
      texte: string;
      version: string;
    };
    expect(contrat.texte).toBe(CONTRAT_V2_11_MARKDOWN);
    expect(contrat.version).toBe("2.11");
    const preuve = h.rendus.find((x) => x.quoi === "preuve")?.arg as {
      versionDepart: string;
      versionCible: string;
    };
    expect([preuve.versionDepart, preuve.versionCible]).toEqual(["2.9", "2.11"]);
  });

  it("le contrat joint d'un n° 2 est celui dont l'empreinte est portée par la ligne", () => {
    expect(texteContratCible("2.11")).toBe(CONTRAT_V2_11_MARKDOWN);
    expect(texteContratCible("2.8")).toBe(CONTRAT_V2_MARKDOWN);
    expect(sha256Texte(texteContratCible("2.11"))).toBe(TEXTE_CONTRAT_2_11_SHA256);
    expect(TEXTE_CONTRAT_2_11_SHA256).not.toBe(TEXTE_CONTRAT_SHA256);
  });

  it("un n° 1 déjà posé n'est jamais lu ni écrasé par l'enregistrement du n° 2", async () => {
    const cle1 = `apporteurs/${ID}/contrat-2.8-${TEXTE_CONTRAT_SHA256.slice(0, 16)}.pdf`;
    h.objets.set(cle1, 77);
    await piecesDeLAvenantEnregistre(ID, ligne());
    expect(h.objets.get(cle1)).toBe(77);
  });

  it("empreinte du contrat 2.11 différente de la preuve : refus qui nomme la version 2.11", async () => {
    const mauvaise = "0".repeat(64);
    const p = ligne().preuve;
    const r = await piecesDeLAvenantEnregistre(
      ID,
      ligne({ preuve: { ...p, texteContratSha256: mauvaise } }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("contrat 2.11");
    expect(h.alertes.length).toBeGreaterThan(0);
  });

  it("contrat 2.11 retouché après l'acceptation, PDF jamais posé : refus qui nomme la 2.11", async () => {
    const autre = "c".repeat(64);
    const p = ligne().preuve;
    const r = await piecesDeLAvenantEnregistre(
      ID,
      ligne({ texteContratSha256: autre, preuve: { ...p, texteContratSha256: autre } }),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message).toContain("contrat 2.11");
      expect(r.message).not.toContain("contrat 2.8");
    }
  });

  it("contrat 2.11 retouché mais PDF accepté déjà posé au clic : l'enregistrement passe sans rendu", async () => {
    const autre = "d".repeat(64);
    const p = ligne().preuve;
    h.objets.set(`apporteurs/${ID}/contrat-2.11-${autre.slice(0, 16)}.pdf`, 12);
    const r = await piecesDeLAvenantEnregistre(
      ID,
      ligne({ texteContratSha256: autre, preuve: { ...p, texteContratSha256: autre } }),
    );
    expect(r.ok).toBe(true);
    expect(h.rendus.some((x) => x.quoi === "contrat")).toBe(false);
  });

  it("PDF de l'avenant d'une autre version (clé sans l'empreinte) : refus", async () => {
    const r = await piecesDeLAvenantEnregistre(ID, ligne({ pdfCle: `apporteurs/${ID}/autre.pdf` }));
    expect(r.ok).toBe(false);
  });
});

describe("pièces d'un avenant n° 2 dont la preuve porte le contrat rempli", () => {
  const contratRempli = "# Contrat 2.11\n\nContrat rempli pour Camille Essai, sans champ.";
  const avecRempli = (surcharge: Record<string, unknown> = {}) => {
    const base = ligne();
    return {
      ...base,
      preuve: {
        ...base.preuve,
        contratRempli,
        contratRempliSha256: sha256Texte(contratRempli),
        ...surcharge,
      },
    };
  };

  it("le PDF joint est rendu avec le texte rempli de la preuve et les deux empreintes ; clé propre", async () => {
    const r = await piecesDeLAvenantEnregistre(ID, avecRempli());
    if (!r.ok) throw new Error("pièces attendues");
    const contrat = h.rendus.find((x) => x.quoi === "contrat")?.arg as {
      texte: string;
      empreinteModele?: string;
    };
    expect(contrat.texte).toBe(contratRempli);
    expect(contrat.empreinteModele).toBe(TEXTE_CONTRAT_2_11_SHA256);
    expect(r.pieces[1]?.r2Key).toBe(
      `apporteurs/${ID}/contrat-2.11-rempli-${sha256Texte(contratRempli).slice(0, 16)}.pdf`,
    );
    expect(r.pieces[1]?.filename).toBe(NOM_CONTRAT_2_11_JOINT);
  });

  it("le texte rempli vient de la preuve : un contrat déployé retouché depuis ne bloque rien", async () => {
    const r = await piecesDeLAvenantEnregistre(
      ID,
      avecRempli({ texteContratSha256: "f".repeat(64) }) as never,
    );
    // l'empreinte du modèle ne correspond plus à la ligne : refus d'empreinte, pas d'« introuvable »
    expect(r.ok).toBe(false);
    const ok = await piecesDeLAvenantEnregistre(ID, {
      ...avecRempli({ texteContratSha256: "f".repeat(64) }),
      texteContratSha256: "f".repeat(64),
    });
    expect(ok.ok).toBe(true);
  });

  it("texte rempli altéré (empreinte différente) : refus, rien n'est rendu, équipe alertée", async () => {
    const r = await piecesDeLAvenantEnregistre(
      ID,
      avecRempli({ contratRempli: contratRempli + "!" }),
    );
    expect(r.ok).toBe(false);
    expect(h.alertes.length).toBeGreaterThan(0);
    expect(h.rendus.some((x) => x.quoi === "contrat")).toBe(false);
  });

  it("un seul des deux champs : preuve illisible, refus", async () => {
    const r = await piecesDeLAvenantEnregistre(ID, avecRempli({ contratRempliSha256: undefined }));
    expect(r.ok).toBe(false);
  });

  it("preuve sans contrat rempli : comportement d'avant (modèle, clé d'avant)", async () => {
    const r = await piecesDeLAvenantEnregistre(ID, ligne());
    if (!r.ok) throw new Error("pièces attendues");
    expect(r.pieces[1]?.r2Key).not.toContain("rempli");
    const contrat = h.rendus.find((x) => x.quoi === "contrat")?.arg as { empreinteModele?: string };
    expect(contrat.empreinteModele).toBeUndefined();
  });
});
