import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));

import { DECIDE_PAR_AUTO } from "../appliquer";
import { tacheAutoBornee } from "../auto-borne-tache";

const NOW = new Date("2026-12-07T10:00:00Z");
const ALLUME = { CONTENT_PILOTAGE_SEO: "true" };
const CONFIG = { mode: "auto_borne", auto_champs: ["metaDescription"] };

function faux(
  o: { config?: unknown; killSwitch?: unknown; preuves?: number; nuisibles?: unknown[] } = {},
) {
  const findUnique = vi.fn(async (a: { where: { key: string } }) => {
    if (a.where.key === "pilotage_seo") return { value: o.config ?? CONFIG };
    if (a.where.key === "kill_switch")
      return o.killSwitch === undefined ? null : { value: o.killSwitch };
    return null;
  });
  const prisma = {
    contentGenConfig: { findUnique, upsert: vi.fn() },
    seoModification: {
      count: vi.fn(async (a: { where: Record<string, unknown> }) => {
        if (a.where["etat"] === "annulee") return 0;
        if (a.where["decidePar"] === DECIDE_PAR_AUTO) return 0;
        return o.preuves ?? 10;
      }),
      // Le disjoncteur lit les verdicts (`mesureApres`) ; la file, les propositions ouvertes.
      findMany: vi.fn(async (a: { where: Record<string, unknown> }) =>
        a.where["etat"] === "proposee"
          ? [{ id: "m1", champ: "metaDescription", cibleType: "article" }]
          : (o.nuisibles ?? []),
      ),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn(async (f: (tx: unknown) => unknown) => f({ marqueur: "tx" })),
  };
  return prisma;
}

describe("tâche auto-borne (lot 5)", () => {
  it("éteint : rien n'est lu", async () => {
    const prisma = faux();
    const r = await tacheAutoBornee({ prisma: prisma as never, maintenant: NOW, env: {} });
    expect(r.appliquees).toBe(0);
    expect(prisma.seoModification.findMany).not.toHaveBeenCalled();
  });

  it("ne liste que les propositions metaDescription d'articles", async () => {
    const prisma = faux({ preuves: 0 });
    await tacheAutoBornee({ prisma: prisma as never, maintenant: NOW, env: ALLUME });
    expect(prisma.seoModification.findMany.mock.calls[0]![0].where).toMatchObject({
      etat: "proposee",
      cibleType: "article",
      champ: "metaDescription",
    });
  });

  it("preuves insuffisantes : la proposition reste en file, aucune transaction d'écriture", async () => {
    const prisma = faux({ preuves: 9 });
    const appliquer = vi.fn();
    const r = await tacheAutoBornee({
      prisma: prisma as never,
      maintenant: NOW,
      env: ALLUME,
      appliquer,
    });
    expect(r.restees).toEqual([{ id: "m1", motif: "preuves_insuffisantes" }]);
    expect(appliquer).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("10 preuves : appliquée dans UNE transaction, marque auto_borne, kill switch relu", async () => {
    const prisma = faux({ preuves: 10 });
    const appliquer = vi.fn().mockResolvedValue({ ok: true, cheminsARevalider: ["/fr/blog/x"] });
    const r = await tacheAutoBornee({
      prisma: prisma as never,
      maintenant: NOW,
      env: ALLUME,
      appliquer,
    });
    expect(r.appliquees).toBe(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const [tx, entree] = appliquer.mock.calls[0]!;
    expect(tx).toEqual({ marqueur: "tx" });
    expect(entree).toMatchObject({
      modificationId: "m1",
      decidePar: DECIDE_PAR_AUTO,
      champsAuto: ["metaDescription"],
    });
    expect(typeof entree.killSwitchActif).toBe("function");
  });

  it("arrêt d'urgence illisible : traité comme actif, rien n'est appliqué", async () => {
    const prisma = faux();
    prisma.contentGenConfig.findUnique.mockImplementation(async (a: { where: { key: string } }) => {
      if (a.where.key === "kill_switch") throw new Error("base");
      return { value: CONFIG };
    });
    const appliquer = vi.fn();
    const r = await tacheAutoBornee({
      prisma: prisma as never,
      maintenant: NOW,
      env: ALLUME,
      appliquer,
    });
    expect(r.restees[0]?.motif).toBe("arret_urgence");
    expect(appliquer).not.toHaveBeenCalled();
  });

  it("disjoncteur : un retour arrière raté, ou un registre illisible, arrête toute écriture", async () => {
    const rate = faux({
      nuisibles: [{ mesureApres: { mesureeLe: NOW.toISOString(), retour: "conflit" } }],
    });
    const panne = faux();
    panne.$queryRaw.mockRejectedValue(new Error("base"));
    for (const prisma of [rate, panne]) {
      const appliquer = vi.fn();
      const r = await tacheAutoBornee({
        prisma: prisma as never,
        maintenant: NOW,
        env: ALLUME,
        appliquer,
      });
      expect(r.restees[0]?.motif).toBe("arret_urgence");
      expect(appliquer).not.toHaveBeenCalled();
    }
  });

  it("slug modifié pendant l'écriture : la transaction échoue proprement, motif rendu", async () => {
    const prisma = faux();
    const { SlugModifieError } = await import("../appliquer");
    const appliquer = vi.fn().mockRejectedValue(new SlugModifieError("art-1"));
    const r = await tacheAutoBornee({
      prisma: prisma as never,
      maintenant: NOW,
      env: ALLUME,
      appliquer,
    });
    expect(r.restees).toEqual([{ id: "m1", motif: "slug_modifie" }]);
  });
});
