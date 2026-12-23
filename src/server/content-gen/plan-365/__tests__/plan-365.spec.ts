import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  chargeUtilePlan365,
  debutJourParis,
  debutMoisParisPlan365,
  cleIdempotencePlan365,
  jourParis,
  plan365Allume,
  preControleSujet,
  sujetsDus,
  cadencePlan365,
  SUJETS_PLAN_PAR_JOUR,
  tickPlan365,
  type PortsPlan365,
} from "../plan-365";
import type { SujetPlan365 } from "../types";
import { PLAN_COMPLET } from "../plan-complet";
import { appliquerJoursDeplaces } from "../jours-deplaces";
import { plusJours } from "../jours-calendrier";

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

function ports(over: Partial<PortsPlan365> & { now?: string; faits?: string[] } = {}) {
  const faits = new Set(over.faits ?? []);
  const enfiles: string[] = [];
  const p: PortsPlan365 = {
    env: { CONTENT_PLAN_365: "true" },
    maintenant: () => new Date(over.now ?? "2026-12-10T10:00:00Z"),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => enfiles.length,
    identifiantsDejaEnfiles: async () => new Set([...faits, ...enfiles]),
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

describe("plan365Allume", () => {
  it("seul « true » exact allume", () => {
    expect(plan365Allume({ CONTENT_PLAN_365: "true" })).toBe(true);
    for (const v of [undefined, "", "TRUE", " true", "true ", "1", "yes", "false"]) {
      expect(plan365Allume({ CONTENT_PLAN_365: v }), String(v)).toBe(false);
    }
  });
});

describe("SUJETS_PLAN_PAR_JOUR", () => {
  it("vaut 5 et le verrou est demandé avec ce maximum", async () => {
    expect(SUJETS_PLAN_PAR_JOUR).toBe(5);
    const verrou = vi.fn(async () => true);
    const { p } = ports({ prendreVerrouJour: verrou });
    await tickPlan365(p, PLAN, 3);
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 5);
  });
});

describe("B4 : cadence réglable, défaut inchangé", () => {
  it("défaut : 5 par jour, 0 jour d'avance ; valeurs invalides = défaut", () => {
    expect(cadencePlan365({})).toEqual({ parJour: 5, avanceJours: 0 });
    expect(
      cadencePlan365({ CONTENT_PLAN_365_PAR_JOUR: "abc", CONTENT_PLAN_365_AVANCE_JOURS: "-2" }),
    ).toEqual({ parJour: 5, avanceJours: 0 });
    expect(cadencePlan365({ CONTENT_PLAN_365_PAR_JOUR: "999" }).parJour).toBe(5);
  });
  it("réglée à 12 par jour et 3 jours d'avance", async () => {
    expect(
      cadencePlan365({ CONTENT_PLAN_365_PAR_JOUR: "12", CONTENT_PLAN_365_AVANCE_JOURS: "3" }),
    ).toEqual({ parJour: 12, avanceJours: 3 });
    const verrou = vi.fn(async () => true);
    const { p } = ports({ prendreVerrouJour: verrou });
    await tickPlan365(
      { ...p, env: { CONTENT_PLAN_365: "true", CONTENT_PLAN_365_PAR_JOUR: "12" } },
      PLAN,
      3,
    );
    expect(verrou).toHaveBeenCalledWith("2026-12-10", 12);
  });
  it("sujets à venir : dus seulement si l'avance le demande", () => {
    const s = sujet(1, "2026-12-12");
    expect(sujetsDus([s], "2026-12-10", new Set())).toHaveLength(0);
    expect(sujetsDus([s], "2026-12-10", new Set(), new Set(), 2)).toHaveLength(1);
    expect(sujetsDus([s], "2026-12-10", new Set(), new Set(), 1)).toHaveLength(0);
  });
  it("tick : un sujet à venir est enfilé quand l'avance est réglée, jamais par défaut", async () => {
    const futur = [sujet(1, "2026-12-11")];
    const a = ports();
    expect((await tickPlan365(a.p, futur, 3)).issue).toBe("rien_a_faire");
    const b = ports();
    const r = await tickPlan365(
      { ...b.p, env: { CONTENT_PLAN_365: "true", CONTENT_PLAN_365_AVANCE_JOURS: "1" } },
      futur,
      3,
    );
    expect(r.issue).toBe("enfile");
  });
});

describe("tickPlan365", () => {
  it("éteint : aucun port n'est appelé", async () => {
    const boom = () => {
      throw new Error("port appelé alors que le plan est éteint");
    };
    const { p } = ports({
      env: {},
      maintenant: boom,
      compterEnAttenteRelecture: boom,
      compterPlanCreesDepuis: boom,
      identifiantsDejaEnfiles: boom,
      prendreVerrouJour: boom,
      articlesPublies: boom,
      ecarter: boom,
      enfiler: boom,
    });
    expect(await tickPlan365(p, PLAN, 3)).toEqual({ issue: "eteint", placesConsommees: 0 });
  });

  it.each([0, Number.NaN, -2])(
    "placesDuJour=%s → pas_de_place, aucune écriture",
    async (places) => {
      const enfiler = vi.fn();
      const verrou = vi.fn();
      const { p } = ports({ enfiler, prendreVerrouJour: verrou });
      expect((await tickPlan365(p, PLAN, places)).issue).toBe("pas_de_place");
      expect(enfiler).not.toHaveBeenCalled();
      expect(verrou).not.toHaveBeenCalled();
    },
  );

  it("file de relecture à 10 → file_relecture_pleine", async () => {
    const enfiler = vi.fn();
    const { p } = ports({ compterEnAttenteRelecture: async () => 10, enfiler });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("file_relecture_pleine");
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("10 jobs hors plan en attente : le tick enfile et une seule alerte « file » part", async () => {
    const alertes: Array<{ signature: string; fileRelectureTotale?: number | undefined }> = [];
    let derniere: string | null = null;
    const enfiler = vi.fn(async () => "enfile" as const);
    const { p } = ports({
      compterFileRelectureTotale: async () => 10,
      derniereSignatureAlerte: async () => derniere,
      alerter: async (signature, resume) => {
        derniere = signature;
        alertes.push({ signature, fileRelectureTotale: resume.fileRelectureTotale });
      },
      enfiler,
    });
    expect((await tickPlan365(p, [PLAN[0]!], 3)).issue).toBe("enfile");
    expect((await tickPlan365(p, [PLAN[0]!], 3)).issue).not.toBe("file_relecture_pleine");
    expect(alertes).toHaveLength(1);
    expect(alertes[0]!.fileRelectureTotale).toBe(10);
  });

  it("déjà cinq sujets aujourd'hui → deja_fait_aujourdhui malgré dix sujets dus", async () => {
    const enfiler = vi.fn();
    const { p } = ports({ compterPlanCreesDepuis: async () => 5, enfiler });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("deja_fait_aujourdhui");
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("rattrapage : cinq sujets au plus par jour, le plus ancien d'abord", async () => {
    // Le compteur du jour est remis à zéro à chaque nouvelle journée.
    const crees: { id: string; jour: string }[] = [];
    const base = (now: string) =>
      ports({
        now,
        compterPlanCreesDepuis: async () =>
          crees.filter((c) => c.jour === jourParis(new Date(now))).length,
        identifiantsDejaEnfiles: async () => new Set(crees.map((c) => c.id)),
        enfiler: async (s) => {
          crees.push({ id: s.id, jour: jourParis(new Date(now)) });
          return "enfile";
        },
      }).p;
    const r1 = await tickPlan365(base("2026-12-10T10:00:00Z"), PLAN, 3);
    expect(r1).toEqual({ issue: "enfile", placesConsommees: 1, id: "C001" });
    // Quatre autres ticks le même jour : cinq sujets en tout, jamais le même deux fois.
    for (const h of ["10:15", "10:30", "10:45", "11:00"]) {
      expect((await tickPlan365(base(`2026-12-10T${h}:00Z`), PLAN, 3)).issue).toBe("enfile");
    }
    expect((await tickPlan365(base("2026-12-10T11:15:00Z"), PLAN, 3)).issue).toBe(
      "deja_fait_aujourdhui",
    );
    expect((await tickPlan365(base("2026-12-11T10:00:00Z"), PLAN, 3)).id).toBe("C006");
    expect(crees.map((c) => c.id)).toEqual(["C001", "C002", "C003", "C004", "C005", "C006"]);
  });

  it("un sujet déjà enfilé (tous statuts) n'est jamais repris", async () => {
    const { p, enfiles } = ports({ faits: ["C001", "C002", "C003"], now: "2026-12-05T10:00:00Z" });
    const r = await tickPlan365(p, PLAN, 3);
    expect(r.issue).toBe("enfile");
    expect(r.id).toBe("C004");
    expect(enfiles).toEqual(["C004"]);
  });

  it("rien de dû → rien_a_faire, verrou non pris", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({ now: "2026-11-30T10:00:00Z", prendreVerrouJour: verrou });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("rien_a_faire");
    expect(verrou).not.toHaveBeenCalled();
  });

  it("enfiler rend deja_present → aucune place consommée", async () => {
    const { p } = ports({ enfiler: async () => "deja_present" });
    expect((await tickPlan365(p, PLAN, 3)).placesConsommees).toBe(0);
  });

  it("verrou perdu → aucun enfiler", async () => {
    const enfiler = vi.fn();
    const { p } = ports({ prendreVerrouJour: async () => false, enfiler });
    expect((await tickPlan365(p, PLAN, 3)).issue).toBe("verrou_perdu");
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("D2 : la lecture des articles publiés échoue → le verrou du jour n'est pas pris", async () => {
    const verrou = vi.fn(async () => true);
    const { p } = ports({
      prendreVerrouJour: verrou,
      articlesPublies: async () => {
        throw new Error("db");
      },
    });
    await expect(tickPlan365(p, PLAN, 3)).rejects.toThrow("db");
    expect(verrou).not.toHaveBeenCalled();
  });

  it("une panne d'enfilage fait lever le tick ET rend la place du jour (aucun sujet perdu)", async () => {
    const rendre = vi.fn(async () => undefined);
    const { p } = ports({
      rendreVerrouJour: rendre,
      enfiler: async () => {
        throw new Error("redis");
      },
    });
    await expect(tickPlan365(p, PLAN, 3)).rejects.toThrow("redis");
    expect(rendre).toHaveBeenCalledWith("2026-12-10");
  });

  it("une erreur de lecture des articles publiés n'enfile rien (fermé)", async () => {
    const enfiler = vi.fn();
    const { p } = ports({
      articlesPublies: async () => {
        throw new Error("db");
      },
      enfiler,
    });
    await expect(tickPlan365(p, PLAN, 3)).rejects.toThrow("db");
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("trois sujets écartés de suite → tous_ecartes, trois ecarter, aucun enfiler", async () => {
    const ecarter = vi.fn(async () => undefined);
    const enfiler = vi.fn();
    const publies = PLAN.map((s) => ({ titre: s.question, slug: "x" }));
    const { p } = ports({ articlesPublies: async () => publies, ecarter, enfiler });
    const r = await tickPlan365(p, PLAN, 3);
    expect(r).toEqual({ issue: "tous_ecartes", placesConsommees: 0 });
    expect(ecarter).toHaveBeenCalledTimes(3);
    expect(enfiler).not.toHaveBeenCalled();
  });

  it("un sujet écarté puis un sujet sain : le sain est enfilé", async () => {
    const ecarter = vi.fn(async () => undefined);
    const plan = [
      sujet(1, "2026-12-01", {
        question: "Quels outils d'IA pour la comptabilité d'une TPE ?",
        motCle: "outils ia comptabilité",
      }),
      sujet(2, "2026-12-02", {
        question: "Faut-il écrire une charte de l'IA pour dix salariés ?",
        motCle: "charte ia salariés",
      }),
    ];
    const { p, enfiles } = ports({
      articlesPublies: async () => [{ titre: plan[0]!.question, slug: "x" }],
      ecarter,
    });
    const r = await tickPlan365(p, plan, 3);
    expect(ecarter).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ issue: "enfile", placesConsommees: 1, id: "C002" });
    expect(enfiles).toEqual(["C002"]);
  });
});

describe("jourParis / bascule de jour", () => {
  it("heure d'hiver et d'été", () => {
    expect(jourParis(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
    expect(jourParis(new Date("2027-06-30T22:30:00Z"))).toBe("2027-07-01");
  });
});

describe("debutJourParis", () => {
  it("minuit de Paris en instant UTC, hiver et été", () => {
    expect(debutJourParis(new Date("2026-12-02T10:00:00Z")).toISOString()).toBe(
      "2026-12-01T23:00:00.000Z",
    );
    expect(debutJourParis(new Date("2027-07-01T10:00:00Z")).toISOString()).toBe(
      "2027-06-30T22:00:00.000Z",
    );
    expect(debutJourParis(new Date("2026-12-01T23:30:00Z")).toISOString()).toBe(
      "2026-12-01T23:00:00.000Z",
    );
  });
});

describe("sujetsDus : volumes de recherche (F158)", () => {
  const a = sujet(1, "2026-12-01", { motCle: "alpha" });
  const b = sujet(2, "2026-12-01", { motCle: "beta" });
  const c = sujet(3, "2026-12-02", { motCle: "gamma" });
  const ids = (l: ReadonlyArray<SujetPlan365>) => l.map((x) => x.id);
  it("sans volumes ou carte vide : ordre d'avant (jour cible puis n)", () => {
    const plan = [c, b, a];
    const ref = ["C001", "C002", "C003"];
    expect(ids(sujetsDus(plan, "2026-12-10", new Set()))).toEqual(ref);
    expect(ids(sujetsDus(plan, "2026-12-10", new Set(), new Set(), 0, new Map()))).toEqual(ref);
  });
  it("départage seulement dans le même jour ; un sujet du lendemain ne passe jamais devant", () => {
    const v = new Map([
      ["beta", 50],
      ["gamma", 99_999],
    ]);
    expect(ids(sujetsDus([c, b, a], "2026-12-10", new Set(), new Set(), 0, v))).toEqual([
      "C002",
      "C001",
      "C003",
    ]);
  });
  it("la liste prioritaire 2027 reste devant", () => {
    const p = sujet(9, "2026-12-05", { motCle: "prio", prioritaire: true });
    const v = new Map([["beta", 500]]);
    expect(ids(sujetsDus([b, p, a], "2026-12-10", new Set(), new Set(), 0, v))[0]).toBe("C009");
  });
});

describe("sujetsDus : péremption d'un titre daté déplacé", () => {
  it("se compte depuis la date d'origine du plan, pas la date déplacée", () => {
    const origine = PLAN_COMPLET[0]!;
    // Déplacé 30 jours après son origine : toujours périmé, le déplacement ne rafraîchit rien.
    const [deplace] = appliquerJoursDeplaces(
      [{ ...origine, titreDate: true }],
      new Map([[origine.id, plusJours(origine.jourCible, 30)]]),
    ) as [SujetPlan365];
    const aujourdhui = plusJours(origine.jourCible, 31);
    expect(sujetsDus([deplace], aujourdhui, new Set())).toHaveLength(0);
    // Sans déplacement, à 14 jours de l'origine : encore dû.
    const intact = { ...origine, titreDate: true };
    expect(sujetsDus([intact], plusJours(origine.jourCible, 14), new Set())).toHaveLength(1);
  });
});

describe("sujetsDus", () => {
  it("titre daté : sauté à 15 jours de retard, pris à 14", () => {
    const s = sujet(1, "2026-12-01", { titreDate: true });
    expect(sujetsDus([s], "2026-12-15", new Set())).toHaveLength(1);
    expect(sujetsDus([s], "2026-12-16", new Set())).toHaveLength(0);
  });
  it("sans date : jamais périmé ; ordre croissant ; exclut les déjà enfilés", () => {
    const a = sujet(2, "2026-12-02");
    const b = sujet(1, "2026-12-01");
    const c = sujet(3, "2026-12-30");
    expect(sujetsDus([a, b, c], "2027-03-01", new Set()).map((s) => s.id)).toEqual([
      "C001",
      "C002",
      "C003",
    ]);
    expect(sujetsDus([a, b, c], "2027-03-01", new Set(["C001"])).map((s) => s.id)).toEqual([
      "C002",
      "C003",
    ]);
    expect(sujetsDus([a, b, c], "2026-12-02", new Set()).map((s) => s.id)).toEqual([
      "C001",
      "C002",
    ]);
  });
});

describe("preControleSujet", () => {
  const opts = { financementPublicAutorise: false };
  it("sans_lien_ia n'écarte pas", () => {
    const s = sujet(1, "2026-12-01", {
      question: "Comment réduire les retards de livraison ?",
      motCle: "retards de livraison",
    });
    expect(preControleSujet(s, [], opts)).toBeNull();
  });
  it("un sujet hors cible écarte (règle de marque)", () => {
    const s = sujet(1, "2026-12-01", {
      question: "Comment l'IA sert-elle une maison de luxe ?",
      motCle: "IA maison de luxe",
    });
    expect(preControleSujet(s, [], opts)?.code).toBe("regle_de_marque");
  });
  it("Grenoble, le siège, n'écarte plus un sujet", () => {
    const s = sujet(1, "2026-12-01", {
      question: "Une PME de Grenoble peut-elle utiliser l'IA ?",
      motCle: "IA PME Grenoble",
    });
    expect(preControleSujet(s, [], opts)).toBeNull();
  });
  it("un titre publié identique écarte (doublon)", () => {
    const s = sujet(1, "2026-12-01");
    expect(preControleSujet(s, [{ titre: s.question, slug: "autre" }], opts)?.code).toBe(
      "doublon_publie",
    );
  });
  it("un mot-clé contenu en entier dans un slug écarte", () => {
    const s = sujet(1, "2026-12-01", { motCle: "former équipe ia" });
    expect(
      preControleSujet(
        s,
        [{ titre: "Autre titre sans rapport", slug: "guide-former-equipe-ia-2026" }],
        opts,
      )?.code,
    ).toBe("doublon_publie");
  });
  it("un titre identique à une question de la FAQ publiée est refusé (doublon_publie)", () => {
    const s = sujet(1, "2026-12-01");
    const r = preControleSujet(s, [], {
      ...opts,
      autresPages: [{ titre: s.question, slug: "faq-former-equipe", genre: "faq" }],
    });
    expect(r?.code).toBe("doublon_publie");
    expect(r?.detail).toContain("FAQ");
  });
  it("un titre identique à un terme du glossaire ou à un guide est refusé", () => {
    const g = sujet(2, "2026-12-02", { question: "Qu'est-ce que le RAG ?", motCle: "rag" });
    expect(
      preControleSujet(g, [], {
        ...opts,
        autresPages: [{ titre: "Qu'est-ce que le RAG ?", slug: "", genre: "glossaire" }],
      })?.code,
    ).toBe("doublon_publie");
    const u = sujet(3, "2026-12-03", { question: "Guide IA entreprise", motCle: "guide ia" });
    expect(
      preControleSujet(u, [], {
        ...opts,
        autresPages: [{ titre: "Guide IA entreprise", slug: "", genre: "guide" }],
      })?.code,
    ).toBe("doublon_publie");
  });
  it("sans autresPages, ou avec des pages sans rapport : le sujet passe", () => {
    const s = sujet(1, "2026-12-01");
    expect(preControleSujet(s, [], opts)).toBeNull();
    expect(
      preControleSujet(s, [], {
        ...opts,
        autresPages: [{ titre: "Tarifs des formations", slug: "tarifs", genre: "faq" }],
      }),
    ).toBeNull();
  });
  it("un slug déjà pris écarte, publié ou en file, sans ajouter de suffixe", () => {
    const s = sujet(1, "2026-12-01", { motCle: "automatiser les notes de frais" });
    const autre = { titre: "Sans rapport aucun", slug: "automatiser-notes-frais" };
    expect(preControleSujet(s, [autre], opts)?.code).toBe("doublon_publie");
    expect(preControleSujet(s, [], { ...opts, enFile: [autre] })?.code).toBe("doublon_en_file");
  });
  it("un sujet sain passe", () => {
    expect(
      preControleSujet(sujet(1, "2026-12-01"), [{ titre: "Rien à voir", slug: "rien" }], opts),
    ).toBeNull();
  });
});

describe("chargeUtilePlan365", () => {
  it("blog_from_title, titre imposé, intentions mappées, pas de secteur ni vertical", () => {
    const s = sujet(7, "2026-12-07", { intention: "décision", cible: "TPE" });
    const c = chargeUtilePlan365(s);
    expect(c.contentType).toBe("blog_from_title");
    expect(c.inputPayload.title).toBe(s.question);
    expect(c.inputPayload.primaryKeyword).toBe(s.question);
    expect(c.inputPayload.allowKeywordIntent).toBe(false);
    expect(c.inputPayload.plan365.id).toBe("C007");
    expect(c.inputPayload.plan365.typeDuTitre).toBe(1);
    expect(c.inputPayload.plan365.modele).toBe("guide");
    expect(c.targetSearchIntent).toBe("commercial_investigation");
    expect(chargeUtilePlan365(sujet(1, "2026-12-01")).targetSearchIntent).toBe("informational");
    expect(
      chargeUtilePlan365(sujet(1, "2026-12-01", { intention: "comparaison" })).targetSearchIntent,
    ).toBe("commercial_investigation");
    expect(c.targetAudienceSize).toBe("TPE");
    const json = JSON.stringify(c);
    expect(json).not.toMatch(/targetSecteur|vertical/);
    expect(cleIdempotencePlan365("E01")).toBe("plan365:v1:E01");
  });
});

describe("pureté", () => {
  it("plan-365.ts n'importe ni prisma, ni bullmq, ni next, ni process.env", () => {
    const source = readFileSync(join(__dirname, "../plan-365.ts"), "utf8");
    expect(source).not.toMatch(/@\/server\/qualiopi/);
    expect(source).not.toMatch(/@\/lib\/prisma|@prisma|bullmq|from "next|process\.env|ioredis/);
  });
});

describe("debutMoisParisPlan365", () => {
  it("minuit de Paris du 1er du mois, hiver et été", () => {
    expect(debutMoisParisPlan365(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe(
      "2026-11-30T23:00:00.000Z",
    );
    expect(debutMoisParisPlan365(new Date("2027-07-20T10:00:00Z")).toISOString()).toBe(
      "2027-06-30T22:00:00.000Z",
    );
    // 23 h 30 UTC le 31 : déjà le 1er du mois suivant à Paris.
    expect(debutMoisParisPlan365(new Date("2026-12-31T23:30:00Z")).toISOString()).toBe(
      "2026-12-31T23:00:00.000Z",
    );
  });
});

describe("F156 L8 : port joursDeplaces", () => {
  const AUJOURDHUI = "2026-12-10T10:00:00Z"; // PLAN: C001..C012 = 2026-12-01..12

  it("port absent : mêmes issues qu'avant", async () => {
    const a = ports({ now: AUJOURDHUI });
    const b = ports({ now: AUJOURDHUI, joursDeplaces: async () => new Map() });
    const ra = await tickPlan365(a.p, PLAN, 3);
    const rb = await tickPlan365(b.p, PLAN, 3);
    expect(rb).toEqual(ra);
    expect(b.enfiles).toEqual(a.enfiles);
  });

  it("port présent : le sujet déplacé plus tard n'est pas enfilé avant sa date", async () => {
    const deplaces = new Map([["C001", "2026-12-20"]]);
    const { p, enfiles } = ports({ now: AUJOURDHUI, joursDeplaces: async () => deplaces });
    await tickPlan365(p, PLAN, 3);
    expect(enfiles).not.toContain("C001");
    expect(enfiles).toEqual(["C002"]);
  });

  it("port présent : sujet déplacé plus tôt, enfilé à la nouvelle date", async () => {
    const deplaces = new Map([["C012", "2026-12-05"]]);
    const { p, enfiles } = ports({
      now: AUJOURDHUI,
      faits: ["C001", "C002", "C003", "C004", "C005", "C006", "C007", "C008", "C009"],
      joursDeplaces: async () => deplaces,
    });
    await tickPlan365(p, PLAN, 3);
    // C010 est dû le 10, C012 déplacé au 5 passe avant lui (plus ancien d'abord).
    expect(enfiles).toEqual(["C012"]);
  });

  it("port qui lève : issue « erreur » mémorisée, enfiler jamais appelé", async () => {
    const enregistrerIssue = vi.fn(async (..._a: unknown[]) => undefined);
    const { p, enfiles } = ports({
      now: AUJOURDHUI,
      enregistrerIssue,
      joursDeplaces: async () => {
        throw new Error("base illisible");
      },
    });
    await expect(tickPlan365(p, PLAN, 3)).rejects.toThrow("base illisible");
    expect(enfiles).toEqual([]);
    expect(enregistrerIssue.mock.calls[0]?.[0]).toMatchObject({ issue: "erreur" });
  });

  it("plan éteint : le port n'est jamais appelé", async () => {
    const joursDeplaces = vi.fn(async () => new Map<string, string>());
    const { p } = ports({ env: {}, joursDeplaces });
    expect(await tickPlan365(p, PLAN, 3)).toEqual({ issue: "eteint", placesConsommees: 0 });
    expect(joursDeplaces).not.toHaveBeenCalled();
  });
});
