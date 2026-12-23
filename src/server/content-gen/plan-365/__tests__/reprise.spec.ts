/**
 * Plan 365 — aucun sujet ne passe à la trappe (reprise, budget, place du jour rendue, alerte).
 * Chaque cas de la cartographie a son test.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { STUCK_CLOSURE_PREFIX } from "../../recovery/backlog-recovery";
import {
  jourParis,
  sujetsDus,
  sujetsPerimes,
  SUJETS_PLAN_PAR_JOUR,
  tickPlan365,
  type PortsPlan365,
} from "../plan-365";
import {
  budgetPermetUnArticle,
  COUT_ARTICLE_ESTIME_USD,
  diagnostiquerJobPlan,
  ESSAIS_REPRISE_PLAN_MAX,
  jobsAReprendre,
  PREFIXE_CLOTURE_BALAYAGE,
  PREFIXE_INTERROMPU_FIGE,
  PREFIXE_REMISE_EN_JEU,
  type JobPlanVue,
} from "../reprise";
import { construireVuePlan365 } from "../vue-console";
import type { SujetPlan365 } from "../types";

function sujet(n: number, jour: string, extra: Partial<SujetPlan365> = {}): SujetPlan365 {
  return {
    n,
    jourCible: jour,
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
    ...extra,
  };
}
const PLAN = Array.from({ length: 12 }, (_, i) =>
  sujet(i + 1, `2026-12-${String(i + 1).padStart(2, "0")}`),
);

function job(id: string, over: Partial<JobPlanVue> = {}): JobPlanVue {
  return {
    id: `job-${id}`,
    idSujet: id,
    status: "failed",
    errorMessage: "Plafond du jour du contenu via Claude atteint",
    retryCount: 0,
    ...over,
  };
}

/** Monde simulé : compteur du jour atomique, jobs, budget, alertes. */
function monde(over: Partial<PortsPlan365> & { now?: string; jobs?: JobPlanVue[] } = {}) {
  const jobs = [...(over.jobs ?? [])];
  const cree: string[] = [];
  const repris: string[] = [];
  const alertes: string[] = [];
  const etat = { jour: "", n: 0, signature: null as string | null };
  let now = over.now ?? "2026-12-10T10:00:00Z";
  const p: PortsPlan365 = {
    env: { CONTENT_PLAN_365: "true" },
    maintenant: () => new Date(now),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => 0,
    identifiantsDejaEnfiles: async () => new Set([...cree, ...jobs.map((j) => j.idSujet)]),
    prendreVerrouJour: async (jour, max) => {
      if (etat.jour !== jour) {
        etat.jour = jour;
        etat.n = 1;
        return true;
      }
      if (etat.n >= max) return false;
      etat.n++;
      return true;
    },
    rendreVerrouJour: async (jour) => {
      if (etat.jour === jour) etat.n = Math.max(0, etat.n - 1);
    },
    articlesPublies: async () => [],
    ecarter: async () => undefined,
    enfiler: async (s) => {
      cree.push(s.id);
      return "enfile";
    },
    jobsPlanTermines: async () => jobs,
    reprendreJob: async (j) => {
      repris.push(j.idSujet);
      const i = jobs.findIndex((x) => x.id === j.id);
      if (i >= 0) jobs.splice(i, 1);
      return true;
    },
    remisEnJeu: async () => new Set(),
    budget: async () => "non_applicable",
    derniereSignatureAlerte: async () => etat.signature,
    alerter: async (sig, _r, jour) => {
      etat.signature = sig;
      alertes.push(`${jour}:${sig}`);
    },
    journal: () => undefined,
    ...over,
  };
  return {
    p,
    cree,
    repris,
    alertes,
    etat,
    jobs,
    aller: (iso: string) => {
      now = iso;
    },
  };
}

describe("diagnostiquerJobPlan — chaque cause d'interruption", () => {
  const cas: Array<[string, Partial<JobPlanVue>, boolean, string]> = [
    ["plafond de coût du jour", {}, true, "plafond"],
    [
      "plafond du mois",
      { errorMessage: "Plafond du mois du contenu via Claude atteint" },
      true,
      "plafond",
    ],
    [
      "plafond de l'équipe pendant l'écriture",
      { status: "cancelled", errorMessage: "Équipe éditoriale (plafond) : 3 $" },
      true,
      "plafond",
    ],
    [
      "réserve Qualiopi entamée (message réel du registre)",
      { errorMessage: "Réserve Qualiopi entamée : appel du contenu via Claude refusé" },
      true,
      "plafond",
    ],
    [
      "limite de relectures du jour (message réel)",
      { errorMessage: "Limite de relectures du jour atteinte" },
      true,
      "plafond",
    ],
    [
      "figé puis passé failed par le balayage",
      { errorMessage: `${PREFIXE_INTERROMPU_FIGE}resté queued sans exécutant`, retryCount: 4 },
      true,
      "interrompu_fige",
    ],
    ["crédit épuisé", { errorMessage: "insufficient_quota" }, true, "plafond"],
    [
      "panne API",
      { errorMessage: "OpenAI API error 503 service unavailable" },
      true,
      "panne_fournisseur",
    ],
    ["réseau", { errorMessage: "fetch failed ECONNRESET" }, true, "panne_fournisseur"],
    [
      "kill switch",
      { errorMessage: "Kill switch content-gen actif — job requeue" },
      true,
      "kill_switch",
    ],
    [
      "verrou de mot-clé",
      {
        status: "cancelled",
        errorMessage: "Keyword lock held by another worker (concurrent campaign): x",
      },
      true,
      "verrou_mot_cle",
    ],
    [
      "remis en jeu à la main",
      { errorMessage: `${PREFIXE_REMISE_EN_JEU}ancien` },
      true,
      "remis_en_jeu",
    ],
    [
      "échec inconnu, premier essai",
      { errorMessage: "boum", retryCount: 0 },
      true,
      "inconnu_reprenable",
    ],
    [
      "échec inconnu, essais d'inconnu épuisés",
      { errorMessage: "boum", retryCount: 2 },
      false,
      "echec_definitif",
    ],
    [
      "échec de qualité",
      { errorMessage: "aucun output valide après 3 itérations" },
      false,
      "echec_definitif",
    ],
    ["essais épuisés", { retryCount: ESSAIS_REPRISE_PLAN_MAX }, false, "essais_epuises"],
    [
      "clos par le balayage (essais)",
      { errorMessage: `${PREFIXE_CLOTURE_BALAYAGE}3 tentative(s)` },
      false,
      "essais_epuises",
    ],
    [
      "clos par le balayage (périmé)",
      { status: "cancelled", errorMessage: `${PREFIXE_CLOTURE_BALAYAGE}périmé` },
      false,
      "perime_clos",
    ],
    [
      "écarté avant écriture",
      { status: "cancelled", errorMessage: "plan365_doublon_publie: titre proche" },
      false,
      "ecarte_precontrole",
    ],
    [
      "doublon avant IA",
      { status: "cancelled", errorMessage: "Dedup pre-IA: similarité" },
      false,
      "doublon_avant_ia",
    ],
    [
      "annulé à la main",
      { status: "cancelled", errorMessage: "annulé par Will" },
      false,
      "annule_a_la_main",
    ],
  ];
  it.each(cas)("%s", (_nom, over, reprenable, categorie) => {
    const d = diagnostiquerJobPlan(job("C001", over));
    expect(d.reprenable).toBe(reprenable);
    expect(d.categorie).toBe(categorie);
    expect(d.raison.length).toBeGreaterThan(0);
  });

  it("le préfixe de clôture copié est identique à celui du balayage", () => {
    expect(PREFIXE_CLOTURE_BALAYAGE).toBe(STUCK_CLOSURE_PREFIX);
  });

  it("jobsAReprendre : dans l'ordre du plan, sans les bloqués", () => {
    const r = jobsAReprendre(
      [job("C005"), job("C002"), job("C003", { retryCount: 9 }), job("C001")],
      PLAN,
    );
    expect(r.map((j) => j.idSujet)).toEqual(["C001", "C002", "C005"]);
  });
});

describe("budgetPermetUnArticle", () => {
  it("assez de budget → ok ; non applicable → ok", () => {
    expect(budgetPermetUnArticle({ resteJourUsd: 5, resteMoisUsd: 50 }).ok).toBe(true);
    expect(budgetPermetUnArticle("non_applicable").ok).toBe(true);
  });
  it("jour trop juste, mois trop juste, illisible, NaN → reporté avec raison", () => {
    const j = budgetPermetUnArticle({
      resteJourUsd: COUT_ARTICLE_ESTIME_USD - 0.01,
      resteMoisUsd: 50,
    });
    expect(j).toMatchObject({ ok: false });
    expect(!j.ok && j.raison).toMatch(/jour/);
    const m = budgetPermetUnArticle({ resteJourUsd: 5, resteMoisUsd: 0.5 });
    expect(!m.ok && m.raison).toMatch(/mois/);
    expect(budgetPermetUnArticle(null).ok).toBe(false);
    expect(budgetPermetUnArticle({ resteJourUsd: Number.NaN, resteMoisUsd: 9 }).ok).toBe(false);
  });
});

describe("tickPlan365 — aucun sujet perdu", () => {
  it("plafond atteint AVANT : pas d'enfilement, pas de place prise, le sujet reste dû", async () => {
    const verrou = vi.fn(async () => true);
    const enfiler = vi.fn();
    const w = monde({
      budget: async () => ({ resteJourUsd: 0.2, resteMoisUsd: 80 }),
      prendreVerrouJour: verrou,
      enfiler,
    });
    expect(await tickPlan365(w.p, PLAN, 3)).toEqual({
      issue: "budget_insuffisant",
      placesConsommees: 0,
      detail: expect.stringMatching(/plafond du jour/),
    });
    expect(verrou).not.toHaveBeenCalled();
    expect(enfiler).not.toHaveBeenCalled();
    // Le plus ancien reste dû : il partira dès que le budget revient.
    expect(sujetsDus(PLAN, "2026-12-10", new Set())[0]!.id).toBe("C001");
  });

  it("budget illisible → reporté, jamais enfilé à l'aveugle", async () => {
    const enfiler = vi.fn();
    const w = monde({ budget: async () => null, enfiler });
    expect((await tickPlan365(w.p, PLAN, 3)).issue).toBe("budget_insuffisant");
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("plafond atteint APRÈS deux articles : les restants passent EN PREMIER le lendemain, les suivants se décalent", async () => {
    let reste = 9;
    const w = monde({
      now: "2026-12-04T10:00:00Z",
      budget: async () => ({ resteJourUsd: reste, resteMoisUsd: 99 }),
    });
    // Jour 4 : cinq sujets dus (C001..C004 + ...) mais budget pour deux seulement.
    expect((await tickPlan365(w.p, PLAN, 9)).id).toBe("C001");
    reste = 3.5; // un article de plus (estimé 3 $), pas deux
    expect((await tickPlan365(w.p, PLAN, 9)).id).toBe("C002");
    reste = 0.4;
    for (let i = 0; i < 5; i++) {
      expect((await tickPlan365(w.p, PLAN, 9)).issue).toBe("budget_insuffisant");
    }
    expect(w.cree).toEqual(["C001", "C002"]);
    // Lendemain, budget revenu : C003 et C004 (reportés) passent avant C005 (celui du jour).
    w.aller("2026-12-05T10:00:00Z");
    reste = 9;
    const ordre: string[] = [];
    for (let i = 0; i < SUJETS_PLAN_PAR_JOUR + 2; i++) {
      const r = await tickPlan365(w.p, PLAN, 9);
      if (r.id) ordre.push(r.id);
    }
    expect(ordre).toEqual(["C003", "C004", "C005"]);
    // Jamais plus de 5 par jour de Paris : trois seulement ici car rien d'autre n'est dû.
    expect(w.cree).toHaveLength(5);
  });

  it("jamais de rafale : 12 sujets dus, 5 au plus par jour, le plus ancien d'abord", async () => {
    const w = monde({ now: "2026-12-12T08:00:00Z" });
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) {
      const r = await tickPlan365(w.p, PLAN, 9);
      if (r.id) ids.push(r.id);
    }
    expect(ids).toEqual(["C001", "C002", "C003", "C004", "C005"]);
  });

  it("job interrompu par un plafond : repris EN PREMIER, avant tout sujet neuf", async () => {
    const w = monde({ jobs: [job("C002")] });
    const r = await tickPlan365(w.p, PLAN, 3);
    expect(r).toEqual({ issue: "repris", placesConsommees: 1, id: "C002" });
    expect(w.repris).toEqual(["C002"]);
    expect(w.cree).toEqual([]);
    // Au tick suivant, le sujet neuf (C001) part.
    expect((await tickPlan365(w.p, PLAN, 3)).id).toBe("C001");
  });

  it("la reprise prend une place du jour : reprises + neufs ≤ 5 par jour", async () => {
    const w = monde({ jobs: [job("C002"), job("C003"), job("C004")] });
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      const r = await tickPlan365(w.p, PLAN, 9);
      if (r.id) ids.push(r.id);
    }
    expect(ids).toHaveLength(SUJETS_PLAN_PAR_JOUR);
    expect(ids.slice(0, 3)).toEqual(["C002", "C003", "C004"]);
  });

  it("reprise sans budget : rien n'est relancé", async () => {
    const w = monde({
      jobs: [job("C002")],
      budget: async () => ({ resteJourUsd: 0, resteMoisUsd: 9 }),
    });
    expect((await tickPlan365(w.p, PLAN, 3)).issue).toBe("budget_insuffisant");
    expect(w.repris).toEqual([]);
  });

  it("job déjà en vol (reprendreJob = false) → on passe au sujet neuf, place non perdue", async () => {
    const w = monde({ jobs: [job("C002")], reprendreJob: async () => false });
    expect((await tickPlan365(w.p, PLAN, 3)).issue).toBe("enfile");
    expect(w.etat.n).toBe(1);
  });

  it("un job bloqué (essais épuisés) n'est jamais repris ; le suivant part", async () => {
    const w = monde({ jobs: [job("C001", { retryCount: ESSAIS_REPRISE_PLAN_MAX })] });
    const r = await tickPlan365(w.p, PLAN, 3);
    expect(r.issue).toBe("enfile");
    expect(w.repris).toEqual([]);
  });

  it("verrou du jour pris sans job créé : tous_ecartes → la place est RENDUE", async () => {
    const publies = PLAN.map((s) => ({ titre: s.question, slug: "x" }));
    const rendre = vi.fn(async () => undefined);
    const w = monde({ articlesPublies: async () => publies, rendreVerrouJour: rendre });
    expect((await tickPlan365(w.p, PLAN, 3)).issue).toBe("tous_ecartes");
    expect(rendre).toHaveBeenCalledWith("2026-12-10");
  });

  it("verrou pris puis course perdue sur la clé (deja_present) → place rendue", async () => {
    const w = monde({ enfiler: async () => "deja_present" });
    await tickPlan365(w.p, PLAN, 3);
    expect(w.etat.n).toBe(0);
  });

  it("verrou pris puis panne de la file → place rendue, l'erreur remonte", async () => {
    const w = monde({
      enfiler: async () => {
        throw new Error("redis");
      },
    });
    await expect(tickPlan365(w.p, PLAN, 3)).rejects.toThrow("redis");
    expect(w.etat.n).toBe(0);
  });

  it("restituer la place échoue : le tick n'échoue pas pour autant (journalisé)", async () => {
    const journal = vi.fn();
    const w = monde({
      enfiler: async () => "deja_present",
      rendreVerrouJour: async () => {
        throw new Error("db");
      },
      journal,
    });
    await expect(tickPlan365(w.p, PLAN, 3)).resolves.toMatchObject({ issue: "rien_a_faire" });
    expect(journal).toHaveBeenCalledWith("plan365_place_non_rendue", expect.anything());
  });

  it("panne API : un job transitoire échoué est repris, puis en cas de nouveaux échecs il devient visible", async () => {
    const j = job("C001", { errorMessage: "OpenAI API error 503" });
    expect(diagnostiquerJobPlan(j).reprenable).toBe(true);
    expect(diagnostiquerJobPlan({ ...j, retryCount: ESSAIS_REPRISE_PLAN_MAX }).reprenable).toBe(
      false,
    );
  });

  it("file de relecture pleine / kill switch (tick non lancé) : rien n'est consommé, les sujets restent dus", async () => {
    const enfiler = vi.fn();
    const w = monde({ compterEnAttenteRelecture: async () => 10, enfiler });
    expect((await tickPlan365(w.p, PLAN, 3)).issue).toBe("file_relecture_pleine");
    expect(enfiler).not.toHaveBeenCalled();
    expect(sujetsDus(PLAN, "2026-12-10", new Set())).toHaveLength(10);
  });
});

describe("titre daté périmé : visible, jamais jeté", () => {
  const s = sujet(1, "2026-12-01", { titreDate: true });
  it("sort des dus après 14 jours mais apparaît dans sujetsPerimes", () => {
    expect(sujetsDus([s], "2026-12-16", new Set())).toHaveLength(0);
    expect(sujetsPerimes([s], "2026-12-16", new Set()).map((x) => x.id)).toEqual(["C001"]);
    expect(sujetsPerimes([s], "2026-12-15", new Set())).toHaveLength(0);
  });
  it("remis en jeu : redevient dû et quitte la liste des périmés", () => {
    const remis = new Set(["C001"]);
    expect(sujetsDus([s], "2026-12-16", new Set(), remis)).toHaveLength(1);
    expect(sujetsPerimes([s], "2026-12-16", new Set(), remis)).toHaveLength(0);
  });
  it("un tick avec un sujet périmé ET rien d'autre alerte (il n'est pas silencieux)", async () => {
    const w = monde({ now: "2026-12-30T10:00:00Z" });
    await tickPlan365(w.p, [s], 3);
    expect(w.alertes).toHaveLength(1);
  });
});

describe("alerte « sujets reportés »", () => {
  it("une seule alerte par jour tant que bloqués et périmés ne changent pas, malgré les sujets enfilés", async () => {
    const w = monde({ jobs: [job("C001", { retryCount: 9 })] });
    for (let i = 0; i < 4; i++) await tickPlan365(w.p, PLAN, 3);
    expect(w.cree.length).toBeGreaterThan(1);
    expect(w.alertes).toHaveLength(1);
  });

  it("une alerte de plus quand un nouveau sujet se bloque, et le lendemain", async () => {
    const w = monde({ jobs: [job("C001", { retryCount: 9 })] });
    await tickPlan365(w.p, PLAN, 3);
    w.jobs.push(job("C002", { retryCount: 9 }));
    await tickPlan365(w.p, PLAN, 3);
    expect(w.alertes).toHaveLength(2);
    w.aller("2026-12-11T10:00:00Z");
    await tickPlan365(w.p, PLAN, 3);
    expect(w.alertes).toHaveLength(3);
  });

  it("rien de reporté, rien de bloqué : silence", async () => {
    const w = monde({ now: "2026-12-01T10:00:00Z" });
    await tickPlan365(w.p, PLAN, 3);
    expect(w.alertes).toEqual([]);
  });

  it("une panne d'alerte ne fait jamais échouer le tick", async () => {
    const w = monde({
      jobs: [job("C001", { retryCount: 9 })],
      alerter: async () => {
        throw new Error("telegram");
      },
    });
    await expect(tickPlan365(w.p, PLAN, 3)).resolves.toBeDefined();
  });

  it("éteint : aucune lecture, aucune alerte", async () => {
    const w = monde({ env: {} });
    await tickPlan365(w.p, PLAN, 3);
    expect(w.alertes).toEqual([]);
  });
});

describe("vue de la console", () => {
  const maintenant = new Date("2026-12-10T10:00:00Z");
  const jobs = [
    job("C002"),
    job("C003", { retryCount: 9 }),
    job("C004", { status: "cancelled", errorMessage: "plan365_regle_de_marque: ville" }),
  ];
  const vue = construireVuePlan365({
    plan: PLAN,
    jobs,
    dejaEnfiles: new Set(jobs.map((j) => j.idSujet)),
    remisEnJeu: new Set(),
    maintenant,
  });
  it("sépare reprise automatique, bloqués (avec raison) et reportés", () => {
    expect(vue.jour).toBe(jourParis(maintenant));
    expect(vue.enReprise.map((l) => l.id)).toEqual(["C002"]);
    expect(vue.bloques.map((l) => l.id)).toEqual(["C003", "C004"]);
    expect(vue.bloques.every((l) => l.raison.length > 0 && l.jobId.length > 0)).toBe(true);
    expect(vue.reportes.map((l) => l.id)).toEqual(["C001", "C005", "C006", "C007", "C008", "C009"]);
    expect(vue.reportes[0]!.joursDeRetard).toBe(9);
  });
});
