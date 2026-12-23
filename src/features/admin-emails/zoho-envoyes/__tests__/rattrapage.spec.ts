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

  it("🔴 fenêtre de 2 500 messages sur 2 passages : aucun perdu, aucun doublon, curseur avancé, alerte neutre", async () => {
    const { captureWorkerError } = await import("@/server/queue/lib/sentry-worker");
    vi.mocked(captureWorkerError).mockClear();
    const { empreinte, message } = await import("./doublures");
    etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
    const t0 = new Date("2026-12-01T00:00:00Z").getTime();
    const tous = Array.from({ length: 2500 }, (_, i) =>
      message({ messageId: `m${i}`, receivedAt: new Date(t0 + i * 60_000) }),
    );
    // Doublure fidèle au client : du plus ancien au plus récent, ≥ depuis, 2 000 au plus.
    const { client } = clientDouble([]);
    (client as { listerMessagesEnvoyes: unknown }).listerMessagesEnvoyes = vi.fn(
      async (depuis: Date) => {
        const f = tous.filter((m) => m.receivedAt.getTime() >= depuis.getTime());
        return { messages: f.slice(0, 2000), complet: f.length <= 2000 };
      },
    );
    const maintenant = new Date(t0 + 2500 * 60_000);
    etat.curseur = { depuis: new Date(t0 + CHEVAUCHEMENT_MS).toISOString() }; // depuis = t0
    const r1 = await passerEnvoyesZoho({ client, maintenant });
    expect(r1.tronque).toBe(true);
    expect(etat.lignes).toHaveLength(2000);
    expect(etat.curseur).not.toBeNull();
    expect(Date.parse(etat.curseur!.depuis) - CHEVAUCHEMENT_MS).toBeGreaterThanOrEqual(
      t0 + 1999 * 60_000,
    );
    expect(captureWorkerError).toHaveBeenCalled();
    const r2 = await passerEnvoyesZoho({ client, maintenant });
    expect(r2.tronque).toBeUndefined();
    const ids = etat.lignes.map((l) => l["zohoMessageId"] as string);
    expect(ids).toHaveLength(2500);
    expect(new Set(ids).size).toBe(2500);
    // L'alerte ne porte aucune adresse.
    for (const appel of vi.mocked(captureWorkerError).mock.calls) {
      expect(JSON.stringify(appel)).not.toContain("camille");
    }
  });
});
