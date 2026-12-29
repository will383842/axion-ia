/**
 * L'effacement RGPD depuis la console annule les envois programmés — AVANT
 * d'effacer (2026-09-19).
 *
 * Les relances J+2 / J+7 et le kit du dossier commencé sont des jobs retardés,
 * retrouvés par l'EMPREINTE de l'adresse ; l'invitation, elle, peut séjourner en
 * file de validation. Une fois la ligne
 * effacée, plus rien ne relie ces jobs à la personne : l'annulation doit donc
 * se faire avant, avec l'adresse DÉCHIFFRÉE (l'empreinte d'un texte chiffré à IV
 * aléatoire ne retrouve rien).
 *
 * Même raison pour la trace d'audit : l'empreinte doit porter sur l'adresse
 * claire, sinon elle ne permet jamais de prouver sur quoi l'effacement a porté.
 */

import { createHash } from "node:crypto";

import { describe, it, expect, vi, beforeEach } from "vitest";

const ordre: string[] = [];
const findUnique = vi.fn();
const del = vi.fn();
const logCreate = vi.fn();
const annuler = vi.fn();
const alerteCreate = vi.fn();
const sentryCapture = vi.fn();
const preparer = vi.fn();
const couperCrm = vi.fn();
const autresDemandes = vi.fn();

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: () => preparer(),
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    submission: {
      findUnique: (...a: unknown[]) => findUnique(...a),
      delete: (...a: unknown[]) => {
        ordre.push("delete");
        return del(...a);
      },
      count: (...a: unknown[]) => autresDemandes(...a),
    },
    activityLog: { create: (...a: unknown[]) => logCreate(...a) },
    crmReseauCandidatSynchro: { updateMany: (...a: unknown[]) => couperCrm(...a) },
    apporteurReseau: { findFirst: () => Promise.resolve(null), count: () => Promise.resolve(0) },
    calendlyEvent: { count: () => Promise.resolve(0) },
    rendezVousSuivi: { count: () => Promise.resolve(0) },
    $queryRaw: () => Promise.resolve([]),
  };
  return {
    prisma: {
      ...tx,
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: (...a: unknown[]) => {
    ordre.push("alerte");
    return alerteCreate(...a);
  },
}));
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "admin-1", role: "super_admin" } }),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: () => Promise.resolve("127.0.0.1") }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({
  captureMessage: vi.fn(),
  captureException: (...a: unknown[]) => sentryCapture(...a),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (v === null ? null : String(v).replace(/^chiffre\(|\)$/g, "")),
}));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: (...a: unknown[]) => {
    ordre.push("annuler");
    return annuler(...a);
  },
}));

import { hashEmailForLookup } from "@/lib/security/email-hash";

import { eraseSubmissionAction } from "../actions";

const ID = "22222222-2222-4222-8222-222222222222";

function formulaire(): FormData {
  const f = new FormData();
  f.set("id", ID);
  f.set("motif", "demande_personne");
  f.set("reason", "Demande de la personne par e-mail");
  f.set("mot", "EFFACER");
  return f;
}

beforeEach(() => {
  ordre.length = 0;
  vi.clearAllMocks();
  findUnique.mockResolvedValue({
    id: ID,
    type: "contact",
    contactEmail: "chiffre(Nadia@Exemple.fr)",
    deletedAt: new Date(),
  });
  del.mockResolvedValue({});
  logCreate.mockResolvedValue({});
  annuler.mockResolvedValue(2);
  preparer.mockResolvedValue([]);
  couperCrm.mockResolvedValue({ count: 1 });
  autresDemandes.mockResolvedValue(0);
});

describe("eraseSubmissionAction", () => {
  it("🔴 annule les envois programmés avec l'adresse DÉCHIFFRÉE, AVANT l'effacement", async () => {
    const r = await eraseSubmissionAction({ ok: true }, formulaire());
    expect(r).toEqual({ ok: true });
    expect(annuler).toHaveBeenCalledWith("Nadia@Exemple.fr", "Envoi annulé : effacement RGPD.");
    expect(ordre).toEqual(["annuler", "delete"]);
  });

  it("🔴 trace impossible à préparer : refus, ni envoi annulé ni effacement", async () => {
    preparer.mockRejectedValue(new Error("table absente"));
    const r = await eraseSubmissionAction({ ok: true }, formulaire());
    expect(r).toEqual({
      ok: false,
      error: "Rien n'a été effacé : la trace n'a pas pu être préparée. Réessayez.",
    });
    expect(ordre).toEqual([]);
  });

  it("🔴 l'empreinte d'audit porte sur l'adresse CLAIRE, pas sur le texte chiffré", async () => {
    await eraseSubmissionAction({ ok: true }, formulaire());
    const trace = logCreate.mock.calls[0]?.[0] as { data: { changes: Record<string, unknown> } };
    const attendue = createHash("sha256").update("nadia@exemple.fr").digest("hex");
    expect(trace.data.changes["contactEmailHash"]).toBe(attendue);
  });

  it("suivi CRM des prospects : l'empreinte de l'adresse ne survit pas à la demande", async () => {
    // Demande de la personne : la clé tombe même si une autre demande la porte encore.
    autresDemandes.mockResolvedValue(1);
    await eraseSubmissionAction({ ok: true }, formulaire());
    const cle = hashEmailForLookup("Nadia@Exemple.fr");
    expect(couperCrm).toHaveBeenCalledWith({
      where: { OR: [{ submissionId: ID }, { clePersonne: cle }] },
      data: { submissionId: null, clePersonne: null },
    });
  });

  it("ménage d'un doublon : la clé reste tant qu'une autre demande la porte", async () => {
    autresDemandes.mockResolvedValue(1);
    const f = formulaire();
    f.set("motif", "doublon");
    await eraseSubmissionAction({ ok: true }, f);
    expect(couperCrm).toHaveBeenCalledWith({
      where: { OR: [{ submissionId: ID }] },
      data: { submissionId: null },
    });
  });

  const FICHE = "33333333-3333-4333-8333-333333333333";
  const liee = () =>
    findUnique.mockResolvedValue({
      id: ID,
      type: "contact",
      contactEmail: "chiffre(Nadia@Exemple.fr)",
      ficheClientId: FICHE,
      deletedAt: new Date(),
    });

  it("🔴 un message relié à une fiche prospect : la fiche reste, Will est prévenu APRÈS la suppression", async () => {
    liee();
    alerteCreate.mockResolvedValue({});
    const r = await eraseSubmissionAction({ ok: true }, formulaire());
    expect(r).toEqual({ ok: true });
    expect(alerteCreate).toHaveBeenCalledTimes(1);
    const alerte = alerteCreate.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(alerte).toMatchObject({
      code: "visio.fiche_de_message_efface",
      cibleType: "Client",
      cibleId: FICHE,
    });
    // Aucune donnée de la personne dans l'alerte.
    expect(JSON.stringify(alerte)).not.toMatch(/nadia|exemple/i);
    expect(del).toHaveBeenCalledTimes(1);
    expect(ordre).toEqual(["annuler", "delete", "alerte"]);
  });

  it("🔴 une alerte déjà ouverte (réponse nulle) n'empêche jamais l'effacement du second message", async () => {
    liee();
    alerteCreate.mockResolvedValue(null);
    const r = await eraseSubmissionAction({ ok: true }, formulaire());
    expect(r).toEqual({ ok: true });
    expect(del).toHaveBeenCalledTimes(1);
    expect(logCreate).toHaveBeenCalledTimes(1);
  });

  it("🔴 une écriture d'alerte qui échoue n'empêche jamais l'effacement ni ses suites", async () => {
    liee();
    alerteCreate.mockRejectedValue(new Error("base indisponible"));
    const r = await eraseSubmissionAction({ ok: true }, formulaire());
    expect(r).toEqual({ ok: true });
    expect(del).toHaveBeenCalledTimes(1);
    expect(logCreate).toHaveBeenCalledTimes(1);
    expect(sentryCapture).toHaveBeenCalledTimes(1);
    expect(sentryCapture.mock.calls[0]?.[1]).toMatchObject({ tags: { step: "alerte-fiche" } });
  });

  it("un message sans fiche : aucune alerte", async () => {
    await eraseSubmissionAction({ ok: true }, formulaire());
    expect(alerteCreate).not.toHaveBeenCalled();
  });

  it("une file indisponible n'empêche pas l'effacement", async () => {
    annuler.mockRejectedValue(new Error("redis mort"));
    const r = await eraseSubmissionAction({ ok: true }, formulaire());
    expect(r).toEqual({ ok: true });
    expect(del).toHaveBeenCalledTimes(1);
  });
});
