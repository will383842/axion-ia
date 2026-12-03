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

import { CHEVAUCHEMENT_MS, passerEnvoyesZoho, reinitialiserJournaux } from "../passage";

let etat: EtatBase;
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  process.env["ZOHO_ENVOYES_SYNC"] = "true";
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  reinitialiserJournaux();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("🔴 idempotence : une même clé de message Zoho n'est enregistrée qu'une fois", () => {
  it("deux passages sur les mêmes messages → UNE ligne, createMany avec skipDuplicates", async () => {
    etat.connus.submission.push(empreinte("camille@exemple.fr"));
    const { client } = clientDouble([message({ messageId: "1" })]);
    const a = await passerEnvoyesZoho({ client });
    const b = await passerEnvoyesZoho({ client });
    expect(a.enregistres).toBe(1);
    expect(b.enregistres).toBe(0);
    expect(etat.lignes).toHaveLength(1);
    const prisma = h.prisma as ReturnType<typeof creerPrisma>;
    for (const appel of prisma.emailZohoEnvoye.createMany.mock.calls) {
      expect(appel[0].skipDuplicates).toBe(true);
    }
  });

  it("le chevauchement de 2 h ne double rien : le curseur est relu moins 2 h", async () => {
    etat.connus.submission.push(empreinte("camille@exemple.fr"));
    const { client, listerMessagesEnvoyes } = clientDouble([message({ messageId: "1" })]);
    const t1 = new Date("2026-12-03T12:00:00Z");
    await passerEnvoyesZoho({ client, maintenant: t1 });
    await passerEnvoyesZoho({ client, maintenant: new Date(t1.getTime() + 15 * 60_000) });
    const depuis2 = (listerMessagesEnvoyes.mock.calls[1] as unknown as [Date])[0];
    expect(depuis2.getTime()).toBe(t1.getTime() - CHEVAUCHEMENT_MS);
    expect(etat.lignes).toHaveLength(1);
  });

  it("deux destinataires connus d'un même message : une ligne chacun, pas plus", async () => {
    etat.connus.submission.push(empreinte("a@exemple.fr"), empreinte("b@exemple.fr"));
    const { client } = clientDouble([
      message({ messageId: "1", toAddress: "a@exemple.fr", ccAddress: "b@exemple.fr" }),
    ]);
    await passerEnvoyesZoho({ client });
    await passerEnvoyesZoho({ client });
    expect(etat.lignes.map((l) => l["champ"]).sort()).toEqual(["cc", "to"]);
  });
});
