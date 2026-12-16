// Deux clics simultanés sur « Ouvrir le dossier » : un seul dossier, un seul e-mail.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u_1", email: "x@axion-ia.com", role: "admin" } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      findUnique: vi.fn(async () => ({
        id: "evt_1",
        linkedSubmissionId: "sub_1",
        typeRendezVous: "apporteur",
      })),
    },
    apporteurReseau: { findUnique: vi.fn(async () => null), findMany: vi.fn(async () => []) },
    activityLog: { create: vi.fn(async () => ({})) },
  },
}));
vi.mock("../issue-apporteur-envoi", () => ({
  preparerIssueApporteur: vi.fn(),
  envoyerIssue: vi.fn(),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/features/admin-submissions/transitions", () => ({ appliquerTransition: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));
vi.mock("@/lib/email/templates", () => ({ renderEmailTemplate: vi.fn() }));

const ouvrir = vi.fn();
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  ouvrirDossierDepuisCandidature: (...a: unknown[]) => ouvrir(...a),
}));
const envoyerLien = vi.fn();
vi.mock("@/features/apporteurs-reseau/verification", () => ({
  envoyerLien: (...a: unknown[]) => envoyerLien(...a),
}));

import { ouvrirDossierEtEnvoyerLienAction } from "../issue-apporteur-actions";

beforeEach(() => {
  vi.clearAllMocks();
  envoyerLien.mockResolvedValue({ ok: true, message: "Lien envoyé." });
});

describe("ouvrirDossierEtEnvoyerLienAction : concurrence", () => {
  it("l'unicité (P2002) de la création = « dossier déjà ouvert », aucun e-mail", async () => {
    ouvrir.mockImplementation(async (_id: string, o: { creer?: boolean }) => {
      if (o.creer) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
      return { ok: false, ferme: false, message: "aucun" };
    });
    const r = await ouvrirDossierEtEnvoyerLienAction({ calendlyEventId: "evt_1" });
    expect(r.etat).toBe("erreur");
    expect((r as { message: string }).message).toContain("déjà ouvert");
    expect(envoyerLien).not.toHaveBeenCalled();
  });

  it("une autre erreur reste une erreur générique", async () => {
    ouvrir.mockImplementation(async (_id: string, o: { creer?: boolean }) => {
      if (o.creer) throw new Error("boom");
      return { ok: false, ferme: false, message: "aucun" };
    });
    const r = await ouvrirDossierEtEnvoyerLienAction({ calendlyEventId: "evt_1" });
    expect((r as { message: string }).message).toContain("n'a pas pu être ouvert");
    expect(envoyerLien).not.toHaveBeenCalled();
  });
});
