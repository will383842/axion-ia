import { beforeEach, describe, expect, it, vi } from "vitest";

import { clientDouble, creerPrisma, etatVierge, type EtatBase } from "./doublures";

const h = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

import {
  CHEVAUCHEMENT_MS,
  RATTRAPAGE_INITIAL_MS,
  passerEnvoyesZoho,
  reinitialiserJournaux,
} from "../passage";

let etat: EtatBase;
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  process.env["ZOHO_ENVOYES_SYNC"] = "true";
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  reinitialiserJournaux();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("rattrapage et curseur", () => {
  const maintenant = new Date("2026-12-04T09:00:00Z");

  it("sans curseur : maintenant − 30 jours", async () => {
    expect(RATTRAPAGE_INITIAL_MS).toBe(30 * 24 * 3600 * 1000);
    const { client, listerMessagesEnvoyes } = clientDouble([]);
    await passerEnvoyesZoho({ client, maintenant });
    const depuis = (listerMessagesEnvoyes.mock.calls[0] as unknown as [Date])[0];
    expect(depuis.getTime()).toBe(maintenant.getTime() - RATTRAPAGE_INITIAL_MS);
  });

  it("avec curseur : curseur − 2 h", async () => {
    const curseur = new Date("2026-12-04T08:00:00Z");
    etat.curseur = { depuis: curseur.toISOString() };
    const { client, listerMessagesEnvoyes } = clientDouble([]);
    await passerEnvoyesZoho({ client, maintenant });
    const depuis = (listerMessagesEnvoyes.mock.calls[0] as unknown as [Date])[0];
    expect(depuis.getTime()).toBe(curseur.getTime() - CHEVAUCHEMENT_MS);
  });

  it("le curseur n'avance PAS si l'écriture échoue", async () => {
    const { client } = clientDouble([]);
    const prisma = h.prisma as ReturnType<typeof creerPrisma>;
    // Un message gardé dont l'écriture échoue → erreur → curseur intact.
    const { empreinte, message } = await import("./doublures");
    etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
    const c = clientDouble([message({ messageId: "1" })]);
    prisma.emailZohoEnvoye.createMany.mockRejectedValue(new Error("base coupée"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await passerEnvoyesZoho({ client: c.client, maintenant });
    expect(r.erreurs).toBe(1);
    expect(etat.curseur).toBeNull();
    void client;
  });

  it("plafond de pages atteint : on enregistre, on le dit, le curseur RESTE", async () => {
    const ancien = { depuis: "2026-12-04T08:00:00.000Z" };
    etat.curseur = ancien;
    const { client } = clientDouble([], {}, { complet: false });
    const r = await passerEnvoyesZoho({ client, maintenant });
    expect(r.tronque).toBe(true);
    expect(etat.curseur).toEqual(ancien);
  });

  it("plafond de pages atteint sans curseur : aucun curseur n'est posé", async () => {
    const { client } = clientDouble([], {}, { complet: false });
    await passerEnvoyesZoho({ client, maintenant });
    expect(etat.curseur).toBeNull();
  });
});
