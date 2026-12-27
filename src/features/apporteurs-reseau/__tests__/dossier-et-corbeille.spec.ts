/**
 * Ouverture d'un dossier apporteur et corbeille (07/12/2026) :
 *   P2 — l'ouverture prend le même verrou de ligne que l'effacement et refuse une fiche à la
 *        corbeille ou disparue ;
 *   P3 — créer ou signer un dossier sort de la corbeille la fiche liée (id ou même empreinte).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => (v === null ? null : `enc:${v}`),
  decryptPii: (v: string | null) => (v ? v.replace(/^enc:/, "") : null),
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "empreinte" }));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn() }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../retrait", () => ({ retraitDe: vi.fn(), argentEnJeu: vi.fn() }));
vi.mock("@/server/careers/clamav", () => ({ analyserOctets: vi.fn() }));

const h = vi.hoisted(() => ({
  lock: vi.fn(),
  ficheTx: vi.fn(),
  create: vi.fn(),
  subFindMany: vi.fn(),
  subUpdateMany: vi.fn(),
  log: vi.fn(),
  dossierTx: vi.fn(),
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    $queryRaw: (...a: unknown[]) => h.lock(...a),
    submission: {
      findUnique: (...a: unknown[]) => h.ficheTx(...a),
      findMany: (...a: unknown[]) => h.subFindMany(...a),
      updateMany: (...a: unknown[]) => h.subUpdateMany(...a),
    },
    apporteurReseau: {
      create: (...a: unknown[]) => h.create(...a),
      findUnique: (...a: unknown[]) => h.dossierTx(...a),
    },
    activityLog: { create: (...a: unknown[]) => h.log(...a) },
  };
  return {
    prisma: {
      // Client GLOBAL : la fiche y est lisible (pas à la corbeille) ; seule la lecture sous verrou, via tx, le dit.
      submission: {
        findUnique: () =>
          Promise.resolve({
            id: "s1",
            contactName: "enc:Marie Test",
            contactEmail: "enc:m@x.fr",
            contactPhone: null,
          }),
      },
      apporteurReseau: { findMany: () => Promise.resolve([]) },
      $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});

const rattache = vi.hoisted(() => vi.fn(async (_id: string) => {}));
vi.mock("../presentation-lien", () => ({ rattacherPresentation: rattache }));

import { ouvrirDossierDepuisCandidature } from "../donnees";
import { sortirCandidatDeLaCorbeille } from "../sortir-candidat-corbeille";

beforeEach(() => {
  vi.clearAllMocks();
  h.lock.mockResolvedValue([]);
  h.ficheTx.mockResolvedValue({ deletedAt: null });
  h.create.mockResolvedValue({ id: "a1", versionLien: 1 });
  h.dossierTx.mockResolvedValue({ submissionId: "s1", emailHash: "empreinte" });
  h.subFindMany.mockResolvedValue([]);
  h.subUpdateMany.mockResolvedValue({ count: 1 });
  h.log.mockResolvedValue({});
});

describe("« présenté par » à l'ouverture depuis la candidature", () => {
  it("rattache la fiche créée, après la transaction", async () => {
    await ouvrirDossierDepuisCandidature("s1");
    expect(rattache).toHaveBeenCalledWith("a1");
    expect(h.create.mock.invocationCallOrder[0]).toBeLessThan(
      rattache.mock.invocationCallOrder[0]!,
    );
  });

  it("fiche à la corbeille : aucune fiche créée, aucun rattachement", async () => {
    h.ficheTx.mockResolvedValue({ deletedAt: new Date() });
    await ouvrirDossierDepuisCandidature("s1");
    expect(rattache).not.toHaveBeenCalled();
  });
});

describe("ouverture du dossier : même verrou que l'effacement (P2)", () => {
  it("🔴 prend FOR UPDATE avant de créer, dans la transaction", async () => {
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r.ok).toBe(true);
    expect(String((h.lock.mock.calls[0]?.[0] as string[]).join(""))).toContain("FOR UPDATE");
    expect(h.lock.mock.invocationCallOrder[0]).toBeLessThan(h.create.mock.invocationCallOrder[0]!);
  });
  it("🔴 refuse une fiche à la corbeille (lue via tx, le client global la croit libre)", async () => {
    h.ficheTx.mockResolvedValue({ deletedAt: new Date() });
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r.ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
  });
  it("🔴 refuse une fiche disparue entre-temps", async () => {
    h.ficheTx.mockResolvedValue(null);
    const r = await ouvrirDossierDepuisCandidature("s1");
    expect(r).toMatchObject({ ok: false, message: "Candidature introuvable." });
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe("sortie de la corbeille (P3)", () => {
  it("🔴 restaure la fiche liée (id ou même empreinte) et journalise la raison", async () => {
    h.subFindMany.mockResolvedValue([{ id: "s1" }, { id: "s2" }]);
    const { prisma } = await import("@/lib/prisma");
    const n = await prisma.$transaction((tx) => sortirCandidatDeLaCorbeille(tx as never, "a1"));
    expect(n).toBe(2);
    const where = (h.subFindMany.mock.calls[0]?.[0] as { where: { OR: object[] } }).where;
    expect(where.OR).toEqual([{ id: "s1" }, { contactEmailHash: "empreinte" }]);
    expect(h.subUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { deletedAt: null } }),
    );
    const trace = h.log.mock.calls[0]?.[0] as { data: { action: string; changes: object } };
    expect(trace.data.action).toBe("submission.restored");
    expect(trace.data.changes).toEqual({ raison: "dossier_apporteur" });
  });
  it("🔴 la création d'un dossier appelle la sortie de corbeille", async () => {
    h.subFindMany.mockResolvedValue([{ id: "s0" }]);
    await ouvrirDossierDepuisCandidature("s1");
    expect(h.subUpdateMany).toHaveBeenCalledTimes(1);
    expect(h.log).toHaveBeenCalledTimes(1);
  });
  it("ne journalise rien quand aucune fiche n'est à la corbeille", async () => {
    await ouvrirDossierDepuisCandidature("s1");
    expect(h.log).not.toHaveBeenCalled();
  });
});

describe("signature (P3)", () => {
  it("🔴 la signature de l'apporteur sort la fiche candidate de la corbeille", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/features/apporteurs-reseau/signature.ts", "utf8");
    const ecriture = src.indexOf('statut: "a_verifier"');
    const appel = src.indexOf("sortirCandidatDeLaCorbeille(prisma, dossier.id)");
    expect(appel).toBeGreaterThan(ecriture);
    expect(ecriture).toBeGreaterThan(0);
  });
});
