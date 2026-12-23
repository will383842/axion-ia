import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));
vi.mock("bullmq", () => ({ Worker: vi.fn() }));

const { executerSimilarite } = vi.hoisted(() => ({
  executerSimilarite: vi.fn().mockResolvedValue("terminee"),
}));
vi.mock("@/server/content-gen/pages-collaborateurs/similarite", () => ({ executerSimilarite }));

const { executerExamen } = vi.hoisted(() => ({
  executerExamen: vi.fn().mockResolvedValue("terminee"),
}));
vi.mock("@/server/content-gen/pages-collaborateurs/examen/examiner", () => ({ executerExamen }));

const { executerTacheAgent } = vi.hoisted(() => ({
  executerTacheAgent: vi.fn().mockResolvedValue("eteinte"),
}));
vi.mock("@/server/content-gen/pages-collaborateurs/taches-agents", () => ({ executerTacheAgent }));

const { traiterFicheDepartement } = vi.hoisted(() => ({
  traiterFicheDepartement: vi.fn().mockResolvedValue("eteint"),
}));
vi.mock("@/server/equipe/fiche-departement/traiter", () => ({ traiterFicheDepartement }));

import { processJob } from "../content-pages-collaborateurs-worker";

afterEach(() => vi.restoreAllMocks());

describe("worker de la file equipe-textes", () => {
  it("tâche inconnue : journalisée et ignorée, sans exception", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      processJob({ data: { tache: "similarite-future", ameliorationId: "a1" } } as Parameters<
        typeof processJob
      >[0]),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith("[pages-collaborateurs-worker] tâche inconnue ignorée");
  });

  it("tâche similarite : aiguillée vers executerSimilarite", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await processJob({ data: { tache: "similarite", ameliorationId: "s1" } } as Parameters<
      typeof processJob
    >[0]);
    expect(executerSimilarite).toHaveBeenCalledWith("s1");
  });

  it("tâches examiner et reprendre : reconnues et aiguillées vers l'examen", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await processJob({
      data: { tache: "examiner", ameliorationId: "e1", examenId: "e1" },
    } as Parameters<typeof processJob>[0]);
    expect(executerExamen).toHaveBeenCalledWith("e1");
    await processJob({ data: { tache: "reprendre", ameliorationId: "e2" } } as Parameters<
      typeof processJob
    >[0]);
    expect(executerExamen).toHaveBeenCalledWith("e2");
  });

  it("une tâche inconnue reste ignorée même après l'ajout de l'examen", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    executerExamen.mockClear();
    await processJob({ data: { tache: "examiner-future", ameliorationId: "x" } } as Parameters<
      typeof processJob
    >[0]);
    expect(executerExamen).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("[pages-collaborateurs-worker] tâche inconnue ignorée");
  });

  it("tâches chef et analyse_locale : reconnues, aiguillées, jamais « inconnues »", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await processJob({ data: { tache: "chef", ameliorationId: "c1" } } as Parameters<
      typeof processJob
    >[0]);
    await processJob({ data: { tache: "analyse_locale", ameliorationId: "l1" } } as Parameters<
      typeof processJob
    >[0]);
    expect(executerTacheAgent).toHaveBeenCalledWith("chef", "c1");
    expect(executerTacheAgent).toHaveBeenCalledWith("analyse_locale", "l1");
    expect(warn).not.toHaveBeenCalledWith("[pages-collaborateurs-worker] tâche inconnue ignorée");
  });

  it("tâche fiche_departement : aiguillée avec le seul code, sans ameliorationId", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await processJob({
      data: { tache: "fiche_departement", codeDepartement: "38" },
    } as Parameters<typeof processJob>[0]);
    expect(traiterFicheDepartement).toHaveBeenCalledWith("38");
    expect(executerSimilarite).not.toHaveBeenCalled();
  });
});
