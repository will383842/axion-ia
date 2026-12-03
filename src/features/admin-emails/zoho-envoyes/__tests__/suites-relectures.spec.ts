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

import { dejaJournalise, passerEnvoyesZoho, reinitialiserJournaux } from "../passage";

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

describe("expéditeur illisible", () => {
  it("n'enregistre jamais le texte brut de Zoho", async () => {
    const { client } = clientDouble([
      message({ messageId: "1", fromAddress: "Texte brut sans adresse" }),
    ]);
    await passerEnvoyesZoho({ client });
    expect(etat.lignes).toHaveLength(1);
    expect(JSON.stringify(etat.lignes[0]!["expediteur"])).not.toContain("brut");
  });
});

describe("couples déjà en base", () => {
  it("n'en relit pas les en-têtes (une seule requête de rapprochement)", async () => {
    const { client, lireEntetes } = clientDouble([message({ messageId: "1" })]);
    await passerEnvoyesZoho({ client });
    expect(lireEntetes).toHaveBeenCalledTimes(1);
    const prisma = h.prisma as ReturnType<typeof creerPrisma>;
    await passerEnvoyesZoho({ client });
    expect(lireEntetes).toHaveBeenCalledTimes(1); // pas relu au 2e passage
    expect(prisma.emailZohoEnvoye.findMany).toHaveBeenCalledTimes(2);
    expect(etat.lignes).toHaveLength(1);
  });
});

describe("Message-ID : même format des deux côtés", () => {
  it("avec ou sans chevrons, le journal du site est reconnu", async () => {
    etat.emailLogIds.push("<l1@axion>");
    etat.emailManuelIds.push("m1@axion");
    expect(await dejaJournalise("l1@axion")).toBe(true);
    expect(await dejaJournalise("<l1@axion>")).toBe(true);
    expect(await dejaJournalise(" <m1@axion> ")).toBe(true);
    expect(await dejaJournalise("m1@axion")).toBe(true);
    expect(await dejaJournalise("<inconnu@axion>")).toBe(false);
    expect(await dejaJournalise("<>")).toBe(false);
  });
});
