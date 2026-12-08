/**
 * « Contrat envoyé le JJ/MM » — la règle unique (`lireContratEnvoyeLe`) : envois RÉELLEMENT
 * partis (`status = 'sent'`, `sent_at`), hors relances, sur le dossier OU l'e-mail « Retenu » de
 * n'importe quelle fiche de la même personne. Un nombre FIXE de lectures pour toute la liste.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  submissions: vi.fn(),
  dossiers: vi.fn(),
  envois: vi.fn(),
}));

vi.mock("server-only", () => ({}));
// Le passage quotidien est importé pour sa constante : sans connexion Redis ni file réelle.
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/server/queue/connection", () => ({ getBullConnectionOrThrow: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findMany: (...a: unknown[]) => h.submissions(...a) },
    apporteurReseau: { findMany: (...a: unknown[]) => h.dossiers(...a) },
    emailLog: { findMany: (...a: unknown[]) => h.envois(...a) },
  },
}));

import { PREFIXE_RAPPEL_DOSSIER } from "@/lib/commercial-application/etape-suivi-apporteur";
import { lireContratEnvoyeLe, lireContratEnvoyeLeUn } from "../contrat-envoye-le";

const T = (s: string) => new Date(s);
const lien = (entityId: string, sentAt: string | null, jobId: string | null = null) => ({
  template: "apporteur-dossier-lien",
  entityType: "ApporteurReseau",
  entityId,
  sentAt: sentAt ? T(sentAt) : null,
  jobId,
});
const retenu = (entityId: string, sentAt: string) => ({
  template: "apporteur-issue-retenu",
  entityType: "Submission",
  entityId,
  sentAt: T(sentAt),
  jobId: null,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.submissions.mockResolvedValue([]);
  h.dossiers.mockResolvedValue([{ id: "d1", submissionId: "s1", emailHash: "H1" }]);
  h.envois.mockResolvedValue([]);
});

describe("lireContratEnvoyeLe", () => {
  it("ne lit que les envois partis, et le demande à la base (status sent, hors rappels)", async () => {
    h.envois.mockResolvedValue([lien("d1", "2026-12-01T09:00:00Z")]);
    await lireContratEnvoyeLe([{ cle: "a", apporteurId: "d1", submissionIds: ["s1"] }]);
    const where = JSON.stringify(h.envois.mock.calls[0]?.[0]);
    expect(where).toContain('"status":"sent"');
    expect(where).toContain('"sentAt":{"not":null}');
    expect(where).toContain(PREFIXE_RAPPEL_DOSSIER);
  });

  it("une ligne sans sent_at (en attente) n'est jamais datée", async () => {
    h.envois.mockResolvedValue([lien("d1", null)]);
    const r = await lireContratEnvoyeLe([{ cle: "a", apporteurId: "d1" }]);
    expect(r.has("a")).toBe(false);
  });

  it("un rappel automatique n'est pas un envoi du contrat", async () => {
    h.envois.mockResolvedValue([
      lien("d1", "2026-12-01T09:00:00Z"),
      lien("d1", "2026-12-04T09:00:00Z", `${PREFIXE_RAPPEL_DOSSIER}d1-x-j3`),
    ]);
    const r = await lireContratEnvoyeLe([{ cle: "a", apporteurId: "d1" }]);
    expect(r.get("a")).toEqual(T("2026-12-01T09:00:00Z"));
  });

  it("l'e-mail « Retenu » d'une AUTRE fiche de la même empreinte compte ; on garde le plus récent", async () => {
    h.submissions.mockResolvedValue([{ id: "s2", contactEmailHash: "H1" }]);
    h.envois.mockResolvedValue([
      lien("d1", "2026-12-01T09:00:00Z"),
      retenu("s2", "2026-12-03T10:00:00Z"),
    ]);
    const r = await lireContratEnvoyeLe([{ cle: "a", apporteurId: "d1", submissionIds: ["s1"] }]);
    expect(r.get("a")).toEqual(T("2026-12-03T10:00:00Z"));
  });

  it("deux personnes, une même lecture : pas de mélange, et un nombre fixe de requêtes", async () => {
    h.dossiers.mockResolvedValue([
      { id: "d1", submissionId: "s1", emailHash: "H1" },
      { id: "d2", submissionId: "s9", emailHash: "H2" },
    ]);
    h.envois.mockResolvedValue([lien("d1", "2026-12-01T09:00:00Z")]);
    const r = await lireContratEnvoyeLe([
      { cle: "a", apporteurId: "d1" },
      { cle: "b", apporteurId: "d2" },
    ]);
    expect(r.get("a")).toEqual(T("2026-12-01T09:00:00Z"));
    expect(r.has("b")).toBe(false);
    expect(h.envois).toHaveBeenCalledTimes(1);
    expect(h.dossiers).toHaveBeenCalledTimes(1);
  });

  it("aucune personne : aucune lecture", async () => {
    expect((await lireContratEnvoyeLe([])).size).toBe(0);
    expect(h.envois).not.toHaveBeenCalled();
  });

  it("lireContratEnvoyeLeUn rend null quand rien n'est parti", async () => {
    expect(await lireContratEnvoyeLeUn({ apporteurId: "d1" })).toBeNull();
  });

  it("les deux préfixes de rappel (liste et passage quotidien) sont égaux", async () => {
    const { PREFIXE_JOB_RAPPEL_DOSSIER } = await import("../passage-quotidien");
    expect(PREFIXE_JOB_RAPPEL_DOSSIER).toBe(PREFIXE_RAPPEL_DOSSIER);
  }, 60_000); // l'import du passage quotidien (gros module) est lent à froid
});
