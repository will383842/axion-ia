import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot 39, PR 3 : la contresignature SUR Kbis. Registre muet : il faut un Kbis jugé conforme ET la
// case « vérifié sur le Kbis », revérifiée au serveur ; jamais devant un refus de fond.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  lireDossier: vi.fn(),
  registre: vi.fn(),
  appFindUnique: vi.fn(),
  appUpdate: vi.fn(),
  appUpdateMany: vi.fn(async (_a?: unknown) => ({ count: 1 })),
  journal: vi.fn(),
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
      update: (...a: unknown[]) => h.appUpdate(...a),
      updateMany: (...a: unknown[]) => h.appUpdateMany(...a),
    },
    pieceApporteur: { findMany: vi.fn().mockResolvedValue([]) },
    activityLog: { create: (...a: unknown[]) => h.journal(...a) },
  },
}));

import { apercuDecision, appliquerDecision } from "../verification";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ADMIN = "11111111-2222-4333-8444-555566667777";
const MARQUEUR = {
  _registre_indisponible: "2026-12-01T10:00:00.000Z",
  _registre_raison: "indisponible",
};

const OK = (over: Record<string, unknown> = {}) => ({
  ok: true,
  entreprise: {
    siren: "732829320",
    active: true,
    francaise: true,
    naf: "7022Z",
    personnes: [{ nom: "MARTIN", prenoms: "CLAIRE", qualite: "Gérant" }],
    dirigeantsSocietes: 0,
    ...over,
  },
});

function dossier(statutKbis: string | null, declarations: Record<string, string> = MARQUEUR) {
  return {
    id: ID,
    statut: "a_verifier",
    versionLien: 1,
    prenom: "Claire",
    nom: "Martin",
    email: "claire@exemple.fr",
    siren: "732829320",
    declarations,
    pieces: [
      { type: "identite", statut: "conforme" },
      { type: "rib", statut: "conforme" },
      ...(statutKbis ? [{ type: "immatriculation", statut: statutKbis }] : []),
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "secret-de-test");
  h.envoyer.mockResolvedValue("envoye");
  h.registre.mockResolvedValue({ ok: false, raison: "indisponible" });
  h.lireDossier.mockResolvedValue(dossier("conforme"));
  h.appFindUnique.mockResolvedValue({
    signatureApporteur: {
      nomTape: "Claire Martin",
      signeAt: "2026-10-05T10:00:00.000Z",
      texteSha256: sha(TEXTE),
      texte: TEXTE,
      valeurs: {},
    },
    declarations: MARQUEUR,
  });
});

const refusSansEcriture = () => {
  expect(h.appUpdateMany).not.toHaveBeenCalled();
  expect(h.envoyer).not.toHaveBeenCalled();
};

describe("registre muet", () => {
  it("sans case, même si l'UI ne l'envoie pas : refus, rien d'écrit ni d'envoyé", async () => {
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { acteurId: ADMIN });
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain(
      "J'ai vérifié sur le justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE)",
    );
    refusSansEcriture();
  });

  it("l'aperçu se prépare et demande la case", async () => {
    const r = await apercuDecision(ID, "contresigner", null);
    expect(r).toMatchObject({ ok: true });
    expect((r as { kbisACocher?: string }).kbisACocher).toContain(
      "J'ai vérifié sur le justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE)",
    );
  });

  it.each([
    [
      "aucun justificatif",
      null,
      "Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE) non reçu",
    ],
    ["Kbis déposé", "deposee", "jugez-le"],
    ["Kbis à retransmettre", "a_retransmettre", "à retransmettre"],
  ])("%s : refus même avec la case cochée", async (_n, etat, motif) => {
    h.lireDossier.mockResolvedValue(dossier(etat));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { kbisVerifie: true });
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain(motif);
    refusSansEcriture();
  });

  it("l'aperçu d'un Kbis déposé non jugé est refusé avec le motif (bouton bloqué côté UI)", async () => {
    h.lireDossier.mockResolvedValue(dossier("deposee"));
    const r = await apercuDecision(ID, "contresigner", null);
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain("jugez-le");
  });

  it("Kbis conforme + case cochée : contresigné, tracé au journal sans SIREN ni nom", async () => {
    const r = await appliquerDecision(ID, "contresigner", null, undefined, {
      kbisVerifie: true,
      acteurId: ADMIN,
    });
    expect(r).toMatchObject({ ok: true });
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    expect(h.journal).toHaveBeenCalledWith({
      data: {
        adminUserId: ADMIN,
        action: "apporteur_reseau.contresignature_sur_kbis",
        targetType: "apporteur_reseau",
        targetId: ID,
        changes: { registre: "indisponible", kbisVerifie: true },
      },
    });
    // Registre toujours muet : le marqueur reste (le Kbis a remplacé le registre, pas effacé le doute).
    expect(h.appUpdate).not.toHaveBeenCalled();
  });

  it("une trace qui échoue ne fait pas échouer la contresignature", async () => {
    h.journal.mockRejectedValue(new Error("base"));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { kbisVerifie: true });
    expect(r).toMatchObject({ ok: true });
  });

  it.each([
    ["cessée", OK({ active: false })],
    ["NAF exclu", OK({ naf: "6910Z" })],
    ["étranger", OK({ francaise: false })],
  ])(
    "registre qui répond (%s) : refus, Kbis conforme + case n'y changent rien",
    async (_n, rep) => {
      h.registre.mockResolvedValue(rep);
      const r = await appliquerDecision(ID, "contresigner", null, undefined, { kbisVerifie: true });
      expect(r).toMatchObject({ ok: false });
      refusSansEcriture();
    },
  );

  it("SIREN absent : refus, Kbis conforme + case n'y changent rien", async () => {
    h.lireDossier.mockResolvedValue({ ...dossier("conforme"), siren: null });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { kbisVerifie: true });
    expect(r).toMatchObject({ ok: false });
    expect(h.registre).not.toHaveBeenCalled();
    refusSansEcriture();
  });
});

describe("registre redevenu OK", () => {
  it("aucun Kbis exigé, et le marqueur ET la raison sont retirés", async () => {
    h.registre.mockResolvedValue(OK());
    h.lireDossier.mockResolvedValue(dossier(null));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { acteurId: ADMIN });
    expect(r).toMatchObject({ ok: true });
    expect(h.journal).not.toHaveBeenCalledWith({
      data: expect.objectContaining({ action: "apporteur_reseau.contresignature_sur_kbis" }),
    });
    expect(h.appUpdate).toHaveBeenCalledTimes(1);
    const data = h.appUpdate.mock.calls[0]![0].data.declarations as Record<string, string>;
    expect(data).not.toHaveProperty("_registre_indisponible");
    expect(data).not.toHaveProperty("_registre_raison");
  });

  it("sans marqueur au dossier : aucune écriture de déclarations", async () => {
    h.registre.mockResolvedValue(OK());
    h.lireDossier.mockResolvedValue(dossier(null, {}));
    await appliquerDecision(ID, "contresigner", null);
    expect(h.appUpdate).not.toHaveBeenCalled();
  });
});

describe("règle de fer : le Kbis ne lève que « indisponible »", () => {
  it("introuvable, même avec marqueur + Kbis conforme + case cochée : refus", async () => {
    h.registre.mockResolvedValue({ ok: false, raison: "introuvable" });
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { kbisVerifie: true });
    expect(r).toMatchObject({ ok: false });
    refusSansEcriture();
  });

  it("registre en panne sans marqueur : refus simple, aucun Kbis demandé", async () => {
    h.lireDossier.mockResolvedValue(dossier("conforme", {}));
    const r = await appliquerDecision(ID, "contresigner", null, undefined, { kbisVerifie: true });
    expect(r).toMatchObject({ ok: false });
    expect((r as { message: string }).message).toContain("ne répond pas");
    refusSansEcriture();
  });
});
