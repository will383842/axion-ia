import { beforeEach, describe, expect, it, vi } from "vitest";

// « Ce qui part avec cet e-mail » : la liste de l'aperçu vient des MÊMES fonctions que l'envoi réel.

const h = vi.hoisted(() => ({ entete: vi.fn(), version: vi.fn() }));

vi.mock("@/lib/r2-storage", () => ({
  enteteObjetR2: (...a: unknown[]) => h.entete(...a),
  isR2Configured: () => true,
}));
vi.mock("../annexes-versions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../annexes-versions")>()),
  versionCourante: (...a: unknown[]) => h.version(...a),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import {
  DOCUMENTS_ANNEXES,
  TAILLE_MAX_PIECES_OCTETS,
  documentsAnnexesAJoindre,
  piecesDuContratSigne,
} from "../documents-joints";
import {
  piecesApercuContresignature,
  piecesApercuLien,
  piecesApercuRenvoiContrat,
} from "../pieces-apercu";

const [FICHE, LIVRET, GUIDE, LOI_IA] = DOCUMENTS_ANNEXES;
const CONTRAT = "apporteurs/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/contrat-v2-signe-abcd.pdf";

function r2(tailles: Record<string, number>) {
  h.entete.mockImplementation(async (cle: string) =>
    cle in tailles ? { taille: tailles[cle], etag: "e" } : null,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.version.mockResolvedValue(null);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("liste des pièces de l'aperçu", () => {
  it("présentes : une ligne « partira » par annexe, avec nom lisible et taille", async () => {
    r2({ [FICHE.cleR2]: 1000, [LIVRET.cleR2]: 2000, [GUIDE.cleR2]: 3000, [LOI_IA.cleR2]: 4000 });
    const { pieces } = await piecesApercuLien();
    expect(pieces.map((p) => [p.nom, p.taille, p.etat])).toEqual([
      ["Fiche des commissions", 1000, "partira"],
      ["Livret", 2000, "partira"],
      ["Guide de démarrage", 3000, "partira"],
      ["Fiche Loi IA", 4000, "partira"],
    ]);
  });

  it("annexe absente : repère « absente du stockage : ne partira pas »", async () => {
    r2({ [FICHE.cleR2]: 1000, [LIVRET.cleR2]: 2000, [GUIDE.cleR2]: 3000 });
    const { pieces } = await piecesApercuLien();
    const loi = pieces.find((p) => p.fichier === LOI_IA.nomFichier);
    expect(loi).toMatchObject({
      etat: "absente",
      taille: null,
      precision: "absente du stockage : ne partira pas",
    });
  });

  it("annexe trop lourde pour l'e-mail : « trop_lourde », avec sa taille", async () => {
    r2({ [FICHE.cleR2]: TAILLE_MAX_PIECES_OCTETS - 100, [LIVRET.cleR2]: 5000 });
    const { pieces } = await piecesApercuLien();
    expect(pieces[0]?.etat).toBe("partira");
    expect(pieces[1]).toMatchObject({ etat: "trop_lourde", taille: 5000 });
  });

  it("contresignature : le contrat fabriqué à l'envoi d'abord, puis les annexes", async () => {
    r2({ [FICHE.cleR2]: 1000 });
    const { pieces } = await piecesApercuContresignature();
    expect(pieces[0]).toMatchObject({ nom: "Contrat signé des deux parties", etat: "partira" });
    expect(pieces).toHaveLength(1 + DOCUMENTS_ANNEXES.length);
    expect(pieces.filter((p) => p.etat === "absente")).toHaveLength(3);
  });

  it("renvoi : contrat lisible → sa taille ; contrat introuvable → seul, signalé absent", async () => {
    r2({ [CONTRAT]: 300_000, [LIVRET.cleR2]: 2000 });
    const avec = await piecesApercuRenvoiContrat(CONTRAT);
    expect(avec.pieces[0]).toMatchObject({ taille: 300_000, etat: "partira" });
    expect(avec.pieces).toHaveLength(1 + DOCUMENTS_ANNEXES.length);
    r2({ [LIVRET.cleR2]: 2000 });
    const sans = await piecesApercuRenvoiContrat(CONTRAT);
    expect(sans.pieces).toHaveLength(1);
    expect(sans.pieces[0]?.etat).toBe("absente");
  });

  it("même source que l'envoi : les pièces « partira » sont exactement celles jointes", async () => {
    r2({ [FICHE.cleR2]: 1000, [GUIDE.cleR2]: 3000 });
    const jointes = (await documentsAnnexesAJoindre()).map((p) => p.filename);
    const apercu = (await piecesApercuLien()).pieces.filter((p) => p.etat === "partira");
    expect(apercu.map((p) => p.fichier)).toEqual(jointes);
    const reelles = (await piecesDuContratSigne(CONTRAT)).length;
    r2({ [CONTRAT]: 1000, [FICHE.cleR2]: 1000, [GUIDE.cleR2]: 3000 });
    const renvoi = (await piecesApercuRenvoiContrat(CONTRAT)).pieces.filter(
      (p) => p.etat === "partira",
    );
    expect(renvoi).toHaveLength((await piecesDuContratSigne(CONTRAT)).length);
    expect(reelles).toBe(1);
  });

  it("jamais une clé de stockage dans ce qui quitte le serveur", async () => {
    r2({ [CONTRAT]: 1000, [FICHE.cleR2]: 1000 });
    const json = JSON.stringify(await piecesApercuRenvoiContrat(CONTRAT));
    expect(json).not.toContain("documents-apporteurs/");
    expect(json).not.toContain("apporteurs/6f1c");
    expect(json).not.toContain("r2Key");
  });
});
