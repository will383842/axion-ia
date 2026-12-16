import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Décision de Williams (04/12/2026) : pas de contresignature tant qu'il manque une pièce
// OBLIGATOIRE. La garde est dans l'action serveur ; ces tests rougissent si on la retire.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  lireDossier: vi.fn(),
  registre: vi.fn(),
  appFindUnique: vi.fn(),
  appUpdateMany: vi.fn(async (_a?: unknown) => ({ count: 1 })),
  pieces: vi.fn(),
}));

vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: (...a: unknown[]) => h.registre(...a),
  lireRegistre: (...a: unknown[]) => h.registre(...a),
}));
vi.mock("../alerte-telegram", () => ({ alerterContresignature: vi.fn() }));
vi.mock("../apercu-envoi", () => ({
  apercu: vi.fn(async () => ({ sujet: "s", html: "<p/>", destinataire: "x" })),
}));
vi.mock("../envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
  avecTexteLibre: (payload: Record<string, unknown>) => payload,
}));
vi.mock("../donnees", () => ({
  lireDossier: (...a: unknown[]) => h.lireDossier(...a),
  purgerContenuPieces: vi.fn(),
}));
const TEXTE = "CONTRAT signé";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");
vi.mock("../contrat-pdf", async () => {
  const { createHash } = await import("node:crypto");
  return {
    texteDuContrat: vi.fn(),
    empreinte: (t: string) => createHash("sha256").update(t).digest("hex"),
    rendreContratPdf: vi.fn(async () => Buffer.from("%PDF")),
  };
});
vi.mock("@/lib/r2-storage", () => ({
  deleteFromR2: vi.fn(),
  getObjectBufferR2: vi.fn(),
  isR2Configured: () => true,
  uploadToR2: vi.fn(),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: (...a: unknown[]) => h.appFindUnique(...a),
      update: vi.fn(),
      updateMany: (...a: unknown[]) => h.appUpdateMany(...a),
    },
    pieceApporteur: { findMany: (...a: unknown[]) => h.pieces(...a) },
    activityLog: { create: vi.fn() },
  },
}));

import { apercuDecision, appliquerDecision } from "../verification";
import {
  LIBELLE_PIECE,
  PIECES_OBLIGATOIRES,
  messagePiecesManquantes,
  piecesObligatoiresManquantes,
} from "../regles-dossier";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ACTIF = {
  ok: true,
  entreprise: {
    siren: "732829320",
    active: true,
    francaise: true,
    naf: "7022Z",
    personnes: [{ nom: "MARTIN", prenoms: "CLAIRE", qualite: "Gérant" }],
    dirigeantsSocietes: 0,
  },
};
const piece = (type: string, statut = "conforme") => ({ type, statut });
const dossier = (pieces: { type: string; statut: string }[]) => ({
  id: ID,
  statut: "a_verifier",
  versionLien: 1,
  prenom: "Claire",
  nom: "Martin",
  email: "claire@exemple.fr",
  siren: "732829320",
  declarations: {},
  pieces,
});
const CASE = {
  nomVerifie: true,
  kbisVerifie: true,
  acteurId: "11111111-2222-4333-8444-555566667777",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "secret-de-test");
  h.envoyer.mockResolvedValue("envoye");
  h.registre.mockResolvedValue(ACTIF);
  h.pieces.mockResolvedValue([]);
  h.appFindUnique.mockResolvedValue({
    signatureApporteur: {
      nomTape: "Claire Martin",
      signeAt: "2026-10-05T10:00:00.000Z",
      texteSha256: sha(TEXTE),
      texte: TEXTE,
      valeurs: {},
    },
    declarations: {},
  });
});

const rienEcrit = () => {
  expect(h.appUpdateMany).not.toHaveBeenCalled();
  expect(h.envoyer).not.toHaveBeenCalled();
};

describe("contresignature : pièces obligatoires", () => {
  it("une pièce manquante : refus qui la NOMME, rien d'écrit", async () => {
    h.lireDossier.mockResolvedValue(dossier([piece("identite")]));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r.ok).toBe(false);
    expect(r.message).toContain(LIBELLE_PIECE.rib);
    expect(r.message).not.toContain(LIBELLE_PIECE.identite);
    rienEcrit();
  });

  it("aucune pièce : refus qui nomme les deux, y compris à l'aperçu", async () => {
    h.lireDossier.mockResolvedValue(dossier([]));
    const r = await apercuDecision(ID, "contresigner", null);
    expect(r.ok).toBe(false);
    const message = (r as { message: string }).message;
    for (const t of PIECES_OBLIGATOIRES) expect(message).toContain(LIBELLE_PIECE[t]);
    rienEcrit();
  });

  it("toutes les pièces obligatoires présentes : la garde laisse passer", async () => {
    h.lireDossier.mockResolvedValue(dossier(PIECES_OBLIGATOIRES.map((t) => piece(t))));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: true });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });

  it("voie du justificatif d'immatriculation Conforme : inchangée (registre cessé, pièces présentes)", async () => {
    h.registre.mockResolvedValue({ ok: true, entreprise: { ...ACTIF.entreprise, active: false } });
    h.lireDossier.mockResolvedValue(
      dossier([...PIECES_OBLIGATOIRES.map((t) => piece(t)), piece("immatriculation")]),
    );
    h.pieces.mockResolvedValue([
      {
        id: "AB12CD34-0000-4000-8000-00000000AAAA",
        type: "immatriculation",
        statut: "conforme",
        verifieeAt: new Date(Date.now() - 10 * 24 * 3600 * 1000),
      },
    ]);
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r).toMatchObject({ ok: true });
  });

  it("le SIREN d'Axion reste refusé même avec toutes les pièces", async () => {
    h.lireDossier.mockResolvedValue({
      ...dossier(PIECES_OBLIGATOIRES.map((t) => piece(t))),
      siren: "108018631",
    });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, CASE);
    expect(r.ok).toBe(false);
  });

  it("la garde ne touche pas les autres décisions (à compléter reste possible)", async () => {
    h.lireDossier.mockResolvedValue(dossier([]));
    const r = await apercuDecision(ID, "a_completer", "Merci de compléter");
    expect(r.ok).toBe(true);
  });
});

describe("contresignature : pièce déposée mais pas conforme", () => {
  it("nomme la pièce non conforme, la dit « à marquer conforme », et n'appelle pas le registre", async () => {
    h.lireDossier.mockResolvedValue(dossier([piece("identite"), piece("rib", "a_verifier")]));
    const r = await apercuDecision(ID, "contresigner", null);
    expect(r.ok).toBe(false);
    const message = (r as { message: string }).message;
    expect(message).toContain(LIBELLE_PIECE.rib);
    expect(message).not.toContain(LIBELLE_PIECE.identite);
    expect(message).toContain("à marquer conforme");
    expect(h.registre).not.toHaveBeenCalled();
    rienEcrit();
  });

  it("le refus d'une pièce manquante rappelle qu'une pièce déposée doit être marquée conforme", () => {
    expect(messagePiecesManquantes(["rib"])).toContain("marquée conforme");
  });
});

describe("source unique de la liste", () => {
  it("la fonction pure suit la constante : une pièce retirée de la liste n'est plus exigée", () => {
    expect(piecesObligatoiresManquantes([])).toEqual([...PIECES_OBLIGATOIRES]);
    expect(piecesObligatoiresManquantes(PIECES_OBLIGATOIRES.map((t) => ({ type: t })))).toEqual([]);
    // Une pièce déposée d'un autre type ne compense pas.
    expect(piecesObligatoiresManquantes([{ type: "rc_pro" }])).toEqual([...PIECES_OBLIGATOIRES]);
  });

  it("le message nomme chaque pièce, au singulier et au pluriel", () => {
    expect(messagePiecesManquantes([])).toBeNull();
    expect(messagePiecesManquantes(["rib"])).toContain(LIBELLE_PIECE.rib);
    const deux = messagePiecesManquantes(["identite", "rib"]) ?? "";
    expect(deux).toContain(LIBELLE_PIECE.identite);
    expect(deux).toContain(LIBELLE_PIECE.rib);
  });

  it("une pièce ajoutée à la constante est nommée par le refus (la constante est la seule liste)", async () => {
    vi.resetModules();
    vi.doMock("../regles-dossier", async (orig) => {
      const vrai = await orig<typeof import("../regles-dossier")>();
      const liste = [...vrai.PIECES_OBLIGATOIRES, "vigilance"] as const;
      // On ne remplace QUE la constante : la fonction réelle doit la suivre.
      return { ...vrai, PIECES_OBLIGATOIRES: liste };
    });
    const v = await import("../verification");
    h.lireDossier.mockResolvedValue(dossier(["identite", "rib"].map((t) => piece(t))));
    const r = await v.apercuDecision(ID, "contresigner", null);
    expect(r.ok).toBe(false);
    expect((r as { message: string }).message).toContain(LIBELLE_PIECE.vigilance);
    vi.doUnmock("../regles-dossier");
  });
});
