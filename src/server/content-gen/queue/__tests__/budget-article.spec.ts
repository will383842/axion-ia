// Budget par article : attente au lieu d'annulation, rallonge lue par la chaîne, alerte unique.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  job: { inputPayload: {} as Record<string, unknown> },
  ecritures: [] as Array<Record<string, unknown>>,
  briefs: vi.fn(async (_a?: unknown) => ({ count: 1 })),
  fiche: vi.fn(async (_a?: unknown) => ({})),
  alerte: vi.fn(async (_j: string, _a: boolean) => true),
  marqueurs: new Set<string>(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findUnique: async () => h.job,
      update: async (a: { data: Record<string, unknown> }) => h.ecritures.push(a.data),
      updateMany: async (a: { data: Record<string, unknown> }) => {
        h.ecritures.push(a.data);
        return { count: 1 };
      },
    },
    contenuBrief: { updateMany: h.briefs },
    reviewQueue: { create: h.fiche },
  },
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("../../shared/generation-log", () => ({ logStep: vi.fn(async () => undefined) }));
vi.mock("../../strategie/carte-requetes-source", () => ({ chargerCarteRequetes: vi.fn() }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("../../porte-qualite-contexte-reel-io", () => ({ enrichirContexteReel: vi.fn() }));
vi.mock("../../porte-qualite-coupe-circuit-io", () => ({ lireVueCoupeCircuitIo: vi.fn() }));
vi.mock("../../queue/plafond-jour", () => ({
  depenseDuJourParisUsd: vi.fn(),
  plafondJourUsd: vi.fn(),
  plafondJourUsdEffectif: vi.fn(async () => 15),
  verifierPlafondJour: vi.fn(),
}));
vi.mock("../budget-article-alerte", async (orig) => {
  const reel = await orig<typeof import("../budget-article-alerte")>();
  return {
    ...reel,
    signalerBudgetArticle: (jobId: string, charge: unknown, avecTexte: boolean) =>
      reel.signalerBudgetArticle(jobId, charge, avecTexte, {
        poserMarqueur: async (cle) => !h.marqueurs.has(cle) && !!h.marqueurs.add(cle),
        libererMarqueur: async (cle) => void h.marqueurs.delete(cle),
        alerter: h.alerte,
      }),
  };
});

import { dependancesReelles, terminerJobChaine } from "../../chaine/branchement/execution-io";
import {
  PREFIXE_ATTENTE_BUDGET,
  chargeAvecRallonge,
  peutContinuerArticle,
  rallongeBudgetUsd,
  totalAutoriseUsd,
} from "../budget-article";
import { signalerBudgetArticle } from "../budget-article-alerte";

beforeEach(() => {
  h.job = { inputPayload: {} };
  h.ecritures.length = 0;
  h.marqueurs.clear();
  h.alerte.mockClear();
  h.briefs.mockClear();
  h.fiche.mockClear();
});

describe("rallonge", () => {
  it("s'ajoute au plafond posé et se cumule d'un arrêt à l'autre", () => {
    const une = chargeAvecRallonge({ plafondJobUsd: 3, autre: "x" });
    expect(une).toEqual({ plafondJobUsd: 6, rallongeBudgetUsd: 3, autre: "x" });
    expect(chargeAvecRallonge(une)).toMatchObject({ plafondJobUsd: 9, rallongeBudgetUsd: 6 });
    // Sans plafond posé, on n'en crée pas un (il changerait les réservations).
    expect(chargeAvecRallonge({})).toEqual({ rallongeBudgetUsd: 3 });
    expect(rallongeBudgetUsd({ rallongeBudgetUsd: "beaucoup" })).toBe(0);
  });

  it("poserPlafondJob garde la rallonge au lieu de remettre 3 $", async () => {
    h.job = { inputPayload: { plafondJobUsd: 6, rallongeBudgetUsd: 3 } };
    await dependancesReelles.poserPlafondJob("job-1");
    expect(h.ecritures).toEqual([]);
    h.job = { inputPayload: { rallongeBudgetUsd: 3 } };
    await dependancesReelles.poserPlafondJob("job-1");
    expect(h.ecritures[0]!["inputPayload"]).toMatchObject({ plafondJobUsd: 6 });
    h.ecritures.length = 0;
    h.job = { inputPayload: {} };
    await dependancesReelles.poserPlafondJob("job-1");
    expect(h.ecritures[0]!["inputPayload"]).toMatchObject({ plafondJobUsd: 3 });
  });
});

describe("chaîne : plafond de l'article atteint", () => {
  const abandon = (raison: string) =>
    ({ issue: "abandonne", code: "plafond_atteint", raison, coutUsd: 3 }) as const;

  it("sans texte : en attente, jamais cancelled, travail payé gardé, une seule alerte", async () => {
    await terminerJobChaine("job-1", abandon("Plafond de 3 $ par contenu dépassé"), 0);
    await terminerJobChaine("job-1", abandon("Plafond du job atteint"), 0);
    expect(h.ecritures.map((e) => e["status"])).toEqual(["needs_review", "needs_review"]);
    expect(String(h.ecritures[0]!["errorMessage"])).toContain(PREFIXE_ATTENTE_BUDGET);
    expect(h.ecritures[0]!["outputJsonRaw"]).toMatchObject({ chaine: { issue: "attente_budget" } });
    expect(h.briefs).toHaveBeenCalledWith({
      where: { jobId: "job-1", statut: "abandonne" },
      data: { statut: "valide" },
    });
    expect(h.fiche).not.toHaveBeenCalled();
    expect(h.alerte).toHaveBeenCalledTimes(1);
  });

  it("le plafond de réécritures (sans argent) reste un abandon", async () => {
    await terminerJobChaine("job-1", abandon("Plafond de réécritures atteint"), 0);
    expect(h.ecritures[0]!["status"]).toBe("cancelled");
    expect(h.alerte).not.toHaveBeenCalled();
  });
});

describe("alerte et bouton", () => {
  it("une alerte par palier de budget", async () => {
    await signalerBudgetArticle("job-1", {}, false);
    await signalerBudgetArticle("job-1", {}, false);
    await signalerBudgetArticle("job-1", { rallongeBudgetUsd: 3 }, false);
    expect(h.alerte).toHaveBeenCalledTimes(2);
  });

  it("« Continuer » seulement sur un article en attente dont rien ne serait écrasé", () => {
    const base = { status: "needs_review", errorMessage: `${PREFIXE_ATTENTE_BUDGET}.` };
    expect(peutContinuerArticle({ ...base, outputJsonRaw: null })).toBe(true);
    expect(peutContinuerArticle({ ...base, outputJsonRaw: { bodyHtml: "<p>x</p>" } })).toBe(false);
    expect(
      peutContinuerArticle({ ...base, outputJsonRaw: { bodyHtml: "<p>x</p>", judgeIssues: "a" } }),
    ).toBe(true);
    expect(peutContinuerArticle({ ...base, status: "cancelled", outputJsonRaw: null })).toBe(false);
    expect(peutContinuerArticle({ ...base, errorMessage: null, outputJsonRaw: null })).toBe(false);
  });
});

describe("total annoncé quand le job porte son plafond", () => {
  it("le plafond du job borne : jamais plus que ce plafond et la rallonge", () => {
    expect(totalAutoriseUsd({ plafondJobUsd: 1 }, false)).toBe(4);
    expect(totalAutoriseUsd({ plafondJobUsd: 4 }, true)).toBe(4);
  });
});
