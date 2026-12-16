import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Chantier « Pages équipe », PR 7 : un seul chemin. La contresignature ne crée plus d'invitation au
// questionnaire ; l'e-mail de contrat signé porte une phrase vers l'espace, drapeau allumé seulement.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  drapeau: { v: false },
  auto: { v: false },
  envoyer: vi.fn(),
  lireDossier: vi.fn(),
  registre: vi.fn(),
  appFindUnique: vi.fn(),
  appUpdateMany: vi.fn(async (_a?: unknown) => ({ count: 1 })),
  inviter: vi.fn(),
  inviteFindFirst: vi.fn(),
  programmer: vi.fn(),
}));

vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: (...a: unknown[]) => h.registre(...a),
  lireRegistre: (...a: unknown[]) => h.registre(...a),
}));
vi.mock("../page-equipe-regles", () => ({
  get CLAUSE_PAGE_EQUIPE_EN_VIGUEUR() {
    return h.drapeau.v;
  },
}));
vi.mock("../page-equipe-invitation", () => ({
  invitationAutoActive: async () => h.auto.v,
  programmerInvitationPageApresContresignature: (...a: unknown[]) => h.programmer(...a),
}));
vi.mock("../alerte-telegram", () => ({ alerterContresignature: vi.fn() }));
vi.mock("../apercu-envoi", () => ({ apercu: vi.fn() }));
vi.mock("../envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
  avecTexteLibre: (payload: Record<string, unknown>) => payload,
}));
vi.mock("../donnees", () => ({
  lireDossier: (...a: unknown[]) => h.lireDossier(...a),
  purgerContenuPieces: vi.fn(),
}));
vi.mock("@/server/equipe/questionnaire/inviter", () => ({
  inviterCollaborateur: (...a: unknown[]) => h.inviter(...a),
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => `hash:${e}`,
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
      updateMany: (...a: unknown[]) => h.appUpdateMany(...a),
    },
    pieceApporteur: { findMany: vi.fn().mockResolvedValue([]) },
    activityLog: { create: vi.fn() },
    teamQuestionnaireInvite: { findFirst: (...a: unknown[]) => h.inviteFindFirst(...a) },
  },
}));

import { appliquerDecision } from "../verification";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => {
  vi.clearAllMocks();
  h.drapeau.v = false;
  h.auto.v = false;
  vi.stubEnv("AUTH_SECRET", "secret-de-test");
  h.envoyer.mockResolvedValue("envoye");
  h.inviter.mockResolvedValue({ ok: true, inviteId: "i1", remplacees: 0 });
  h.inviteFindFirst.mockResolvedValue(null);
  h.registre.mockResolvedValue({
    ok: true,
    entreprise: {
      siren: "732829320",
      active: true,
      francaise: true,
      personnes: [{ nom: "MARTIN", prenoms: "CLAIRE", qualite: null }],
      dirigeantsSocietes: 0,
    },
  });
  h.lireDossier.mockResolvedValue({
    id: ID,
    statut: "a_verifier",
    versionLien: 1,
    prenom: "Claire",
    nom: "Martin",
    email: "Claire@Exemple.fr",
    siren: "732829320",
    pieces: [
      { type: "identite", statut: "conforme" },
      { type: "rib", statut: "conforme" },
    ],
  });
  h.appFindUnique.mockResolvedValue({
    signatureApporteur: {
      nomTape: "Claire Martin",
      signeAt: "2026-10-05T10:00:00.000Z",
      texteSha256: sha(TEXTE),
      texte: TEXTE,
      valeurs: {},
    },
  });
});

describe("contresignature : un seul chemin pour la page équipe", () => {
  it("ne crée aucune invitation au questionnaire pour un apporteur", async () => {
    const r = await appliquerDecision(ID, "contresigner", null);
    expect(r).toMatchObject({ ok: true });
    expect(h.inviter).not.toHaveBeenCalled();
    expect(h.inviteFindFirst).not.toHaveBeenCalled();
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });

  it("la contresignature programme l'invitation à créer sa page, et un échec ne la gêne pas", async () => {
    await appliquerDecision(ID, "contresigner", null);
    expect(h.programmer).toHaveBeenCalledTimes(1);
    expect(h.programmer.mock.calls[0]![0]).toBe(ID);
    h.programmer.mockRejectedValueOnce(new Error("redis en panne"));
    const r = await appliquerDecision(ID, "contresigner", null);
    expect(r.ok).toBe(true);
  });

  it("drapeau éteint : le contenu de l'e-mail reste inchangé (pas de phrase)", async () => {
    await appliquerDecision(ID, "contresigner", null);
    const envoi = h.envoyer.mock.calls[0]![0] as { payload: Record<string, unknown> };
    expect(envoi.payload).not.toHaveProperty("pageEquipeProposee");
  });

  it("drapeau allumé : la phrase est demandée, toujours sans invitation", async () => {
    h.drapeau.v = true;
    await appliquerDecision(ID, "contresigner", null);
    const envoi = h.envoyer.mock.calls[0]![0] as { payload: Record<string, unknown> };
    expect(envoi.payload).toMatchObject({ pageEquipeProposee: true });
    expect(h.inviter).not.toHaveBeenCalled();
  });

  it("[B3b] invitation automatique allumée : la phrase est retirée de l'e-mail de contresignature", async () => {
    h.drapeau.v = true;
    h.auto.v = true;
    await appliquerDecision(ID, "contresigner", null);
    const envoi = h.envoyer.mock.calls[0]![0] as { payload: Record<string, unknown> };
    expect(envoi.payload).not.toHaveProperty("pageEquipeProposee");
  });
});
