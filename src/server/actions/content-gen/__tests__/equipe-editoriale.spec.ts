import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const reviewFindUnique = vi.fn();
const reviewFindMany = vi.fn();
const activityCount = vi.fn();
const approveMock = vi.fn();
const requestEditsMock = vi.fn(async (..._a: unknown[]) => ({ ok: true }));
const logMock = vi.fn();
const persistMock = vi.fn();

vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({ allowed: true, count: 1 }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewQueue: {
      findUnique: (a: unknown) => reviewFindUnique(a),
      findMany: (a: unknown) => reviewFindMany(a),
    },
    activityLog: { count: (a: unknown) => activityCount(a) },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  persistContentGenConfig: (...a: unknown[]) => persistMock(...a),
  readContentGenConfigDirect: async (_k: string, d: unknown) => d,
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (a: unknown) => logMock(a),
}));
vi.mock("../review", () => ({
  approveReview: (...a: unknown[]) => approveMock(...a),
  requestEdits: (...a: unknown[]) => requestEditsMock(...a),
}));

import {
  definirMarcheEquipe,
  definirQuotasEquipe,
  getPilotageEquipe,
  publierArticleEquipe,
  renvoyerArticleEquipe,
} from "../equipe-editoriale";

const admin = () =>
  authMock.mockResolvedValue({ user: { id: "u1", email: "a@x.fr", role: "admin" } });
const aRelire = {
  status: "pending",
  jobId: "j1",
  job: { outputJsonRaw: { equipe: { issue: "a_relire" } } },
};

beforeEach(() => {
  vi.clearAllMocks();
  admin();
  reviewFindMany.mockResolvedValue([]);
  reviewFindUnique.mockResolvedValue(aRelire);
  activityCount.mockResolvedValue(0);
  approveMock.mockResolvedValue({ ok: true });
});

describe("accès réservé à l'administration", () => {
  it("non-admin refusé sur toutes les actions", async () => {
    authMock.mockResolvedValue({ user: { id: "u2", email: "l@x.fr", role: "reader" } });
    await expect(getPilotageEquipe()).rejects.toThrow("forbidden");
    await expect(definirMarcheEquipe(true)).rejects.toThrow("forbidden");
    await expect(definirQuotasEquipe({ articlesMaxJour: 1, majMaxJour: 1 })).rejects.toThrow(
      "forbidden",
    );
    await expect(publierArticleEquipe("r1")).rejects.toThrow("forbidden");
    await expect(renvoyerArticleEquipe("r1")).rejects.toThrow("forbidden");
    expect(approveMock).not.toHaveBeenCalled();
    expect(persistMock).not.toHaveBeenCalled();
  });
  it("non connecté refusé", async () => {
    authMock.mockResolvedValue(null);
    await expect(getPilotageEquipe()).rejects.toThrow("unauthorized");
  });
});

describe("quotas", () => {
  it("hors bornes : rien n'est écrit", async () => {
    await expect(definirQuotasEquipe({ articlesMaxJour: 11, majMaxJour: 1 })).rejects.toThrow();
    await expect(definirQuotasEquipe({ articlesMaxJour: 1, majMaxJour: 6 })).rejects.toThrow();
    expect(persistMock).not.toHaveBeenCalled();
  });
  it("dans les bornes : écrit sous les clés existantes et tracé", async () => {
    await definirQuotasEquipe({ articlesMaxJour: 10, majMaxJour: 5 });
    const cles = persistMock.mock.calls.map((c) => [c[0], c[1]]);
    expect(cles).toEqual([
      ["equipe_articles_max_jour", 10],
      ["equipe_maj_max_jour", 5],
    ]);
    expect(logMock).toHaveBeenCalledTimes(1);
  });
});

describe("marche / arrêt", () => {
  it("écrit equipe_marche et trace qui", async () => {
    await definirMarcheEquipe(false);
    expect(persistMock.mock.calls[0]![0]).toBe("equipe_marche");
    expect(persistMock.mock.calls[0]![1]).toMatchObject({ marche: false, par: "a@x.fr" });
    expect(logMock.mock.calls[0]![0]).toMatchObject({ action: "content-gen.equipe.marche" });
  });
});

describe("marche / arrêt réservé aux administrateurs", () => {
  const editeur = () =>
    authMock.mockResolvedValue({ user: { id: "u3", email: "e@x.fr", role: "editor" } });

  it.each([true, false])("éditeur refusé (marche : %s), rien n'est écrit ni tracé", async (m) => {
    editeur();
    expect(await definirMarcheEquipe(m)).toEqual({
      ok: false,
      message: "Réservé aux administrateurs.",
    });
    expect(persistMock).not.toHaveBeenCalled();
    expect(logMock).not.toHaveBeenCalled();
  });

  it.each(["admin", "super_admin"])("%s : permis", async (role) => {
    authMock.mockResolvedValue({ user: { id: "u1", email: "a@x.fr", role } });
    expect(await definirMarcheEquipe(true)).toEqual({ ok: true });
    expect(persistMock).toHaveBeenCalledTimes(1);
  });

  it("l'éditeur garde les autres actions : état, quotas, publier, renvoyer", async () => {
    editeur();
    expect((await getPilotageEquipe()).etat).toBeDefined();
    await definirQuotasEquipe({ articlesMaxJour: 1, majMaxJour: 1 });
    expect(persistMock).toHaveBeenCalledTimes(2);
    expect(await publierArticleEquipe("r1")).toEqual({ ok: true });
    expect(await renvoyerArticleEquipe("r1")).toEqual({ ok: true });
  });
});

describe("Publier", () => {
  it("réutilise approveReview (chemin existant) et trace l'action", async () => {
    await publierArticleEquipe("r1");
    expect(approveMock).toHaveBeenCalledWith("r1", expect.any(String));
    expect(logMock.mock.calls[0]![0]).toMatchObject({
      action: "content-gen.equipe.publier",
      session: { userId: "u1", email: "a@x.fr" },
    });
  });
  it("approveReview refuse (note sous le seuil) : message renvoyé, aucune trace « publié »", async () => {
    approveMock.mockResolvedValueOnce({ ok: false, message: "Note sous le seuil" });
    expect(await publierArticleEquipe("r1")).toEqual({ ok: false, message: "Note sous le seuil" });
    expect(logMock).not.toHaveBeenCalled();
  });
  it("refuse un article qui n'est pas « à relire » de l'équipe", async () => {
    reviewFindUnique.mockResolvedValue({ ...aRelire, job: { outputJsonRaw: { title: "x" } } });
    await expect(publierArticleEquipe("r1")).rejects.toThrow("review_not_a_relire");
    expect(approveMock).not.toHaveBeenCalled();
  });
});

describe("Fiche déjà décidée (statut plus « pending »)", () => {
  it.each(["approved", "rejected", "promoted_t1"])(
    "publier et renvoyer répondent « déjà traitée » (statut %s), rien n'est fait",
    async (status) => {
      reviewFindUnique.mockResolvedValue({ ...aRelire, status });
      const attendu = { ok: false, message: "Cette fiche a déjà été traitée. Rechargez la page." };
      expect(await publierArticleEquipe("r1")).toEqual(attendu);
      expect(await renvoyerArticleEquipe("r1")).toEqual(attendu);
      expect(approveMock).not.toHaveBeenCalled();
      expect(requestEditsMock).not.toHaveBeenCalled();
      expect(logMock).not.toHaveBeenCalled();
    },
  );
});

describe("Renvoyer en correction", () => {
  it("un renvoi via requestEdits, tracé", async () => {
    await renvoyerArticleEquipe("r1");
    expect(requestEditsMock).toHaveBeenCalledTimes(1);
    expect(logMock.mock.calls[0]![0]).toMatchObject({ action: "content-gen.equipe.renvoyer" });
  });
  it("fiche déjà traitée : refus renvoyé, rien n'est tracé", async () => {
    requestEditsMock.mockResolvedValueOnce({ ok: false, message: "déjà traitée" } as never);
    const res = await renvoyerArticleEquipe("r1");
    expect(res).toEqual({ ok: false, message: "déjà traitée" });
    expect(logMock).not.toHaveBeenCalled();
  });
  it("au plus 1 renvoi depuis la console", async () => {
    activityCount.mockResolvedValue(1);
    // Refus RENVOYÉ (un texte levé est masqué en production), jamais levé.
    expect(await renvoyerArticleEquipe("r1")).toEqual({
      ok: false,
      message: "Un renvoi en correction a déjà été fait depuis la console : un seul est permis.",
    });
    expect(requestEditsMock).not.toHaveBeenCalled();
    expect(logMock).not.toHaveBeenCalled();
  });
});

describe("cas limites", () => {
  it("approveReview qui échoue : aucune trace « publier »", async () => {
    approveMock.mockRejectedValueOnce(new Error("boom"));
    await expect(publierArticleEquipe("r1")).rejects.toThrow("boom");
    expect(logMock).not.toHaveBeenCalled();
  });
  it("review introuvable", async () => {
    reviewFindUnique.mockResolvedValue(null);
    await expect(publierArticleEquipe("r1")).rejects.toThrow("review_not_found");
  });
  it("la liste filtre sur outputJsonRaw.equipe.issue = a_relire (pending et needs_edits)", async () => {
    reviewFindMany.mockResolvedValue([
      {
        id: "r1",
        status: "needs_edits",
        jobId: "j1",
        createdAt: new Date(),
        job: {
          outputJsonRaw: {
            title: "T",
            equipe: {
              issue: "a_relire",
              coutTotalUsd: 1.5,
              entrees: [{ role: "gardien", decision: "ok" }],
            },
          },
        },
      },
    ]);
    const p = await getPilotageEquipe();
    const where = reviewFindMany.mock.calls[0]![0].where;
    expect(where.status).toEqual({ in: ["pending", "needs_edits"] });
    expect(where.job.outputJsonRaw).toEqual({ path: ["equipe", "issue"], equals: "a_relire" });
    expect(p.aRelire[0]).toMatchObject({ titre: "T", coutUsd: 1.5, statut: "needs_edits" });
    expect(p.aRelire[0]!.journal).toHaveLength(1);
  });
  it("quota non numérique refusé côté serveur", async () => {
    await expect(definirQuotasEquipe({ articlesMaxJour: NaN, majMaxJour: 1 })).rejects.toThrow();
    expect(persistMock).not.toHaveBeenCalled();
  });
});
