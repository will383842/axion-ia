import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clientDouble,
  creerPrisma,
  empreinte,
  etatVierge,
  message,
  type EtatBase,
} from "./doublures";

const h = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

import { passerEnvoyesZoho, reinitialiserJournaux } from "../passage";

let etat: EtatBase;
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
  process.env["ZOHO_ENVOYES_SYNC"] = "true";
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  reinitialiserJournaux();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("🔴 filtre du répondeur automatique", () => {
  it("un message marqué `Auto-Submitted` est ignoré", async () => {
    const { client } = clientDouble([message({ messageId: "1" })], {
      "auto-submitted": ["auto-replied"],
    });
    const r = await passerEnvoyesZoho({ client });
    expect(r.enregistres).toBe(0);
    expect(etat.lignes).toEqual([]);
  });

  it("un objet de réponse automatique est ignoré, même sans en-tête lisible", async () => {
    const { client, lireEntetes } = clientDouble([
      message({ messageId: "1", subject: "Réponse automatique : absent" }),
    ]);
    lireEntetes.mockRejectedValue(new Error("illisible"));
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toEqual([]);
  });

  it("échec de lecture des en-têtes : le message humain est quand même enregistré, sans Message-ID", async () => {
    const { client, lireEntetes } = clientDouble([message({ messageId: "1" })]);
    lireEntetes.mockRejectedValue(new Error("illisible"));
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toHaveLength(1);
    expect(etat.lignes[0]!["internetMessageId"]).toBeNull();
  });
});

describe("doublon avec un envoi du site", () => {
  it("`Message-ID` déjà dans EmailManuel → ignoré", async () => {
    etat.emailManuelIds.push("<m1@axion>");
    const { client } = clientDouble([message({ messageId: "1" })], {
      "message-id": ["<m1@axion>"],
    });
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toEqual([]);
  });

  it("`Message-ID` déjà dans EmailLog.providerMessageId → ignoré", async () => {
    etat.emailLogIds.push("<l1@axion>");
    const { client } = clientDouble([message({ messageId: "1" })], {
      "message-id": ["<l1@axion>"],
    });
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toEqual([]);
  });

  it("`Message-ID` inconnu du site → enregistré avec son Message-ID", async () => {
    const { client } = clientDouble([message({ messageId: "1" })], {
      "message-id": ["<neuf@zoho>"],
    });
    await passerEnvoyesZoho({ client });
    expect(etat.lignes[0]!["internetMessageId"]).toBe("<neuf@zoho>");
  });
});
