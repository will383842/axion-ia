import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Une pièce illisible + le Kbis demandé (registre indisponible) = UN SEUL e-mail, à deux lignes.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  lireDossier: vi.fn(),
  retrait: vi.fn(),
  logFind: vi.fn(),
}));

vi.mock("../annuaire", () => ({ lireEntrepriseParSiren: vi.fn(), lireRegistre: vi.fn() }));
vi.mock("../alerte-telegram", () => ({ alerterContresignature: vi.fn() }));
vi.mock("../apercu-envoi", () => ({
  apercu: vi.fn(async () => ({ sujet: "s", html: "<p/>", destinataire: "x" })),
}));
vi.mock("../envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
  avecTexteLibre: (payload: Record<string, unknown>, texte?: string) =>
    texte === undefined ? payload : { ...payload, texteLibre: texte },
}));
vi.mock("../retrait", () => ({ retraitDe: (...a: unknown[]) => h.retrait(...a) }));
vi.mock("../donnees", () => ({
  lireDossier: (...a: unknown[]) => h.lireDossier(...a),
  purgerContenuPieces: vi.fn(),
}));
vi.mock("../contrat-pdf", () => ({
  texteDuContrat: vi.fn(),
  empreinte: vi.fn(),
  rendreContratPdf: vi.fn(),
}));
vi.mock("@/lib/r2-storage", () => ({
  deleteFromR2: vi.fn(),
  getObjectBufferR2: vi.fn(),
  isR2Configured: () => true,
  uploadToR2: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: { emailLog: { findFirst: (...a: unknown[]) => h.logFind(...a) } },
}));

import { envoyerDemandePieces, preparerDemandePieces } from "../verification";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const KBIS =
  "Extrait d'immatriculation (Kbis ou extrait RNE) de moins de 3 mois : votre entreprise n'apparaît pas encore dans le registre public.";

const dossier = (over: Record<string, unknown> = {}) => ({
  id: ID,
  statut: "a_verifier",
  versionLien: 1,
  prenom: "Claire",
  nom: "Martin",
  email: "claire@exemple.fr",
  declarations: { _registre_indisponible: "2026-11-01T10:00:00.000Z" },
  pieces: [{ id: "p1", type: "identite", statut: "a_retransmettre", motif: "illisible" }],
  ...over,
});

const cle = (bout: string) =>
  `apporteur-pieces-a-renvoyer-${ID}-${createHash("sha256").update(bout).digest("hex").slice(0, 16)}`;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "secret-de-test");
  h.envoyer.mockResolvedValue("envoye");
  h.retrait.mockResolvedValue(null);
  h.logFind.mockResolvedValue(null);
  h.lireDossier.mockResolvedValue(dossier());
});

describe("une seule demande", () => {
  it("identité illisible + marqueur : UN envoi à deux lignes, lien et mot personnel", async () => {
    const r = await envoyerDemandePieces(ID, false);
    expect(r).toMatchObject({ ok: true });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    const e = h.envoyer.mock.calls[0]![0];
    expect(e.gabarit).toBe("apporteur-pieces-a-renvoyer");
    expect(e.destinataire).toBe("claire@exemple.fr");
    expect(e.payload.piecesARenvoyer).toEqual(["Pièce d'identité : illisible", KBIS]);
    expect(e.payload.contactName).toBe("Claire");
    expect(e.payload.dossierUrl).toMatch(/apporteur\/dossier\/.+/);
    expect(e.jobId).toBe(cle("p1:illisible|kbis"));
    expect(e.attachments).toBeUndefined();
  });

  it("l'aperçu ne part rien et porte le même contenu", async () => {
    const r = await preparerDemandePieces(ID);
    expect(r.ok).toBe(true);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("2e appel, même liste : rien ne repart", async () => {
    h.logFind.mockResolvedValue({ createdAt: new Date("2026-11-20T10:00:00Z") });
    const r = await envoyerDemandePieces(ID, false);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/^Déjà envoyé le /);
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("renvoi confirmé : clé suffixée -renvoi-", async () => {
    h.logFind.mockResolvedValue({ createdAt: new Date("2026-11-20T10:00:00Z") });
    const r = await envoyerDemandePieces(ID, true);
    expect(r.ok).toBe(true);
    expect(h.envoyer.mock.calls[0]![0].jobId).toMatch(
      new RegExp(`^${cle("p1:illisible|kbis")}-renvoi-\\d+$`),
    );
  });

  it("échec puis renvoi : la même clé repart (aucune ligne « envoyé » au journal)", async () => {
    h.envoyer.mockResolvedValueOnce("indisponible").mockResolvedValueOnce("envoye");
    const a = await envoyerDemandePieces(ID, false);
    expect(a.ok).toBe(false);
    const b = await envoyerDemandePieces(ID, false);
    expect(b.ok).toBe(true);
    expect(h.envoyer.mock.calls[0]![0].jobId).toBe(h.envoyer.mock.calls[1]![0].jobId);
  });

  it("Kbis seul (marqueur, aucune pièce à retransmettre)", async () => {
    h.lireDossier.mockResolvedValue(dossier({ pieces: [] }));
    await envoyerDemandePieces(ID, false);
    expect(h.envoyer.mock.calls[0]![0].payload.piecesARenvoyer).toEqual([KBIS]);
    expect(h.envoyer.mock.calls[0]![0].jobId).toBe(cle("kbis"));
  });

  it("RIB pas au bon nom : ne se redemande pas ici, cela passe par « À compléter »", async () => {
    h.lireDossier.mockResolvedValue(
      dossier({
        declarations: {},
        pieces: [{ id: "p2", type: "rib", statut: "a_retransmettre", motif: "mauvais_nom" }],
      }),
    );
    expect((await preparerDemandePieces(ID)).ok).toBe(false);
  });

  it("mot personnel transmis", async () => {
    await envoyerDemandePieces(ID, false, "Merci !");
    expect(h.envoyer.mock.calls[0]![0].payload.motPersonnel).toBe("Merci !");
  });
});

describe("texte modifiable depuis la fiche", () => {
  it("le texte réécrit dans l'aperçu est celui qui part", async () => {
    const texte = "Bonjour Claire, merci de renvoyer une pièce lisible.";
    const { apercuDemandePieces } = await import("../verification");
    const ap = await apercuDemandePieces(ID, null, texte);
    expect(ap.ok).toBe(true);
    expect(h.envoyer).not.toHaveBeenCalled();
    await envoyerDemandePieces(ID, false, null, texte);
    expect(h.envoyer.mock.calls[0]![0].payload.texteLibre).toBe(texte);
  });
});

describe("refus", () => {
  it("statut autre que « à vérifier »", async () => {
    h.lireDossier.mockResolvedValue(dossier({ statut: "signe" }));
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("liste vide", async () => {
    h.lireDossier.mockResolvedValue(dossier({ declarations: {}, pieces: [] }));
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("fiche retirée du réseau", async () => {
    h.retrait.mockResolvedValue(new Date());
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
  it("apporteur introuvable", async () => {
    h.lireDossier.mockResolvedValue(null);
    expect((await envoyerDemandePieces(ID, false)).ok).toBe(false);
  });
});
