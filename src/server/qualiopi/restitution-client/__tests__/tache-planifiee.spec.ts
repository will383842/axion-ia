// @vitest-environment node
/** La publication est branchée au répartiteur et au calendrier ; sa trace ne porte que des compteurs. */
import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ publier: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/qualiopi/restitution-client/publier", () => ({ publierRestitutions: d.publier }));
// Chargement du worker sans BullMQ, sans `next-auth` ni requête HTTP.
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/server/queue/connection", () => ({ getBullConnectionOrThrow: vi.fn() }));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("bullmq", () => ({ Worker: vi.fn() }));

import { formationCronsHandler } from "@/server/queue/workers/qualiopi-formation-crons-worker";

const TYPE = "formation-crons.restitutions-client";
const jouer = () => formationCronsHandler({ type: TYPE, tick: "2027-04-01T09:30:00Z" });
const fait = { etat: "fait", publiees: 2, enAttente: 3, perimetresRefuses: 0, erreurs: 0 };

describe("restitutions de l'espace client : tâche planifiée", () => {
  const traces: string[] = [];
  beforeEach(() => {
    traces.length = 0;
    d.publier.mockReset().mockResolvedValue(fait);
    for (const niveau of ["log", "error"] as const) {
      vi.spyOn(console, niveau).mockImplementation((...a) => {
        traces.push([niveau, ...a].join(" "));
      });
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("est inscrite au calendrier, chaque jour à 09:30 UTC, après les attestations", () => {
    const source = readFileSync(path.join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(source.replace(/\s+/g, " ")).toContain(
      `type: "${TYPE}", pattern: "30 9 * * *", jobId: "formation-crons-restitutions-client-cron"`,
    );
  });

  it("publie, et ne trace que des compteurs", async () => {
    await jouer();
    expect(d.publier).toHaveBeenCalledTimes(1);
    expect(traces).toEqual([
      "log [formation-crons] restitutions-client: 2 session(s) publiée(s), 3 en attente dont 0 périmètre(s) refusé(s), 0 erreur(s)",
    ]);
  });

  it.each([{ perimetresRefuses: 1 }, { erreurs: 1 }])("%o : tracé en erreur", async (plus) => {
    d.publier.mockResolvedValue({ ...fait, ...plus });
    await jouer();
    expect(traces[0]).toMatch(/^error /);
  });

  it("éteint : aucune trace ; table absente : une ligne, sans erreur", async () => {
    d.publier.mockResolvedValue({ ...fait, etat: "eteint" });
    await jouer();
    expect(traces).toEqual([]);
    d.publier.mockResolvedValue({ ...fait, etat: "table_absente" });
    await jouer();
    expect(traces).toEqual([
      "log [formation-crons] restitutions-client: table absente, passage suivant",
    ]);
  });

  it("une panne ne lève pas, et son message (qui peut citer des valeurs) n'est pas tracé", async () => {
    d.publier.mockRejectedValue(new TypeError("Camille Dupré, camille@exemple.invalid"));
    await expect(jouer()).resolves.toBeUndefined();
    expect(traces).toEqual(["error [formation-crons] restitutions-client: erreur: TypeError"]);
  });

  it("base factice du build : rien n'est lancé", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    await jouer();
    expect(d.publier).not.toHaveBeenCalled();
  });
});
