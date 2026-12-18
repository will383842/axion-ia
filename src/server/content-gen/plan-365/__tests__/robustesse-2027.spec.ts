/** Plan 2027 : robustesse — cadence bornée par la voie API, budget, reprise, abandon, suspension. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  jobFindUnique: vi.fn(),
  jobFindMany: vi.fn(),
  jobUpdateMany: vi.fn(),
  jobUpdate: vi.fn(),
  cfgFind: vi.fn(),
  cfgUpsert: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findUnique: m.jobFindUnique,
      findMany: m.jobFindMany,
      updateMany: m.jobUpdateMany,
      update: m.jobUpdate,
    },
    contentGenConfig: { findUnique: m.cfgFind, upsert: m.cfgUpsert },
  },
}));
vi.mock("../pages-citees-io", () => ({ enrichirPagesCitees: async (j: unknown) => j }));

import { RESERVATION_PAR_CONTENU_USD } from "../../chaine/journee";
import {
  cadenceEffectivePlan365,
  msDepuisDebutJourParis,
  tickPlan365,
  type PortsPlan365,
} from "../plan-365";
import { budgetPermetUnArticle, COUT_ARTICLE_ESTIME_USD, diagnostiquerJobPlan } from "../reprise";
import { remettreJobEnJeu } from "../vue-console-io";
import { suspendreJobsEnFilePlan365 } from "../suspension-io";
import { enregistrerDerniereIssuePlan365, lireDerniereIssuePlan365 } from "../derniere-issue-io";
import type { SujetPlan365 } from "../types";

function sujet(n: number): SujetPlan365 {
  return {
    n,
    jourCible: "2026-12-01",
    id: `C${String(n).padStart(3, "0")}`,
    question: `Comment former une équipe à l'IA, sujet numéro ${n} ?`,
    motCle: `former équipe ia ${n}`,
    intention: "information",
    modele: "guide",
    cta: "diagnostic",
    cible: "PME",
    secteurSlug: null,
    activiteSlug: null,
    titreDate: false,
  };
}
const PLAN = Array.from({ length: 10 }, (_, i) => sujet(i + 1));

function ports(over: Partial<PortsPlan365> = {}) {
  const enfiles: string[] = [];
  const p: PortsPlan365 = {
    env: { CONTENT_PLAN_365: "true" },
    maintenant: () => new Date("2026-12-10T10:00:00Z"),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => enfiles.length,
    identifiantsDejaEnfiles: async () => new Set(enfiles),
    prendreVerrouJour: async () => true,
    articlesPublies: async () => [],
    ecarter: async () => undefined,
    enfiler: async (s) => {
      enfiles.push(s.id);
      return "enfile";
    },
    rendreVerrouJour: async () => undefined,
    jobsPlanTermines: async () => [],
    reprendreJob: async () => true,
    remisEnJeu: async () => new Set(),
    budget: async () => "non_applicable",
    derniereSignatureAlerte: async () => null,
    alerter: async () => undefined,
    journal: () => undefined,
    ...over,
  };
  return { p, enfiles };
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
});

describe("cadence du plan bornée par la voie API", () => {
  it("5 demandés, 2 acceptés : la cadence effective est 2", () => {
    expect(cadenceEffectivePlan365(5, 2)).toEqual({ parJour: 2, borneeParVoieApi: true });
    expect(cadenceEffectivePlan365(5, null)).toEqual({ parJour: 5, borneeParVoieApi: false });
    expect(cadenceEffectivePlan365(5, 9)).toEqual({ parJour: 5, borneeParVoieApi: false });
  });

  it("le tick demande le verrou avec la capacité de la voie API, pas la demande du plan", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({ prendreVerrouJour: verrou, capaciteVoieApi: async () => 2 });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 2);
  });

  it("n'enfile plus quand la capacité du jour est atteinte (rien ne part en reporté invisible)", async () => {
    const { p, enfiles } = ports({
      capaciteVoieApi: async () => 2,
      compterPlanCreesDepuis: async () => 2,
    });
    const r = await tickPlan365(p, PLAN, 3);
    expect(r.issue).toBe("deja_fait_aujourdhui");
    expect(enfiles).toEqual([]);
  });

  it("voie API à 0 : issue explicite, aucune place prise", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({ capaciteVoieApi: async () => 0, prendreVerrouJour: verrou });
    const r = await tickPlan365(p, PLAN, 3);
    expect(r.issue).toBe("voie_api_fermee");
    expect(verrou).not.toHaveBeenCalled();
  });

  it("capacité illisible : pas de borne ajoutée", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({
      prendreVerrouJour: verrou,
      capaciteVoieApi: async () => {
        throw new Error("redis");
      },
    });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 5);
  });
});

describe("budget du plan", () => {
  it("l'estimation est la constante de réservation par contenu de la chaîne", () => {
    expect(COUT_ARTICLE_ESTIME_USD).toBe(RESERVATION_PAR_CONTENU_USD);
    expect(budgetPermetUnArticle({ resteJourUsd: 2.9, resteMoisUsd: 50 }).ok).toBe(false);
    expect(budgetPermetUnArticle({ resteJourUsd: 3, resteMoisUsd: 3 }).ok).toBe(true);
  });

  it("plafonds absents (null) : « budget_insuffisant » AVEC un détail « illisible » (visible)", async () => {
    const a = await tickPlan365(ports({ budget: async () => null }).p, PLAN, 3);
    expect(a.issue).toBe("budget_insuffisant");
    expect(a.detail).toMatch(/illisible.*absents/);
    const b = await tickPlan365(
      ports({ budget: async () => ({ resteJourUsd: 1, resteMoisUsd: 99 }) }).p,
      PLAN,
      3,
    );
    expect(b.issue).toBe("budget_insuffisant");
    expect(b.detail).toBeUndefined();
  });
});

describe("dernière issue du tick mémorisée", () => {
  it("est enregistrée à chaque tick non éteint, jamais quand le plan est éteint", async () => {
    const enregistrer = vi.fn(async (..._a: unknown[]) => undefined);
    await tickPlan365(ports({ enregistrerIssue: enregistrer }).p, PLAN, 3);
    expect(enregistrer).toHaveBeenCalledTimes(1);
    expect(enregistrer.mock.calls[0]![0]).toMatchObject({ issue: "enfile", id: "C001" });
    expect(enregistrer.mock.calls[0]![1]).toBe("2026-12-10");
    enregistrer.mockClear();
    await tickPlan365(ports({ env: {}, enregistrerIssue: enregistrer }).p, PLAN, 3);
    expect(enregistrer).not.toHaveBeenCalled();
  });

  it("une écriture en échec ne fait pas échouer le tick", async () => {
    const r = await tickPlan365(
      ports({
        enregistrerIssue: async () => {
          throw new Error("base");
        },
      }).p,
      PLAN,
      3,
    );
    expect(r.issue).toBe("enfile");
  });

  it("écrit et relit la valeur dans la table de réglages", async () => {
    await enregistrerDerniereIssuePlan365(
      { issue: "enfile", placesConsommees: 1, id: "C001" },
      "2026-12-10",
      new Date("2026-12-10T10:00:00Z"),
    );
    const arg = m.cfgUpsert.mock.calls[0]![0] as {
      where: { key: string };
      create: { value: unknown };
    };
    expect(arg.where.key).toBe("plan365_derniere_issue");
    m.cfgFind.mockResolvedValue({ value: arg.create.value });
    expect(await lireDerniereIssuePlan365()).toEqual({
      issue: "enfile",
      id: "C001",
      detail: null,
      jour: "2026-12-10",
      heure: "2026-12-10T10:00:00.000Z",
    });
    m.cfgFind.mockResolvedValue({ value: "n'importe quoi" });
    expect(await lireDerniereIssuePlan365()).toBeNull();
  });
});

describe("jour de Paris partagé", () => {
  it("minuit de Paris, pas minuit UTC (hiver : 23 h UTC la veille)", () => {
    // 23:30 UTC le 9 décembre = 00:30 à Paris le 10 : 30 min écoulées dans le jour de Paris.
    expect(msDepuisDebutJourParis(new Date("2026-12-09T23:30:00Z"))).toBe(30 * 60_000);
    expect(msDepuisDebutJourParis(new Date("2026-12-10T10:00:00Z"))).toBe(11 * 3_600_000);
  });
});

describe("abandon de la chaîne", () => {
  const job = (errorMessage: string, status = "cancelled") => ({
    id: "j1",
    idSujet: "C001",
    status,
    errorMessage,
    retryCount: 0,
  });

  it("chaine_abandon_* est classé « abandon_chaine », non repris, pas « annulé à la main »", () => {
    const d = diagnostiquerJobPlan(job("chaine_abandon_plafond_cout"));
    expect(d).toMatchObject({ categorie: "abandon_chaine", reprenable: false });
    expect(diagnostiquerJobPlan(job("annulé par Will")).categorie).toBe("annule_a_la_main");
  });

  it("le préfixe de remise en jeu ne le masque pas", () => {
    expect(
      diagnostiquerJobPlan(job("[remis en jeu] chaine_abandon_x", "cancelled")).categorie,
    ).toBe("abandon_chaine");
  });

  it("« Remettre en jeu » refuse un abandon de chaîne et n'écrit rien", async () => {
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      idempotencyKey: "plan365:v1:C001",
      status: "cancelled",
      errorMessage: "chaine_abandon_plafond_cout",
    });
    const r = await remettreJobEnJeu("j1");
    expect(r.ok).toBe(false);
    expect(m.jobUpdateMany).not.toHaveBeenCalled();
  });

  it("« Remettre en jeu » reste possible pour un job suspendu", async () => {
    m.jobFindUnique.mockResolvedValue({
      id: "j1",
      idempotencyKey: "plan365:v1:C001",
      status: "cancelled",
      errorMessage: "plan365_suspendu: retour arrière demandé",
    });
    m.jobUpdateMany.mockResolvedValue({ count: 1 });
    expect((await remettreJobEnJeu("j1")).ok).toBe(true);
  });
});

describe("suspension des jobs en file du plan", () => {
  function file(etats: Record<string, string>) {
    const retires: string[] = [];
    return {
      retires,
      q: {
        getJob: async (id: string) => {
          const jobId = id.replace(/^gen-/, "");
          return jobId in etats
            ? {
                getState: async () => etats[jobId],
                remove: async () => void retires.push(jobId),
              }
            : null;
        },
      } as never,
    };
  }

  it("ne cible que la clé plan365:v1: et le statut queued", async () => {
    m.jobFindMany.mockResolvedValue([]);
    await suspendreJobsEnFilePlan365(file({}).q);
    expect(m.jobFindMany.mock.calls[0]![0].where).toEqual({
      idempotencyKey: { startsWith: "plan365:v1:" },
      status: "queued",
    });
  });

  it("retire de la file puis marque suspendu ; laisse un job déjà pris par le worker", async () => {
    m.jobFindMany.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    m.jobUpdateMany.mockResolvedValue({ count: 1 });
    const { q, retires } = file({ a: "delayed", b: "active" });
    const bilan = await suspendreJobsEnFilePlan365(q);
    expect(bilan).toEqual({ trouves: 2, suspendus: 1, ignores: 1 });
    expect(retires).toEqual(["a"]);
    const w = m.jobUpdateMany.mock.calls[0]![0];
    expect(w.where).toMatchObject({
      id: "a",
      status: "queued",
      idempotencyKey: { startsWith: "plan365:v1:" },
    });
    expect(w.data.status).toBe("cancelled");
    expect(w.data.errorMessage).toMatch(/^plan365_suspendu/);
    expect(
      diagnostiquerJobPlan({
        id: "a",
        idSujet: "C1",
        status: "cancelled",
        errorMessage: w.data.errorMessage,
        retryCount: 0,
      }).categorie,
    ).toBe("suspendu");
  });

  it("sans file joignable, rien n'est suspendu", async () => {
    m.jobFindMany.mockResolvedValue([{ id: "a" }]);
    expect(await suspendreJobsEnFilePlan365(null)).toEqual({
      trouves: 1,
      suspendus: 0,
      ignores: 1,
    });
    expect(m.jobUpdateMany).not.toHaveBeenCalled();
  });
});
