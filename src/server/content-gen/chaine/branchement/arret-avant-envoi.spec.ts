/** Délai maximal dépassé : pas de réservation, ou réservation rendue si rien n'est parti. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("../../providers/anthropic-credit-alert", () => ({ alerterCleAnthropic: vi.fn() }));

import { contexteJob } from "@/server/queue/lib/signal-job";
import { verifierAffirmationsAvecClaude } from "../../clients/claude-search";
import { __simulerNouveauProcessusCles } from "../../providers/anthropic";
import { creerAppelModeleChaine } from "./appel-modele-io";
import { MODELES_ROLES } from "../roles/commun";
import { constituerDossierPreuves } from "../../fact-check/verificateur-deux-phases";

const ENV = { ...process.env };
let controller: AbortController;
const envoi = vi.fn<(...a: unknown[]) => Promise<Response>>();
const executer = <T>(travail: () => Promise<T>) =>
  contexteJob.run({ jobId: "j", controller, delaiMs: 1 }, travail);
const reserver = vi.fn(async () => ({
  model: "m",
  coutReserveUsd: 1,
  reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
}));
const solder = vi.fn(async () => undefined);
const deps = { reserver: reserver as never, solder };
const ARRET = { name: "JobAnnuleError" };

const voies: Array<[string, () => Promise<unknown>]> = [
  [
    "fact-check",
    () =>
      verifierAffirmationsAvecClaude(
        { jobId: "j", contentType: "blog_article", affirmations: ["a"] },
        deps,
      ),
  ],
  [
    "dossier de preuves",
    () => constituerDossierPreuves({ jobId: "j", contentType: "blog_article", sujet: "s" }, deps),
  ],
  [
    "rôle de la chaîne",
    () =>
      creerAppelModeleChaine("j", "blog_article", {
        ...deps,
        env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" },
      })({
        role: "redacteur",
        modele: MODELES_ROLES.redacteur,
        system: "s",
        user: "u",
        maxTokens: 100,
      }),
  ],
];

beforeEach(() => {
  __simulerNouveauProcessusCles();
  controller = new AbortController();
  vi.clearAllMocks();
  envoi.mockReset();
  vi.stubGlobal("fetch", envoi);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  process.env["ANTHROPIC_API_KEY"] = "sk-test-1";
  process.env["ANTHROPIC_API_KEY_2"] = "sk-test-2";
  delete process.env["ANTHROPIC_API_KEY_3"];
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env = { ...ENV };
});

describe.each(voies)("%s après le délai", (_nom, lancer) => {
  it("déjà arrêtée : rien n'est réservé", async () => {
    controller.abort();
    await expect(executer(lancer)).rejects.toMatchObject(ARRET);
    expect(reserver).not.toHaveBeenCalled();
  });

  it("arrêt pendant la réservation : rien n'est envoyé, réservation soldée à 0", async () => {
    reserver.mockImplementationOnce(async () => {
      controller.abort();
      return {
        model: "m",
        coutReserveUsd: 1,
        reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
      };
    });
    await expect(executer(lancer)).rejects.toMatchObject(ARRET);
    expect(envoi).not.toHaveBeenCalled();
    expect(solder).toHaveBeenCalledWith("L1", 0, { input: 0, output: 0 });
  });

  it("un envoi parti puis l'arrêt : aucun autre envoi, réservation gardée", async () => {
    envoi.mockImplementation(async () => {
      controller.abort();
      return new Response("{}", { status: 401 });
    });
    await expect(executer(lancer)).rejects.toMatchObject(ARRET);
    expect(envoi).toHaveBeenCalledTimes(1);
    expect(solder).not.toHaveBeenCalled();
  });
});

describe("rôle de la chaîne : réessai après un 429", () => {
  it("arrêt pendant l'attente : la réservation n'est pas rendue", async () => {
    envoi.mockResolvedValue(new Response("{}", { status: 429 }));
    const appel = creerAppelModeleChaine("j", "blog_article", {
      ...deps,
      env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" },
      attendre: async () => controller.abort(),
    });
    await expect(
      executer(() =>
        appel({
          role: "redacteur",
          modele: MODELES_ROLES.redacteur,
          system: "s",
          user: "u",
          maxTokens: 100,
        }),
      ),
    ).rejects.toMatchObject(ARRET);
    expect(solder).not.toHaveBeenCalled();
  });
});
