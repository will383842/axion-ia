// Les pièces jointes de l'e-mail « après notre échange » (2026-12-08).
// Aucune ne fait échouer l'envoi : une pièce qui manque est omise, l'e-mail part.

import { beforeEach, describe, expect, it, vi } from "vitest";

const r2 = vi.hoisted(() => ({
  configure: true,
  entete: vi.fn(async (_cle: string): Promise<{ taille: number; etag: string } | null> => null),
  upload: vi.fn(async (..._a: unknown[]) => ({ key: "k" })),
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => r2.configure,
  enteteObjetR2: (c: string) => r2.entete(c),
  uploadToR2: (...a: unknown[]) => r2.upload(...a),
}));

const challenge = vi.hoisted(() => ({
  actif: true,
  vue: null as null | Record<string, unknown>,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => challenge.actif,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: vi.fn(async () => challenge.vue),
}));
const VUE = {
  id: "c1",
  titre: "Prime de décembre",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  paiementJusquAu: null,
  affiche: null,
};

const pdfs = vi.hoisted(() => ({
  affiche: Buffer.from("%PDF-affiche"),
  rejoindre: Buffer.from("%PDF-rejoindre"),
}));
vi.mock("@/features/apporteurs-reseau/challenge-affiche-pdf", () => ({
  rendreAffichePdf: vi.fn(async () => pdfs.affiche),
  nomFichierAffiche: (d: string) => `axion-ia-com-challenge-${d.slice(0, 7)}.pdf`,
}));
vi.mock("@/features/apporteurs-reseau/fiches-rejoindre-pdf", () => ({
  rendreFichesRejoindrePdf: vi.fn(async () => pdfs.rejoindre),
}));

const annexes = vi.hoisted(() => ({ etats: [] as unknown[], appel: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/documents-joints", async (importOriginal) => {
  const orig =
    await importOriginal<typeof import("@/features/apporteurs-reseau/documents-joints")>();
  return {
    ...orig,
    etatDesAnnexes: vi.fn(async (...a: unknown[]) => {
      annexes.appel(...a);
      return annexes.etats;
    }),
  };
});
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { DOCUMENTS_ANNEXES } from "@/features/apporteurs-reseau/documents-joints";
import { ANNEXES_APRES_ECHANGE, piecesApresEchange } from "../apres-echange-pieces";

const docs = (ids: string[]) => DOCUMENTS_ANNEXES.filter((d) => ids.includes(d.id));
const etatPresent = (id: string) => ({
  doc: docs([id])[0],
  cleR2: docs([id])[0]!.cleR2,
  etat: "presente",
  taille: 1000,
});
const MAINTENANT = new Date("2026-12-10T10:00:00Z");

beforeEach(() => {
  vi.clearAllMocks();
  r2.configure = true;
  r2.entete.mockResolvedValue(null);
  r2.upload.mockResolvedValue({ key: "k" });
  challenge.actif = true;
  challenge.vue = { ...VUE };
  annexes.etats = [etatPresent("fiche-commissions"), etatPresent("fiche-loi-ia")];
});

describe("ANNEXES_APRES_ECHANGE", () => {
  it("la fiche des commissions et la fiche Loi IA — jamais le livret ni le guide", () => {
    expect([...ANNEXES_APRES_ECHANGE]).toEqual(["fiche-commissions", "fiche-loi-ia"]);
    for (const id of ANNEXES_APRES_ECHANGE)
      expect(DOCUMENTS_ANNEXES.some((d) => d.id === id)).toBe(true);
  });
});

describe("piecesApresEchange", () => {
  it("tout joint : affiche, PDF Rejoindre, fiche des commissions, fiche Loi IA", async () => {
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids.sort()).toEqual(
      ["affiche-challenge", "fiche-commissions", "fiche-loi-ia", "rejoindre-le-reseau"].sort(),
    );
    const noms = r.attachments.map((a) => a.filename);
    expect(noms).toContain("Axion-IA.com-Rejoindre-le-reseau.pdf");
    expect(noms).toContain("axion-ia-com-challenge-2026-12.pdf");
    // Seules les deux annexes demandées sont lues (ni livret ni guide).
    expect(annexes.appel.mock.calls[0]![2]).toEqual(["fiche-commissions", "fiche-loi-ia"]);
    // Toutes facultatives : une pièce disparue ne retient pas l'e-mail.
    expect(r.attachments.every((a) => a.facultative === true)).toBe(true);
    expect(r.attachments.every((a) => a.contentType === "application/pdf")).toBe(true);
  });

  it("niveaux allumés : l'affiche parle à un apporteur sous contrat, le candidat ne la reçoit pas", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    try {
      const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
      expect(r.ids).not.toContain("affiche-challenge");
      expect(r.ids).toContain("rejoindre-le-reseau");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("dépose les PDF fabriqués sur R2 sous documents-apporteurs/generes/<nom>-<12 hex>.pdf", async () => {
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    const cles = r.attachments.filter((a) => a.r2Key.includes("/generes/")).map((a) => a.r2Key);
    expect(cles).toHaveLength(2);
    for (const c of cles)
      expect(c).toMatch(/^documents-apporteurs\/generes\/[A-Za-z0-9.-]+-[0-9a-f]{12}\.pdf$/);
    expect(r2.upload).toHaveBeenCalledTimes(2);
  });

  it("ne redépose pas un PDF déjà présent (cache par empreinte)", async () => {
    r2.entete.mockResolvedValue({ taille: 5000, etag: "x" });
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r2.upload).not.toHaveBeenCalled();
    expect(r.ids).toContain("rejoindre-le-reseau");
  });

  it("l'aperçu ne dépose rien sur R2", async () => {
    const r = await piecesApresEchange({ pourEnvoi: false, maintenant: MAINTENANT });
    expect(r2.upload).not.toHaveBeenCalled();
    expect(r.ids).toContain("rejoindre-le-reseau");
  });

  it("pas de challenge en cours : pas d'affiche", async () => {
    challenge.vue = null;
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids).not.toContain("affiche-challenge");
    expect(r.ids).toContain("rejoindre-le-reseau");
  });

  it("challenge suspendu : pas d'affiche", async () => {
    challenge.vue = { ...VUE, suspendu: true };
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids).not.toContain("affiche-challenge");
  });

  it("interrupteur des challenges éteint : pas d'affiche", async () => {
    challenge.actif = false;
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids).not.toContain("affiche-challenge");
  });

  it("titre refusé par le filtre des formules : pas d'affiche", async () => {
    challenge.vue = { ...VUE, titre: "Aucun gain garanti ce mois-ci" };
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids).not.toContain("affiche-challenge");
  });

  it("une annexe absente est omise, l'e-mail part avec le reste", async () => {
    annexes.etats = [
      { ...etatPresent("fiche-commissions"), etat: "absente", taille: null },
      etatPresent("fiche-loi-ia"),
    ];
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids).not.toContain("fiche-commissions");
    expect(r.ids).toContain("fiche-loi-ia");
  });

  it("R2 non configuré ou en panne : aucune pièce générée, jamais d'erreur", async () => {
    r2.upload.mockRejectedValue(new Error("R2 en panne"));
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids).not.toContain("rejoindre-le-reseau");
    expect(r.ids).not.toContain("affiche-challenge");
    r2.configure = false;
    annexes.etats = [];
    const r2b = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r2b.attachments).toEqual([]);
    expect(r2b.ids).toEqual([]);
  });

  it("un PDF qui ne se fabrique pas est omis sans faire échouer le reste", async () => {
    const { rendreFichesRejoindrePdf } =
      await import("@/features/apporteurs-reseau/fiches-rejoindre-pdf");
    vi.mocked(rendreFichesRejoindrePdf).mockRejectedValueOnce(new Error("moteur PDF"));
    const r = await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    expect(r.ids).not.toContain("rejoindre-le-reseau");
    expect(r.ids).toContain("fiche-commissions");
  });

  it("le poids cumulé des pièces fabriquées est passé aux annexes (plafond de 8 Mo)", async () => {
    await piecesApresEchange({ pourEnvoi: true, maintenant: MAINTENANT });
    const dejaPris = annexes.appel.mock.calls[0]![0] as number;
    expect(dejaPris).toBe(pdfs.affiche.length + pdfs.rejoindre.length);
  });
});
