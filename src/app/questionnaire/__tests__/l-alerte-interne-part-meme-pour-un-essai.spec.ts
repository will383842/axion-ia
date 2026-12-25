// @vitest-environment node
// Projet d'essai : l'alerte interne « réponses reçues » part, l'accusé non.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  add: vi.fn(),
  tables: {} as Record<string, Record<string, unknown>[]>,
}));

vi.mock("@/lib/prisma", async () => {
  const { fauxPrisma } = await import("@/server/qualiopi/essai/__tests__/_base-en-memoire");
  return { prisma: fauxPrisma(new Proxy({}, { get: (_c, k: string) => d.tables[k] })) };
});
vi.mock("bullmq", () => ({
  Queue: class {
    add = d.add;
    removeRepeatable = vi.fn();
    getRepeatableJobs = vi.fn().mockResolvedValue([]);
  },
}));
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => ({ host: "doublure" }),
  getBullConnectionOrThrow: () => ({ host: "doublure" }),
  isBullmqDisabled: () => false,
}));
vi.mock("@/server/email/outbox-service", () => ({
  resoudreMode: async () => "auto",
  garerPourValidation: vi.fn(),
}));
vi.mock("@/server/email/email-log", () => ({
  journaliserEnAttente: vi.fn(),
  marquerEchecMiseEnFile: vi.fn(),
}));
vi.mock("@/server/email/suppression", () => ({
  verdictAvantEnvoi: async () => ({ retenu: false }),
  signalerRetenue: vi.fn(),
}));
vi.mock("@/lib/email/templates", () => ({ sujetDuGabarit: () => "Sujet" }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn().mockResolvedValue("192.0.2.1") }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "empreinte" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/console" }));
vi.mock("@/server/visio/questionnaire-en-ligne/reponses", () => ({
  enregistrerReponsesEnLigne: vi.fn().mockResolvedValue({
    issue: "enregistre",
    clientId: "client",
    projetId: "70000000-0000-4000-8000-000000000001",
  }),
}));

import { envoyerReponsesAction } from "../[id]/[jeton]/actions";

const ID = "11111111-1111-4111-8111-111111111111";
const PROJET = "70000000-0000-4000-8000-000000000001";

beforeEach(() => {
  d.add.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  d.tables = {
    projet: [{ id: PROJET, titre: "Essai", client: { raisonSociale: "Fictive" } }],
    questionnaireCadrage: [
      { id: ID, projetId: PROJET, modele: "recueil_besoin_v1", contactDestinataireId: "c1" },
    ],
    trainingSession: [{ id: "s", projetId: PROJET, estTestInterne: true }],
    clientContact: [
      {
        id: "c1",
        clientId: "client",
        statut: "actif",
        adresses: [{ email: "alice@exemple.fr", nature: "pro", effaceLe: null }],
      },
    ],
  };
});

describe("réponses reçues sur le recueil d'un projet d'essai", () => {
  it("l'alerte interne est enfilée, l'accusé au client ne l'est pas", async () => {
    const fd = new FormData();
    fd.set("questionnaireId", ID);
    fd.set("jeton", "a".repeat(43));
    await expect(envoyerReponsesAction(fd)).rejects.toThrow("envoye=1");

    const enfiles = JSON.stringify(d.add.mock.calls);
    expect(enfiles).toContain("questionnaire-reponses-recues");
    expect(enfiles).not.toContain("questionnaire-cadrage-recu");
  });
});
