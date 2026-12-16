import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  update: vi.fn(),
  log: vi.fn(),
  traces: vi.fn(),
  files: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/admin/${p}` }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { updateMany: m.update },
    activityLog: { create: m.log, findMany: m.traces },
    declarationEnAttente: { findMany: m.files },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({
        presentationEntreprise: { updateMany: m.update },
        activityLog: { findMany: m.traces },
        declarationEnAttente: { findMany: m.files },
      }),
  },
}));
vi.mock("@/features/admin-calendly/acces", () => ({ peutVoirLesAppels: () => true }));
vi.mock("@/server/auth/habilitations", () => ({
  peutEngager: (role: string | undefined) => role === "ADMIN",
}));
vi.mock("../contact-auto", async (orig) => ({
  ...(await orig<typeof import("../contact-auto")>()),
}));
vi.mock("@/server/queue/queues", () => ({ apporteurCronsQueue: null }));
vi.mock("@/server/notifications/channels/telegram", () => ({ sendTelegramRaw: vi.fn() }));
vi.mock("@/server/notifications/dedup", () => ({ isDuplicate: vi.fn(), libererDedup: vi.fn() }));
vi.mock("@/server/notifications/personne", () => ({ prenomEtInitiale: () => "" }));
vi.mock("@/server/notifications/routing", () => ({ resolveTelegramTarget: () => null }));
vi.mock("../reponse-presentation", () => ({}));
vi.mock("../presentations", () => ({ REPONSES: [] }));
vi.mock("../annuaire", () => ({}));
vi.mock("../etablissement-presentation", () => ({}));
vi.mock("../fenetre-page", () => ({}));
vi.mock("../commissions", () => ({}));
vi.mock("../opposition-adresse", () => ({}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../signalements-presentation", () => ({}));
vi.mock("../retrait", () => ({}));
vi.mock("../manquement", () => ({}));
vi.mock("../validation-rendez-vous", () => ({}));
vi.mock("../interrupteur-rendez-vous", () => ({}));
vi.mock("@/lib/calendar-grid", () => ({}));
vi.mock("@/lib/email/templates/texte-libre-reseau", () => ({}));

import { rendreDisponibleAction } from "../actions-presentations";

const ID = "11111111-1111-4111-8111-111111111111";
const fd = (id: string) => {
  const f = new FormData();
  f.set("id", id);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({ user: { id: "u1", role: "ADMIN" } });
  m.update.mockResolvedValue({ count: 1 });
  m.log.mockResolvedValue({});
  m.traces.mockResolvedValue([{ targetId: ID }]);
  m.files.mockResolvedValue([]);
});

describe("« Rendre disponible » (B3)", () => {
  it("remet « Déjà connue » en « à traiter » et trace l'administrateur", async () => {
    const r = await rendreDisponibleAction({ etat: "initial" }, fd(ID));
    expect(r.etat).toBe("ok");
    expect(m.update.mock.calls[0]![0]).toMatchObject({
      where: { id: ID, statut: "deja_connue", contactEnvoyeAt: null },
      data: { statut: "reservee" },
    });
    expect(m.log.mock.calls[0]![0].data).toMatchObject({
      adminUserId: "u1",
      targetId: ID,
      changes: { de: "deja_connue", vers: "reservee" },
    });
  });

  it("refuse un rôle non administrateur, sans rien écrire", async () => {
    m.auth.mockResolvedValue({ user: { id: "u2", role: "SUPPORT" } });
    expect((await rendreDisponibleAction({ etat: "initial" }, fd(ID))).etat).toBe("erreur");
    expect(m.update).not.toHaveBeenCalled();
  });

  it("déclaration plus « Déjà connue » : erreur, aucune trace", async () => {
    m.update.mockResolvedValue({ count: 0 });
    expect((await rendreDisponibleAction({ etat: "initial" }, fd(ID))).etat).toBe("erreur");
    expect(m.log).not.toHaveBeenCalled();
  });

  it("B4 : une ligne de file vivante (en_attente) refuse le rétablissement, sans écriture", async () => {
    m.files.mockResolvedValue([{ presentationId: ID }]);
    expect((await rendreDisponibleAction({ etat: "initial" }, fd(ID))).etat).toBe("erreur");
    expect(m.files.mock.calls[0]![0].where.statut).toEqual({ in: ["en_attente", "informee"] });
    expect(m.update).not.toHaveBeenCalled();
    expect(m.log).not.toHaveBeenCalled();
  });

  it("B4 : un « Déjà connue » sans trace d'écartement automatique est refusé", async () => {
    m.traces.mockResolvedValue([]);
    expect((await rendreDisponibleAction({ etat: "initial" }, fd(ID))).etat).toBe("erreur");
    expect(m.update).not.toHaveBeenCalled();
  });

  it("B4 : la page ne propose le bouton qu'aux déclarations rétablissables", async () => {
    const AUTRE = "22222222-2222-4222-8222-222222222222";
    m.traces.mockResolvedValue([{ targetId: ID }, { targetId: AUTRE }]);
    m.files.mockResolvedValue([{ presentationId: AUTRE }]);
    const { presentationsRetablissables } = await import("../contact-auto");
    expect([...(await presentationsRetablissables([ID, AUTRE]))]).toEqual([ID]);
  });
});
