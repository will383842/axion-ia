// O12 : le branchement du worker. Une alerte grave part par le canal existant, une seule fois par clé.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AlerteEmailsGsc } from "@/server/seo-pilotage/emails-gsc";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("bullmq", () => ({ Worker: class {} }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("@/server/seo-pilotage/interrupteur", async (orig) => ({
  ...(await orig<typeof import("@/server/seo-pilotage/interrupteur")>()),
  lireModePilotage: async () => "observation",
}));
const notify = vi.fn();
vi.mock("@/server/notifications", () => ({ notify }));
const envoyees = new Set<string>();
vi.mock("@/server/notifications/alerte-unique", () => ({
  alerterUneFois: async (categorie: string, cle: string, envoyer: () => Promise<boolean>) => {
    if (envoyees.has(`${categorie}:${cle}`)) return true;
    const parti = await envoyer();
    if (parti) envoyees.add(`${categorie}:${cle}`);
    return parti;
  },
}));
const tacheEmailsGsc = vi.fn();
vi.mock("@/server/seo-pilotage/emails-gsc", () => ({ tacheEmailsGsc }));

const { runSeoPilotageJob } = await import("../seo-pilotage-worker");
const lancer = () => runSeoPilotageJob({ data: { tache: "emails-gsc" } } as never);
const alerte: AlerteEmailsGsc = { cle: "k", titre: "t", quoi: "q", action: "a", grave: true };
let resultats: boolean[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  envoyees.clear();
  resultats = [];
  process.env.CONTENT_PILOTAGE_SEO = "true";
  process.env.DATABASE_URL = "postgresql://u:p@db:5432/x";
  notify.mockResolvedValue({ channels: { telegram: "sent" } });
});
const avec = (a: AlerteEmailsGsc) =>
  tacheEmailsGsc.mockImplementation(
    async (d: { alerter: (x: AlerteEmailsGsc) => Promise<boolean> }) => {
      resultats.push(await d.alerter(a));
      return {
        issue: "fait",
        lus: 1,
        authentiques: 1,
        nonProuves: 0,
        illisibles: 0,
        alertes: 1,
        nonReconnus: 0,
        enAttente: 0,
      };
    },
  );

describe("worker : emails-gsc", () => {
  it("message grave : catégorie SEO_ALERTE_GRAVE, une seule fois pour deux passages", async () => {
    avec(alerte);
    expect(await lancer()).toEqual({ issue: "fait", tache: "emails-gsc" });
    await lancer();
    expect(resultats).toEqual([true, true]);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith({
      category: "SEO_ALERTE_GRAVE",
      payload: { cle: "k", titre: "t", quoi: "q", action: "a" },
      sync: true,
    });
  });

  it("Telegram en échec : l'alerte n'est pas dite partie", async () => {
    notify.mockResolvedValue({ channels: { telegram: "failed" } });
    avec(alerte);
    await lancer();
    expect(resultats).toEqual([false]);
  });

  it("avis technique : jamais en alerte grave", async () => {
    avec({ ...alerte, grave: false });
    await lancer();
    expect(notify.mock.calls[0]![0]).toMatchObject({
      category: "MONITORING_ALERT",
      payload: { kind: "seo_emails_gsc" },
    });
  });
});
