// Parcours d'un e-mail ajouté aux réglables : sans réglage il part ; retenu, il attend ; validé, il
// part une fois ; refusé, jamais. Vraie mise en file, vraie corbeille, vraies actions ; base, file
// Redis et journal simulés. Aucun envoi réel.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown> & { id: string; statut: string };

const h = vi.hoisted(() => ({
  add: vi.fn(),
  taches: new Set<string>(),
  regles: [] as { scope: string; template: string; mode: string }[],
  lignes: [] as Ligne[],
}));

vi.mock("bullmq", () => ({
  Queue: class {
    add = h.add;
    getJob = async (id: string) =>
      h.taches.has(id) ? { getState: async () => "waiting", data: {} } : undefined;
    waitUntilReady = async () => undefined;
    removeRepeatable = vi.fn();
    getRepeatableJobs = vi.fn().mockResolvedValue([]);
  },
}));
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({ status: "ready" }),
  getBullConnectionOrThrow: () => ({ status: "ready" }),
  isBullmqDisabled: () => false,
}));
vi.mock("@/server/email/suppression", () => ({
  verdictAvantEnvoi: vi.fn(async () => ({ retenu: false })),
  signalerRetenue: vi.fn(),
}));
vi.mock("@/server/email/email-log", () => ({
  journaliserEnAttente: vi.fn(async () => "log-1"),
  marquerEchecMiseEnFile: vi.fn(),
  lireDernierJournal: vi.fn(async () => null),
}));
vi.mock("@/lib/prisma", () => {
  const trouver = (where: { id: string; statut?: string }) =>
    h.lignes.filter((l) => l.id === where.id && (!where.statut || l.statut === where.statut));
  return {
    prisma: {
      emailAutomationSetting: { findMany: async () => h.regles },
      emailOutbox: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const ligne = {
            entityType: null,
            entityId: null,
            attachments: null,
            clientId: null,
            jobId: null,
            ...data,
            id: `00000000-0000-4000-8000-${String(h.lignes.length + 1).padStart(12, "0")}`,
          } as unknown as Ligne;
          h.lignes.push(ligne);
          return { id: ligne.id };
        },
        findUnique: async ({ where }: { where: { id: string } }) => {
          const l = trouver(where)[0];
          return l ? { ...l } : null;
        },
        updateMany: async (a: { where: { id: string; statut?: string }; data: object }) => {
          const cibles = trouver(a.where);
          for (const l of cibles) Object.assign(l, a.data);
          return { count: cibles.length };
        },
      },
    },
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: "super_admin" } }) }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u-1", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));

import { enqueueEmail } from "@/server/queue/queues";
import { approuverEmailAction, refuserEmailAction } from "@/server/actions/qualiopi/email-outbox";
import { TEMPLATES_AJOUTES } from "@/server/email/templates-reglables";
import type { EmailJobName } from "@/server/queue/types";

const emettre = (template: string) =>
  enqueueEmail(template as EmailJobName, "personne@exemple.test", "fr", { prenom: "Test" });

const retenir = async (template: string) => {
  h.regles = [{ scope: "global", template, mode: "validation" }];
  const r = await emettre(template);
  expect(r).toMatchObject({ enqueued: false, garePourValidation: true });
  expect(h.add).not.toHaveBeenCalled();
  expect(h.lignes).toHaveLength(1);
  expect(h.lignes[0]).toMatchObject({ template, statut: "a_valider", payload: { prenom: "Test" } });
  return h.lignes[0]!.id;
};

beforeEach(() => {
  delete process.env["DATABASE_URL"];
  h.regles = [];
  h.lignes.length = 0;
  h.taches.clear();
  h.add.mockReset().mockImplementation(async (_n, _d, o: { jobId: string }) => {
    h.taches.add(o.jobId);
    return { id: o.jobId };
  });
});

describe.each(TEMPLATES_AJOUTES)("%s", (template) => {
  it("sans réglage : mis en file tout de suite, rien en corbeille", async () => {
    await expect(emettre(template)).resolves.toEqual({ enqueued: true });
    expect(h.add).toHaveBeenCalledTimes(1);
    expect(h.add.mock.calls[0]![0]).toBe(template);
    expect(h.lignes).toHaveLength(0);
  });

  it("retenu : gardé avec son contenu, rien ne part", async () => {
    await retenir(template);
  });

  it("validé, puis validé une seconde fois : un seul départ", async () => {
    const id = await retenir(template);
    await expect(approuverEmailAction({ id })).resolves.toEqual({ data: { id, envoye: true } });
    await expect(approuverEmailAction({ id })).resolves.toHaveProperty("error");
    expect(h.add).toHaveBeenCalledTimes(1);
    expect(h.add.mock.calls[0]![1]).toMatchObject({ template, payload: { prenom: "Test" } });
    expect(h.lignes[0]!.statut).toBe("envoye");
  });

  it("deux validations simultanées : un seul départ", async () => {
    const id = await retenir(template);
    await Promise.all([approuverEmailAction({ id }), approuverEmailAction({ id })]);
    expect(h.add).toHaveBeenCalledTimes(1);
  });

  it("refusé : ne part jamais, même validé ensuite ; la ligne et son motif restent", async () => {
    const id = await retenir(template);
    await expect(refuserEmailAction({ id, motif: "doublon" })).resolves.toHaveProperty("data");
    await expect(approuverEmailAction({ id })).resolves.toHaveProperty("error");
    expect(h.add).not.toHaveBeenCalled();
    expect(h.lignes[0]).toMatchObject({ statut: "refuse", refuseMotif: "doublon" });
  });
});
