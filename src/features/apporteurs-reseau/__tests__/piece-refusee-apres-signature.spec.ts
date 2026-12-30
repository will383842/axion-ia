// Une pièce refusée APRÈS la signature (dossier contresigné) prévient l'apporteur : motif + lien de dépôt.
// Avant la contresignature, la demande reste celle de « Demander les pièces » (aucun e-mail ici).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({
  piece: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
  apporteur: vi.fn(),
  transaction: vi.fn(),
  envoyer: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pieceApporteur: { findUnique: m.piece, update: m.update, findMany: vi.fn() },
    apporteurReseau: { findUnique: m.apporteur },
    $transaction: m.transaction,
  },
}));
vi.mock("../envois", async (orig) => ({
  ...(await orig<typeof import("../envois")>()),
  envoyer: m.envoyer,
}));

// Antivirus des pièces « à contrôler » : « ok » par défaut (fichier jamais marqué).
const verifier = vi.hoisted(() => vi.fn(async () => "ok" as "ok" | "infecte" | "muet"));
vi.mock("@/server/securite/reprise-fichiers-a-controler", () => ({ verifierFichier: verifier }));
import { encryptPii } from "@/lib/pii-crypto";
import { jugerPiece } from "../verification";

const APPORTEUR = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  vi.clearAllMocks();
  process.env["PII_ENCRYPTION_KEY"] = "a".repeat(64);
  m.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn({ pieceApporteur: { update: m.update, updateMany: m.updateMany } }),
  );
  m.piece.mockResolvedValue({ id: "p1", type: "rib", purgeeAt: null, apporteurId: APPORTEUR });
  m.updateMany.mockResolvedValue({ count: 1 });
  m.envoyer.mockResolvedValue("envoye");
  m.apporteur.mockResolvedValue({
    statut: "signe",
    versionLien: 1,
    prenom: encryptPii("Jeanne"),
    email: encryptPii("jeanne@exemple.fr"),
  });
});

describe("pièce refusée après la signature", () => {
  it("envoie le motif et le lien de dépôt, une seule fois par jugement", async () => {
    const r = await jugerPiece("p1", "a_retransmettre", "illisible");
    expect(r.ok).toBe(true);
    expect(m.envoyer).toHaveBeenCalledTimes(1);
    const e = m.envoyer.mock.calls[0]![0];
    expect(e.gabarit).toBe("apporteur-pieces-a-renvoyer");
    expect(e.destinataire).toBe("jeanne@exemple.fr");
    expect(e.entityId).toBe(APPORTEUR);
    expect(e.payload.piecesARenvoyer).toHaveLength(1);
    expect(e.payload.piecesARenvoyer[0]).toMatch(/^RIB/i);
    expect(typeof e.payload.texteLibre).toBe("string");
    expect(e.payload.preview).not.toMatch(/contresign/i);
    expect(e.jobId).toBe("apporteur-piece-refusee-p1");
  });

  it("pièce déjà à retransmettre (double clic, motif corrigé) : aucun second e-mail", async () => {
    m.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const r = await jugerPiece("p1", "a_retransmettre", "illisible");
    expect(r.ok).toBe(true);
    expect(m.envoyer).not.toHaveBeenCalled();
    // Le premier essai exige un changement de statut ET une pièce ni remplacée ni purgée.
    expect(m.updateMany.mock.calls[0]![0].where).toEqual({
      id: "p1",
      statut: { not: "a_retransmettre" },
      remplaceeAt: null,
      purgeeAt: null,
    });
  });

  it("pièce conforme : aucun e-mail", async () => {
    await jugerPiece("p1", "conforme", null);
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it.each(["a_verifier", "dossier_en_cours", "a_completer", "refuse", "resilie"])(
    "dossier « %s » : aucun e-mail d'ici",
    async (statut) => {
      m.apporteur.mockResolvedValue({
        statut,
        versionLien: 1,
        prenom: encryptPii("Jeanne"),
        email: encryptPii("jeanne@exemple.fr"),
      });
      const r = await jugerPiece("p1", "a_retransmettre", "illisible");
      expect(r.ok).toBe(true);
      expect(m.envoyer).not.toHaveBeenCalled();
    },
  );

  it("un envoi en panne n'annule pas le jugement", async () => {
    m.envoyer.mockRejectedValue(new Error("file indisponible"));
    const r = await jugerPiece("p1", "a_retransmettre", "illisible");
    expect(r.ok).toBe(true);
  });
});

describe("pièce refusée après la signature : ce que la console doit annoncer", () => {
  it("dit que l'e-mail est parti", async () => {
    expect(await jugerPiece("p1", "a_retransmettre", "illisible")).toEqual({
      ok: true,
      signe: true,
      envoi: "envoye",
    });
  });

  it("dit que l'e-mail n'est pas parti", async () => {
    m.envoyer.mockResolvedValue("indisponible");
    expect(await jugerPiece("p1", "a_retransmettre", "illisible")).toMatchObject({
      signe: true,
      envoi: "indisponible",
    });
  });

  it("RIB : renvoie vers « Mon compte bancaire », pas vers un dépôt", async () => {
    await jugerPiece("p1", "a_retransmettre", "illisible");
    const texte = m.envoyer.mock.calls[0]![0].payload.texteLibre as string;
    expect(texte).toContain("Mon compte bancaire");
    expect(texte).not.toContain("déposez");
  });
});

describe("pièce « à contrôler » : jamais jugée conforme sans verdict sain", () => {
  it.each([
    ["muet", "à contrôler"],
    ["infecte", "risque"],
  ] as const)("antivirus %s : refus, rien d'écrit", async (etat, mot) => {
    verifier.mockResolvedValueOnce(etat);
    const r = await jugerPiece("p1", "conforme", null);
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining(mot) });
    expect(m.transaction).not.toHaveBeenCalled();
  });

  it("elle peut toujours être refusée à l'apporteur", async () => {
    verifier.mockResolvedValue("muet");
    expect((await jugerPiece("p1", "a_retransmettre", "illisible")).ok).toBe(true);
    verifier.mockResolvedValue("ok");
  });
});
