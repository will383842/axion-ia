import { beforeEach, describe, expect, it, vi } from "vitest";

const { createMock, upsertMock, updateManyMock, countMock, executeRawMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  countMock: vi.fn(),
  executeRawMock: vi.fn(),
  upsertMock: vi.fn(),
  updateManyMock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { create: createMock, count: countMock, findMany: vi.fn() },
    $executeRaw: executeRawMock,
    contentGenConfig: { upsert: upsertMock, updateMany: updateManyMock },
    articleTranslation: { findMany: vi.fn() },
  },
}));

import { motifAttenteBudget } from "../../queue/budget-article";
import { creerPortsPlan365, prendreVerrouJourPlan365 } from "../plan-365-io";
import { ErreurSujetIsole } from "../erreur-sujet";
import type { SujetPlan365 } from "../types";

const S: SujetPlan365 = {
  n: 1,
  jourCible: "2026-12-01",
  id: "E01",
  question: "Question de test ?",
  motCle: "mot clé",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
};

beforeEach(() => {
  createMock.mockReset();
  upsertMock.mockReset();
  updateManyMock.mockReset();
  countMock.mockReset();
  executeRawMock.mockReset();
});

describe("plan365 io", () => {
  it("écrit la clé exacte plan365:v1:<id> et enfile avec jobId gen-<id du job>", async () => {
    createMock.mockResolvedValue({ id: "job42" });
    const add = vi.fn().mockResolvedValue(undefined);
    const ports = creerPortsPlan365({ add } as never);
    expect(await ports.enfiler(S)).toBe("enfile");
    const data = createMock.mock.calls[0]![0].data;
    expect(data.idempotencyKey).toBe("plan365:v1:E01");
    expect(data.status).toBe("queued");
    expect(data.contentType).toBe("blog_from_title");
    expect(add).toHaveBeenCalledWith(
      "generate",
      expect.objectContaining({ contentGenJobId: "job42" }),
      {
        jobId: "gen-job42",
      },
    );
  });

  it("P2002 → deja_present, rien dans la file", async () => {
    createMock.mockRejectedValue({ code: "P2002" });
    const add = vi.fn();
    const ports = creerPortsPlan365({ add } as never);
    expect(await ports.enfiler(S)).toBe("deja_present");
    expect(add).not.toHaveBeenCalled();
  });

  it("une autre erreur Prisma remonte", async () => {
    createMock.mockRejectedValue(new Error("db"));
    await expect(creerPortsPlan365({ add: vi.fn() } as never).enfiler(S)).rejects.toThrow("db");
  });

  it("C20 : création en échec = erreur du seul sujet ; panne de la file = erreur du tick", async () => {
    createMock.mockRejectedValueOnce(new Error("db"));
    await expect(creerPortsPlan365({ add: vi.fn() } as never).enfiler(S)).rejects.toBeInstanceOf(
      ErreurSujetIsole,
    );
    createMock.mockResolvedValueOnce({ id: "job43" });
    const add = vi.fn().mockRejectedValue(new Error("redis"));
    const err = await creerPortsPlan365({ add } as never)
      .enfiler(S)
      .catch((e: unknown) => e);
    expect((err as Error).message).toBe("redis");
    expect(err).not.toBeInstanceOf(ErreurSujetIsole);
  });

  it("file indisponible → lève, aucune ligne écrite", async () => {
    await expect(creerPortsPlan365(null).enfiler(S)).rejects.toThrow();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("ecarter écrit un job cancelled sans toucher la file", async () => {
    createMock.mockResolvedValue({ id: "x" });
    const add = vi.fn();
    await creerPortsPlan365({ add } as never).ecarter(S, { code: "doublon_publie", detail: "d" });
    const data = createMock.mock.calls[0]![0].data;
    expect(data.status).toBe("cancelled");
    expect(data.idempotencyKey).toBe("plan365:v1:E01");
    expect(data.errorMessage).toBe("plan365_doublon_publie: d");
    expect(add).not.toHaveBeenCalled();
  });

  it("verrou : compare-and-set SQL, false si le jour a déjà 5 places prises", async () => {
    upsertMock.mockResolvedValue({});
    executeRawMock.mockResolvedValue(0);
    expect(await prendreVerrouJourPlan365("2026-12-01")).toBe(false);
    executeRawMock.mockResolvedValue(1);
    expect(await prendreVerrouJourPlan365("2026-12-01")).toBe(true);
    const [strings, ...valeurs] = executeRawMock.mock.calls[0]!;
    expect(valeurs).toEqual(["2026-12-01", "2026-12-01", "plan365_dernier_jour", "2026-12-01", 5]);
    // Compteur atomique : une seule instruction, plafonnée au maximum du jour.
    expect((strings as string[]).join("?")).toContain("< ");
    // D3 : IS DISTINCT FROM prend aussi une valeur sans clé `jour` ({}), contrairement à NOT … equals.
    expect((strings as string[]).join("?")).toContain("IS DISTINCT FROM");
    expect(updateManyMock).not.toHaveBeenCalled();
  });

  it("D4 : P2002 sur l'upsert (course au premier allumage) → on continue vers le verrou", async () => {
    upsertMock.mockRejectedValue({ code: "P2002" });
    executeRawMock.mockResolvedValue(1);
    expect(await prendreVerrouJourPlan365("2026-12-01")).toBe(true);
  });

  it("D4 : une autre erreur de l'upsert remonte", async () => {
    upsertMock.mockRejectedValue(new Error("db"));
    await expect(prendreVerrouJourPlan365("2026-12-01")).rejects.toThrow("db");
    expect(executeRawMock).not.toHaveBeenCalled();
  });

  it("la file de relecture du plan ne compte que les jobs du plan", async () => {
    countMock.mockResolvedValue(0);
    await creerPortsPlan365(null).compterEnAttenteRelecture();
    const w = countMock.mock.calls[0]![0].where;
    expect(w.status).toBe("needs_review");
    expect(w.idempotencyKey).toEqual({ startsWith: "plan365:v1:" });
    // L2 : fenêtre de 7 jours, un refus ancien ne gèle plus le plan
    const age = Date.now() - (w.createdAt.gte as Date).getTime();
    expect(age).toBeGreaterThan(6.9 * 86_400_000);
    expect(age).toBeLessThan(7.1 * 86_400_000);
    countMock.mockClear();
    await creerPortsPlan365(null).compterFileRelectureTotale();
    expect(countMock.mock.calls[0]![0].where).toMatchObject({ status: "needs_review" });
  });

  it.each(["compterEnAttenteRelecture", "compterFileRelectureTotale"] as const)(
    "%s : un article en attente de budget SANS texte n'est pas compté",
    async (port) => {
      countMock.mockResolvedValue(0);
      await creerPortsPlan365(null)[port]();
      const filtre = countMock.mock.calls[0]![0].where.OR;
      // Lecture du filtre Prisma : motif absent, ou motif qui ne commence pas par le préfixe exclu.
      const compte = (errorMessage: string | null): boolean =>
        !filtre ||
        errorMessage === null ||
        !errorMessage.startsWith(filtre[1].NOT.errorMessage.startsWith);
      expect(filtre?.[0]).toEqual({ errorMessage: null });
      expect(compte(motifAttenteBudget(false, "détail"))).toBe(false);
      expect(compte(motifAttenteBudget(true, "détail"))).toBe(true);
      expect(compte("autre motif")).toBe(true);
      expect(compte(null)).toBe(true);
    },
  );

  it("D6 : le comptage du jour exclut les jobs cancelled", async () => {
    countMock.mockResolvedValue(0);
    const debut = new Date("2026-12-01T23:00:00Z");
    await creerPortsPlan365(null).compterPlanCreesDepuis(debut);
    expect(countMock.mock.calls[0]![0].where).toEqual({
      idempotencyKey: { startsWith: "plan365:v1:" },
      createdAt: { gte: debut },
      status: { not: "cancelled" },
    });
  });
});
