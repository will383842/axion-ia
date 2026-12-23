/**
 * C20 : préparation de 5 articles par jour. Étalement (éteint par défaut), échec isolé d'un sujet,
 * et réglages cibles (30 $ par jour) simulés sans rien allumer.
 */
import { describe, expect, it, vi } from "vitest";
import { lireReglageChaine } from "../../chaine/journee";
import { alerterSujetsEnErreur, ErreurSujetIsole } from "../erreur-sujet";
import { ENV_PLAN_365_ETALEMENT, etalementPlan365Allume, placesOuvertes } from "../etalement";
import { construireInstantane } from "../instantane-drapeaux";
import { tickPlan365, type PortsPlan365 } from "../plan-365";
import type { JobPlanVue } from "../reprise";
import type { SujetPlan365 } from "../types";
import { plafondEffectifPlan, voieSuivie } from "../voie-et-plafond";

const H = 3_600_000;
const ETALE = { CONTENT_PLAN_365: "true", [ENV_PLAN_365_ETALEMENT]: "true" };
const SANS_ETALEMENT = { CONTENT_PLAN_365: "true" };

const PLAN: ReadonlyArray<SujetPlan365> = Array.from({ length: 12 }, (_, i) => ({
  n: i + 1,
  jourCible: `2026-12-${String(i + 1).padStart(2, "0")}`,
  id: `C${String(i + 1).padStart(3, "0")}`,
  question: `Comment former une équipe à l'IA, sujet numéro ${i + 1} ?`,
  motCle: `former équipe ia ${i + 1}`,
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
}));

/** Compteur du jour atomique, comme en base ; l'heure se règle par `aller`. */
function monde(over: Partial<PortsPlan365> = {}, jobs: JobPlanVue[] = []) {
  const cree: string[] = [];
  const journal = vi.fn();
  const etat = { jour: "", n: 0, now: "2026-12-14T23:00:00Z" };
  const p: PortsPlan365 = {
    env: SANS_ETALEMENT,
    maintenant: () => new Date(etat.now),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => cree.length,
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
    rendreVerrouJour: async () => {
      etat.n = Math.max(0, etat.n - 1);
    },
    articlesPublies: async () => [],
    ecarter: async () => undefined,
    enfiler: async (s) => {
      cree.push(s.id);
      return "enfile";
    },
    jobsPlanTermines: async () => jobs,
    reprendreJob: async (j) => {
      jobs.splice(
        jobs.findIndex((x) => x.id === j.id),
        1,
      );
      return true;
    },
    remisEnJeu: async () => new Set(),
    budget: async () => "non_applicable",
    derniereSignatureAlerte: async () => null,
    alerter: async () => undefined,
    journal,
    ...over,
  };
  return { p, cree, journal, etat, aller: (iso: string) => (etat.now = iso) };
}

/** Un tick toutes les 15 min sur la journée de Paris du 15/12 ; rend les heures de Paris de départ. */
async function journee(w: ReturnType<typeof monde>, ticks = 96): Promise<number[]> {
  const minuit = Date.parse("2026-12-14T23:00:00Z");
  const departs: number[] = [];
  for (let i = 0; i < ticks; i++) {
    w.aller(new Date(minuit + i * 15 * 60_000).toISOString());
    const r = await tickPlan365(w.p, PLAN, 20);
    if (r.placesConsommees === 1) departs.push(i / 4);
  }
  return departs;
}

describe("étalement des sujets du jour", () => {
  it("éteint par défaut ; seul « true » exact l'allume", () => {
    for (const v of [undefined, "", "TRUE", " true", "1"]) {
      expect(etalementPlan365Allume({ [ENV_PLAN_365_ETALEMENT]: v }), String(v)).toBe(false);
    }
    expect(etalementPlan365Allume(ETALE)).toBe(true);
    expect(placesOuvertes({}, 5, 0)).toBe(5);
  });

  it("allumé : ouvre les places une à une, jamais plus que la cadence", () => {
    const a = (h: number) => placesOuvertes(ETALE, 5, h * H);
    expect([0, 0.25, 4.75, 5, 9.75, 14.5, 19.25, 24, 25].map(a)).toEqual([
      0, 1, 1, 2, 3, 4, 5, 5, 5,
    ]);
  });

  it("éteint : 5 départs de suite (comportement d'avant, inchangé)", async () => {
    expect(await journee(monde())).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it("allumé : 5 départs sur la journée, espacés d'au moins 4 h", async () => {
    const departs = await journee(monde({ env: ETALE }));
    expect(departs).toHaveLength(5);
    for (let i = 1; i < departs.length; i++) {
      expect(departs[i]! - departs[i - 1]!).toBeGreaterThanOrEqual(4);
    }
  });

  it("allumé : les reprises sont espacées aussi, et l'attente a son issue", async () => {
    const jobs = ["C001", "C002"].map((idSujet) => ({
      id: `job-${idSujet}`,
      idSujet,
      status: "failed",
      errorMessage: "OpenAI API error 503",
      retryCount: 0,
    }));
    const w = monde({ env: ETALE }, jobs);
    w.aller("2026-12-15T00:00:00Z"); // 1 h à Paris : une seule place ouverte
    expect((await tickPlan365(w.p, PLAN, 20)).issue).toBe("repris");
    const r = await tickPlan365(w.p, PLAN, 20);
    expect(r).toMatchObject({ issue: "etalement", placesConsommees: 0 });
    expect(r.detail).toContain("1 place(s) ouverte(s) à cette heure sur 5");
    expect(jobs).toHaveLength(1);
  });
});

describe("un échec isolé ne bloque pas les autres sujets", () => {
  const isole = (id: string) => new ErreurSujetIsole(id, new Error("ligne refusée"));

  it("création du premier sujet en échec : le suivant part, l'échec est journalisé", async () => {
    const enfiler = vi.fn(async (s: SujetPlan365) => {
      if (s.id === "C001") throw isole(s.id);
      return "enfile" as const;
    });
    const w = monde({ enfiler });
    expect(await tickPlan365(w.p, PLAN, 20)).toMatchObject({ issue: "enfile", id: "C002" });
    expect(w.etat.n).toBe(1);
    expect(w.journal).toHaveBeenCalledWith(
      "plan365_sujet_en_erreur",
      expect.objectContaining({ id: "C001" }),
    );
  });

  it("reprise qui lève : le sujet neuf part quand même", async () => {
    const job: JobPlanVue = {
      id: "job-C001",
      idSujet: "C001",
      status: "failed",
      errorMessage: "OpenAI API error 503",
      retryCount: 0,
    };
    const w = monde(
      {
        reprendreJob: async () => {
          throw isole("C001");
        },
      },
      [job],
    );
    expect(await tickPlan365(w.p, PLAN, 20)).toMatchObject({ issue: "enfile", id: "C002" });
  });

  it("reprise : panne de la file, arrêt au premier job, place rendue, aucun sujet neuf créé", async () => {
    const jobs = ["C001", "C002"].map((idSujet) => ({
      id: `job-${idSujet}`,
      idSujet,
      status: "failed",
      errorMessage: "OpenAI API error 503",
      retryCount: 0,
    }));
    const reprendreJob = vi.fn(async () => {
      throw new Error("redis");
    });
    const w = monde({ reprendreJob }, jobs);
    await expect(tickPlan365(w.p, PLAN, 20)).rejects.toThrow("redis");
    expect(reprendreJob).toHaveBeenCalledTimes(1);
    expect(w.cree).toHaveLength(0);
    expect(w.etat.n).toBe(0);
  });

  it("écart d'un sujet en échec : on passe au suivant", async () => {
    const w = monde({
      articlesPublies: async () => [{ titre: PLAN[0]!.question, slug: "x" }],
      ecarter: async () => {
        throw new Error("base");
      },
    });
    // Titres d'essai presque identiques : tous sont des doublons, donc rien ne part et l'erreur remonte.
    await expect(tickPlan365(w.p, PLAN, 20)).rejects.toThrow("base");
    expect(w.journal).toHaveBeenCalledTimes(3);
    expect(w.etat.n).toBe(0);
  });

  it("panne de la file (ligne déjà écrite) : arrêt au premier sujet, place rendue", async () => {
    const enfiler = vi.fn(async () => {
      throw new Error("redis");
    });
    const w = monde({ enfiler });
    await expect(tickPlan365(w.p, PLAN, 20)).rejects.toThrow("redis");
    expect(enfiler).toHaveBeenCalledTimes(1);
    expect(w.etat.n).toBe(0);
  });
});

describe("un sujet en erreur durable reste visible", () => {
  const echecSurLePremier = () => {
    let n = 0;
    return monde({
      enfiler: async (s) => {
        if (n++ === 0) throw new ErreurSujetIsole(s.id, new Error("base"));
        return "enfile";
      },
    });
  };

  it("son identifiant est dans le détail de l'issue", async () => {
    const r = await tickPlan365(echecSurLePremier().p, PLAN, 20);
    expect(r.issue).toBe("enfile");
    expect(r.sujetsEnErreur).toHaveLength(1);
    expect(r.detail).toBe(`sujet(s) en erreur : ${r.sujetsEnErreur![0]}`);
    expect(r.sujetsEnErreur![0]).not.toBe(r.id);
  });

  it("alerte au plus une fois par jour, et ne fait jamais échouer le tick", async () => {
    const poses = new Set<string>();
    const capturer = vi.fn();
    const deps = {
      poserMarqueur: async (cle: string) => {
        if (poses.has(cle)) return false;
        poses.add(cle);
        return true;
      },
      capturer,
    };
    await alerterSujetsEnErreur(undefined, "2026-12-15", deps);
    await alerterSujetsEnErreur(["C001"], "2026-12-15", deps);
    await alerterSujetsEnErreur(["C001"], "2026-12-15", deps);
    expect(capturer).toHaveBeenCalledTimes(1);
    expect(String(capturer.mock.calls[0]![0])).toContain("C001");
    await alerterSujetsEnErreur(["C001"], "2026-12-16", deps);
    expect(capturer).toHaveBeenCalledTimes(2);
    vi.spyOn(console, "warn").mockImplementationOnce(() => undefined);
    await expect(
      alerterSujetsEnErreur(["C001"], "2026-12-17", {
        poserMarqueur: async () => {
          throw new Error("redis");
        },
        capturer,
      }),
    ).resolves.toBeUndefined();
  });
});

describe("instantané des drapeaux", () => {
  it("la console voit si l'étalement est allumé", () => {
    const i = construireInstantane(ETALE, new Date());
    expect(i.drapeaux[ENV_PLAN_365_ETALEMENT]).toBe("true");
    expect(construireInstantane({}, new Date()).drapeaux[ENV_PLAN_365_ETALEMENT]).toBe("false");
  });
});

describe("5 par jour : quels réglages le permettent (simulation, rien n'est allumé)", () => {
  const roles = ["STRATEG", "COLLECTEUR", "REDACTEUR", "EXPERT", "VERIFICATEUR", "EDITEUR"];
  const env = Object.fromEntries([
    ["CONTENT_CHAINE_EDITORIALE", "true"],
    ...roles.map((r) => [`CONTENT_CHAINE_ROLE_${r}`, "true"]),
  ]) as Record<string, string>;
  const cible = (contenusApiParJour?: number, publicationParJour = 5, budgetUsd = 30) => {
    const reglageChaine = lireReglageChaine({
      actif: true,
      ...(contenusApiParJour === undefined ? {} : { contenusApiParJour }),
    });
    return plafondEffectifPlan({
      parJourPlan: 5,
      generation: 20,
      budgetUsd,
      relectureObligatoire: false,
      articlesMaxJourSousRelecture: 3,
      voie: voieSuivie(env, reglageChaine),
      reglageChaine,
      enAttenteRelecture: 0,
      publicationAutoAllumee: true,
      publicationParJour,
    });
  };

  it("30 $ par jour, voie API à 5, publication à 5 : 5 par jour", () => {
    expect(cible(5).effectif).toBe(5);
  });
  it("voie API laissée à son défaut : 2 par jour", () => {
    expect(cible().effectif).toBe(2);
  });
  it("plafond de sécurité de la porte laissé à 3 : 3 publiés par jour", () => {
    expect(cible(5, 3).effectif).toBe(3);
  });
  it("budget du jour laissé à 15 $ : 4 par jour", () => {
    expect(cible(5, 5, 15).effectif).toBe(4);
  });
});
