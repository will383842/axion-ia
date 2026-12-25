/** Plan 2027 : robustesse — cadence bornée par la voie API, budget, reprise, abandon, suspension. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  jobFindUnique: vi.fn(),
  jobFindMany: vi.fn(),
  jobUpdateMany: vi.fn(),
  jobUpdate: vi.fn(),
  cfgFind: vi.fn(),
  cfgUpsert: vi.fn(),
  traite: vi.fn(),
  lireCfg: vi.fn(),
  smembers: vi.fn(),
  jobCount: vi.fn(),
}));
vi.mock("../../chaine/branchement/selection", () => ({ chaineDoitTraiter: m.traite }));
vi.mock("../../config-store", () => ({ readContentGenConfigDirect: m.lireCfg }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findUnique: m.jobFindUnique,
      findMany: m.jobFindMany,
      updateMany: m.jobUpdateMany,
      update: m.jobUpdate,
      count: m.jobCount,
    },
    contentGenConfig: { findUnique: m.cfgFind, upsert: m.cfgUpsert },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { smembers: m.smembers } }));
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
import {
  capaciteVoieApiPlan365,
  compterReportesVoieApiPlan365,
  placesPrisesHorsPlanAujourdhui,
} from "../capacite-voie-api-io";
import { lireVuePlan365 } from "../vue-console-io";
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
  vi.clearAllMocks();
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

describe("cadence : places déjà prises par les jobs reportés", () => {
  it("2 places, 1 reporté en file : une seule place reste pour le plan", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({
      capaciteVoieApi: async () => 2,
      compterReportesVoieApi: async () => 1,
      prendreVerrouJour: verrou,
    });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 1);
  });

  it("reportés >= capacité : issue « reportes_prioritaires », aucune place prise", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({
      capaciteVoieApi: async () => 2,
      compterReportesVoieApi: async () => 3,
      prendreVerrouJour: verrou,
    });
    const r = await tickPlan365(p, PLAN, 3);
    expect(r.issue).toBe("reportes_prioritaires");
    expect(r.detail).toMatch(/3 contenu/);
    expect(verrou).not.toHaveBeenCalled();
  });

  it("capacité 0 sans reporté : reste « voie_api_fermee »", async () => {
    const { p } = ports({ capaciteVoieApi: async () => 0, compterReportesVoieApi: async () => 0 });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("voie_api_fermee");
  });

  it("lecture des reportés en erreur ou sans borne de voie API : ignorée", async () => {
    const verrou = vi.fn(async () => true);
    const a = ports({
      capaciteVoieApi: async () => 2,
      compterReportesVoieApi: async () => {
        throw new Error("db");
      },
      prendreVerrouJour: verrou,
    });
    await tickPlan365(a.p, PLAN, 3);
    expect(verrou).toHaveBeenLastCalledWith("2026-12-10", 2);
    const b = ports({
      capaciteVoieApi: async () => null,
      compterReportesVoieApi: async () => 9,
      prendreVerrouJour: verrou,
    });
    await tickPlan365(b.p, PLAN, 3);
    expect(verrou).toHaveBeenLastCalledWith("2026-12-10", 5);
  });
});

describe("capacité restante : places du jour déjà prises (après 7 h)", () => {
  it("0 reporté en file, 2 places déjà prises sur 2 : rien d'enfilé", async () => {
    const verrou = vi.fn(async () => true);
    const { p, enfiles } = ports({
      capaciteVoieApi: async () => 2,
      compterReportesVoieApi: async () => 0,
      placesPrisesHorsPlanAujourdhui: async () => 2,
      prendreVerrouJour: verrou,
    });
    const r = await tickPlan365(p, PLAN, 3);
    expect(r.issue).toBe("reportes_prioritaires");
    expect(r.detail).toMatch(/2 place/);
    expect(verrou).not.toHaveBeenCalled();
    expect(enfiles).toHaveLength(0);
  });

  it("1 place prise + 1 reporté qui se réveille : capacité 3 → 1 place", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({
      capaciteVoieApi: async () => 3,
      compterReportesVoieApi: async () => 1,
      placesPrisesHorsPlanAujourdhui: async () => 1,
      prendreVerrouJour: verrou,
    });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 1);
  });

  it("compteur Redis illisible (null ou erreur) : pas de blocage", async () => {
    const verrou = vi.fn(async () => true);
    const a = ports({
      capaciteVoieApi: async () => 2,
      placesPrisesHorsPlanAujourdhui: async () => null,
      prendreVerrouJour: verrou,
    });
    await tickPlan365(a.p, PLAN, 3);
    expect(verrou).toHaveBeenLastCalledWith("2026-12-10", 2);
    const b = ports({
      capaciteVoieApi: async () => 2,
      placesPrisesHorsPlanAujourdhui: async () => {
        throw new Error("redis");
      },
      prendreVerrouJour: verrou,
    });
    await tickPlan365(b.p, PLAN, 3);
    expect(verrou).toHaveBeenLastCalledWith("2026-12-10", 2);
  });
});

describe("compterReportesVoieApiPlan365 (vraie requête, Prisma simulé)", () => {
  it("ne compte que les reportés en file d'AVANT le début du jour de Paris", async () => {
    m.jobCount.mockResolvedValue(2);
    const debut = new Date("2026-12-09T23:00:00Z");
    expect(await compterReportesVoieApiPlan365(debut)).toBe(2);
    const { where } = m.jobCount.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(where.status).toBe("queued");
    expect(where.errorMessage).toEqual({ startsWith: "chaine_reportee" });
    expect(where.updatedAt).toEqual({ lt: debut });
  });

  it("un reporté d'aujourd'hui (updatedAt >= début) est exclu par le filtre, donc non déduit", async () => {
    const debut = new Date("2026-12-09T23:00:00Z");
    const jobs = [
      { updatedAt: new Date("2026-12-09T20:00:00Z") },
      { updatedAt: new Date("2026-12-10T08:00:00Z") },
    ];
    m.jobCount.mockImplementation(
      async ({ where }: { where: { updatedAt: { lt: Date } } }) =>
        jobs.filter((j) => j.updatedAt < where.updatedAt.lt).length,
    );
    expect(await compterReportesVoieApiPlan365(debut)).toBe(1);
    // Le tick transmet bien le début du jour de Paris au port.
    const compter = vi.fn(async () => 0);
    const { p } = ports({ capaciteVoieApi: async () => 2, compterReportesVoieApi: compter });
    await tickPlan365(p, PLAN, 3);
    expect(compter).toHaveBeenCalledWith(new Date("2026-12-09T23:00:00Z"));
  });
});

type LigneJob = { id: string; idempotencyKey: string; createdAt: Date };
type CritereJob = {
  id?: { in: string[] };
  idempotencyKey?: { startsWith: string };
  createdAt?: { gte: Date };
  OR?: CritereJob[];
};
/** `count` qui applique VRAIMENT le `where` (id, préfixe, createdAt, OR) à une table de jobs. */
function brancherTableJobs(lignes: LigneJob[]) {
  const ok = (l: LigneJob, w: CritereJob): boolean =>
    (!w.id || w.id.in.includes(l.id)) &&
    (!w.idempotencyKey || l.idempotencyKey.startsWith(w.idempotencyKey.startsWith)) &&
    (!w.createdAt || l.createdAt >= w.createdAt.gte) &&
    (!w.OR || w.OR.some((c) => ok(l, c)));
  m.jobCount.mockImplementation(
    async ({ where }: { where: CritereJob }) => lignes.filter((l) => ok(l, where)).length,
  );
}
function brancherRedis(jour: Record<string, string[]>) {
  m.smembers.mockImplementation(async (cle: string) => jour[cle] ?? []);
}

describe("placesPrisesHorsPlanAujourdhui (Redis et Prisma simulés)", () => {
  const debut = new Date("2026-12-09T23:00:00Z");
  const maintenant = new Date("2026-12-10T10:00:00Z");
  const hier = new Date("2026-12-09T08:00:00Z");
  const aujourdhui = new Date("2026-12-10T06:30:00Z");
  const CLE = "chaine:api:jour:2026-12-10";
  const REPRIS = "plan365:repris:2026-12-10";

  it("plan créé aujourd'hui déduit ; hors plan compté ; échec Redis → null", async () => {
    brancherRedis({ [CLE]: ["hp", "pn", "pn2"] });
    brancherTableJobs([
      { id: "hp", idempotencyKey: "autre:1", createdAt: aujourdhui },
      { id: "pn", idempotencyKey: "plan365:v1:C001", createdAt: aujourdhui },
      { id: "pn2", idempotencyKey: "plan365:v1:C002", createdAt: aujourdhui },
    ]);
    expect(await placesPrisesHorsPlanAujourdhui(debut, maintenant)).toBe(1);
    expect(m.smembers).toHaveBeenCalledWith(CLE);
    m.smembers.mockRejectedValue(new Error("redis"));
    expect(await placesPrisesHorsPlanAujourdhui(debut)).toBeNull();
  });

  it("job du plan créé hier et repris aujourd'hui : déduit (déjà compté par le plan)", async () => {
    brancherRedis({ [CLE]: ["repris"], [REPRIS]: ["repris"] });
    brancherTableJobs([{ id: "repris", idempotencyKey: "plan365:v1:C003", createdAt: hier }]);
    expect(await placesPrisesHorsPlanAujourdhui(debut, maintenant)).toBe(0);
  });

  it("reporté d'hier réveillé à 7 h, non repris : reste compté comme place prise", async () => {
    brancherRedis({ [CLE]: ["reveille", "hp"], [REPRIS]: [] });
    brancherTableJobs([
      { id: "reveille", idempotencyKey: "plan365:v1:C004", createdAt: hier },
      { id: "hp", idempotencyKey: "autre:2", createdAt: hier },
    ]);
    expect(await placesPrisesHorsPlanAujourdhui(debut, maintenant)).toBe(2);
  });

  it("ensemble des repris illisible → null (jamais de déduction au hasard)", async () => {
    m.smembers.mockImplementation(async (cle: string) => {
      if (cle === REPRIS) throw new Error("redis");
      return ["a"];
    });
    expect(await placesPrisesHorsPlanAujourdhui(debut, maintenant)).toBeNull();
  });
});

describe("pas de double déduction des jobs du plan", () => {
  it("capacité 2, 1 job du plan déjà enfilé et passé en place Redis : un 2e contenu part", async () => {
    const verrou = vi.fn(async () => true);
    const { p, enfiles } = ports({
      capaciteVoieApi: async () => 2,
      compterReportesVoieApi: async () => 0,
      compterPlanCreesDepuis: async () => 1,
      // 1 place Redis, prise par le job du plan : hors plan = 0.
      placesPrisesHorsPlanAujourdhui: async () => 0,
      prendreVerrouJour: verrou,
    });
    const r = await tickPlan365(p, PLAN, 3);
    expect(r.issue).not.toBe("deja_fait_aujourdhui");
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 2);
    expect(enfiles).toHaveLength(1);
  });

  it("via la vraie lecture : la place Redis du job du plan n'est pas déduite", async () => {
    brancherRedis({ "chaine:api:jour:2026-12-10": ["job-plan"] });
    brancherTableJobs([
      {
        id: "job-plan",
        idempotencyKey: "plan365:v1:C001",
        createdAt: new Date("2026-12-10T06:30:00Z"),
      },
    ]);
    const verrou = vi.fn(async () => true);
    const { p, enfiles } = ports({
      capaciteVoieApi: async () => 2,
      compterReportesVoieApi: async () => 0,
      compterPlanCreesDepuis: async () => 1,
      placesPrisesHorsPlanAujourdhui: (d) =>
        placesPrisesHorsPlanAujourdhui(d, new Date("2026-12-10T10:00:00Z")),
      prendreVerrouJour: verrou,
    });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 2);
    expect(enfiles).toHaveLength(1);
    // Le `where` réellement émis : le début du jour de Paris est celui que le tick a transmis.
    const { where } = m.jobCount.mock.calls[0]![0] as { where: CritereJob };
    expect(where.id).toEqual({ in: ["job-plan"] });
    expect(where.idempotencyKey).toEqual({ startsWith: "plan365:v1:" });
    expect(where.OR).toEqual([
      { createdAt: { gte: new Date("2026-12-09T23:00:00Z") } },
      { id: { in: [] } },
    ]);
  });
});

describe("erreur du tick mémorisée puis relancée", () => {
  it("enregistre « erreur » avec un détail coupé et relance l'exception", async () => {
    const enregistrerIssue = vi.fn(async () => undefined);
    const { p } = ports({
      enregistrerIssue,
      articlesPublies: async () => {
        throw new Error("x".repeat(500));
      },
    });
    await expect(tickPlan365(p, PLAN, 3)).rejects.toThrow(/^x+$/);
    const [r] = enregistrerIssue.mock.calls[0] as unknown as [{ issue: string; detail: string }];
    expect(r.issue).toBe("erreur");
    expect(r.detail.length).toBeLessThanOrEqual(200);
  });
});

describe("capaciteVoieApiPlan365", () => {
  beforeEach(() => {
    m.traite.mockReturnValue(true);
    m.lireCfg.mockResolvedValue({ actif: true });
  });
  it("interrupteurs éteints → null", async () => {
    m.traite.mockReturnValue(false);
    expect(await capaciteVoieApiPlan365({})).toBeNull();
  });
  it("réglage actif:false → null", async () => {
    m.lireCfg.mockResolvedValue({ actif: false });
    expect(await capaciteVoieApiPlan365({})).toBeNull();
  });
  it("actif:true sans contenusApiParJour → 2 ; réglé → la valeur", async () => {
    expect(await capaciteVoieApiPlan365({})).toBe(2);
    m.lireCfg.mockResolvedValue({ actif: true, contenusApiParJour: 4 });
    expect(await capaciteVoieApiPlan365({})).toBe(4);
  });
  it("erreur de lecture → null", async () => {
    m.lireCfg.mockRejectedValue(new Error("db"));
    expect(await capaciteVoieApiPlan365({})).toBeNull();
  });
});

describe("vue console : jobs reportés par la chaîne", () => {
  it("un job queued « chaine_reportee: … » apparaît dans reportesVoieApi", async () => {
    m.jobFindMany.mockResolvedValue([
      {
        id: "j9",
        idempotencyKey: "plan365:v1:C001",
        status: "queued",
        errorMessage: "chaine_reportee: plafond du jour atteint",
        retryCount: 0,
      },
      {
        id: "j8",
        idempotencyKey: "plan365:v1:C002",
        status: "queued",
        errorMessage: null,
        retryCount: 0,
      },
    ]);
    m.cfgFind.mockResolvedValue(null);
    const v = await lireVuePlan365(new Date("2026-12-10T10:00:00Z"));
    expect(v.reportesVoieApi).toHaveLength(1);
    expect(v.reportesVoieApi[0]).toMatchObject({
      jobId: "j9",
      detail: "plafond du jour atteint",
    });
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
    expect(a.detail).toMatch(/illisible.*absents.*fournisseur désactivé/);
    const b = await tickPlan365(
      ports({ budget: async () => ({ resteJourUsd: 1, resteMoisUsd: 99 }) }).p,
      PLAN,
      3,
    );
    expect(b.issue).toBe("budget_insuffisant");
    expect(b.detail).toMatch(/plafond du jour/);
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
    expect(diagnostiquerJobPlan(job("annulé à la main")).categorie).toBe("annule_a_la_main");
  });

  it("statut failed : abandon_chaine aussi, avec ou sans préfixe de remise en jeu", () => {
    expect(diagnostiquerJobPlan(job("chaine_abandon_plafond_cout", "failed"))).toMatchObject({
      categorie: "abandon_chaine",
      reprenable: false,
    });
    expect(diagnostiquerJobPlan(job("[remis en jeu] chaine_abandon_x", "failed")).categorie).toBe(
      "abandon_chaine",
    );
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

describe("reprise d'un job du plan créé un jour précédent (pas de double comptage)", () => {
  const CLE = "chaine:api:jour:2026-12-10";
  const REPRIS = "plan365:repris:2026-12-10";
  const hier = new Date("2026-12-09T08:00:00Z");

  /** Un job du plan créé hier occupe la place 1 du verrou du jour ; capacité 2, cadence 2. */
  async function tickApresReprise(repris: string[]) {
    brancherRedis({ [CLE]: ["repris"], [REPRIS]: repris });
    brancherTableJobs([{ id: "repris", idempotencyKey: "plan365:v1:C003", createdAt: hier }]);
    // Verrou fidèle : n places par jour, max = parJour demandé.
    let n = 1; // la reprise a pris la place 1 au verrou
    const verrou = vi.fn(async (_j: string, max: number) => {
      if (n >= max) return false;
      n += 1;
      return true;
    });
    const enfiles: string[] = [];
    const { p } = ports({
      env: { CONTENT_PLAN_365: "true", CONTENT_PLAN_365_PAR_JOUR: "2" },
      capaciteVoieApi: async () => 2,
      compterReportesVoieApi: async () => 0,
      compterPlanCreesDepuis: async () => enfiles.length,
      // Vraie fonction de production, sur Redis et table de jobs simulés.
      placesPrisesHorsPlanAujourdhui: (d) =>
        placesPrisesHorsPlanAujourdhui(d, new Date("2026-12-10T10:00:00Z")),
      prendreVerrouJour: verrou,
      enfiler: async (s) => {
        enfiles.push(s.id);
        return "enfile";
      },
      identifiantsDejaEnfiles: async () => new Set(enfiles),
    });
    const r = await tickPlan365(p, PLAN, 3);
    return { r, verrou, enfiles };
  }

  it("job repris (dans l'ensemble des repris) : sa place n'est pas retirée deux fois, le tick passe le verrou", async () => {
    const { r, verrou, enfiles } = await tickApresReprise(["repris"]);
    expect(r.issue).not.toBe("verrou_perdu");
    expect(verrou).toHaveBeenLastCalledWith("2026-12-10", 2);
    expect(enfiles).toHaveLength(1);
  });

  it("cas inverse : ensemble des repris vide, la place compte comme hors plan, le verrou est perdu", async () => {
    const { r, enfiles } = await tickApresReprise([]);
    expect(r.issue).toBe("verrou_perdu");
    expect(enfiles).toHaveLength(0);
  });
});

describe("console x voie API : l'ordre des bornes", () => {
  it("console 10 + capacité 2 donne un verrou à 2", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({
      reglagesConsole: async () => ({ allume: true, parJour: 10, journal: [] }),
      capaciteVoieApi: async () => 2,
      prendreVerrouJour: verrou,
    });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 2);
  });
});

describe("C33 — le lanceur du plan alerte quand un budget arrête la journée", () => {
  it("la cause du refus est donnée : jour, mois, illisible", () => {
    expect(budgetPermetUnArticle({ resteJourUsd: 1, resteMoisUsd: 99 })).toMatchObject({
      ok: false,
      cause: "jour",
    });
    expect(budgetPermetUnArticle({ resteJourUsd: 99, resteMoisUsd: 1 })).toMatchObject({
      ok: false,
      cause: "mois",
    });
    expect(budgetPermetUnArticle(null)).toMatchObject({ ok: false, cause: "illisible" });
  });

  it.each([
    [{ resteJourUsd: 1, resteMoisUsd: 99 }, "jour_generateur", "bloque"],
    [{ resteJourUsd: 99, resteMoisUsd: 1 }, "blog_mois", "bloque"],
    [null, "registre_depenses", "illisible"],
  ] as const)("budget %j : alerte %s/%s, issue inchangée", async (vue, budget, niveau) => {
    const signalerBudget = vi.fn(async () => undefined);
    const a = await tickPlan365(
      ports({ budget: async () => vue as never, signalerBudget }).p,
      PLAN,
      3,
    );
    expect(a.issue).toBe("budget_insuffisant");
    expect(signalerBudget).toHaveBeenCalledWith({ budget, niveau });
  });

  it("une alerte qui lève ou rejette ne change pas l'issue", async () => {
    for (const signalerBudget of [
      vi.fn(async () => {
        throw new Error("HS");
      }),
      vi.fn(() => {
        throw new Error("HS synchrone");
      }),
    ]) {
      const a = await tickPlan365(
        ports({
          budget: async () => ({ resteJourUsd: 1, resteMoisUsd: 99 }),
          signalerBudget: signalerBudget as never,
        }).p,
        PLAN,
        3,
      );
      expect(a.issue).toBe("budget_insuffisant");
    }
  });

  it("budget qui passe : bannières levées, rien n'est signalé", async () => {
    const signalerBudget = vi.fn(async () => undefined);
    const leverBudget = vi.fn(async () => undefined);
    await tickPlan365(
      ports({
        budget: async () => ({ resteJourUsd: 99, resteMoisUsd: 99 }),
        signalerBudget,
        leverBudget,
      }).p,
      PLAN,
      3,
    );
    expect(signalerBudget).not.toHaveBeenCalled();
    expect(leverBudget).toHaveBeenCalledTimes(1);
  });
});
