import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { construire } from "../../../../../scripts/contenu/titres-2027-vers-ts.mjs";
import { PLAN_365 } from "../donnees";
import { PLAN_COMPLET } from "../plan-complet";
import {
  preControleSujet,
  sujetsDus,
  tickPlan365,
  type PortsPlan365,
  SUJETS_PLAN_PAR_JOUR,
} from "../plan-365";
import { TITRES_2027_PRIORITE } from "../titres-2027-donnees";
import { construireVuePlan365 } from "../vue-console";
import type { SujetPlan365 } from "../types";

const racine = join(__dirname, "../../../../..");
const csv = readFileSync(join(racine, "docs/contenu/titres-2027-priorite.csv"), "utf8");

describe("liste prioritaire 2027 — données", () => {
  it("est synchrone avec le CSV (rougit si le CSV change sans `pnpm contenu:titres-2027`)", () => {
    expect(TITRES_2027_PRIORITE).toEqual(construire(csv));
  });

  it("n'expose que cinq colonnes utiles au générateur, rien d'interne", () => {
    expect(csv.split("\n")[0]).toBe("identifiant;titre;intention;type;ordre");
    expect(csv).not.toMatch(/€|\bHT\b|\bTTC\b|budget interne|volume non mesuré|hypothèse/i);
    expect(csv).not.toMatch(/axion-plans-prive/);
  });

  it("202 sujets, identifiants uniques et disjoints du plan 365, tous prioritaires", () => {
    expect(TITRES_2027_PRIORITE).toHaveLength(202);
    const ids = TITRES_2027_PRIORITE.map((s) => s.id);
    expect(new Set(ids).size).toBe(202);
    const plan = new Set(PLAN_365.map((s) => s.id));
    for (const id of ids) expect(plan.has(id), id).toBe(false);
    expect(TITRES_2027_PRIORITE.every((s) => s.prioritaire === true)).toBe(true);
    expect(PLAN_COMPLET).toHaveLength(365 + 202);
  });

  it("aucun titre de la liste ne double ni ne cannibalise un titre du plan 365 ou de la liste", () => {
    const tous = PLAN_COMPLET;
    for (let i = 0; i < tous.length; i += 1) {
      const s = tous[i]!;
      const avant = tous.slice(0, i).map((e) => ({ titre: e.question, slug: "" }));
      const r = preControleSujet(s, [], { financementPublicAutorise: false, enFile: avant });
      expect(r?.code === "doublon_en_file" ? `${s.id} : ${r.detail}` : null, `${s.id}`).toBeNull();
    }
  });
});

const SUJETS_DISTINCTS = [
  "Quel budget prévoir pour un premier projet d'IA dans une PME ?",
  "Comment former une équipe commerciale à rédiger des devis avec l'IA ?",
  "Que dit le règlement européen sur l'usage d'un assistant par un artisan ?",
  "Peut-on confier la relance des factures impayées à un automate ?",
  "Quelles données client ne jamais coller dans un outil en ligne ?",
  "Comment mesurer le temps réellement gagné après trois mois d'essai ?",
  "Cabinet comptable : quelles tâches déléguer sans perdre la confiance ?",
  "Vaut-il mieux un prestataire ou un salarié pour piloter ces projets ?",
  "Comment choisir entre deux assistants qui promettent la même chose ?",
  "Restauration : prévoir les commandes de la semaine avec un tableur intelligent ?",
];

function sujet(n: number, extra: Partial<SujetPlan365> = {}): SujetPlan365 {
  return {
    n,
    jourCible: "2026-12-01",
    id: `C${String(n).padStart(3, "0")}`,
    question: SUJETS_DISTINCTS[n % SUJETS_DISTINCTS.length]!,
    motCle: `mot clé ${n}`,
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

describe("ordre : la liste prioritaire passe AVANT le plan 365", () => {
  const ancien = sujet(1, { jourCible: "2026-12-01" });
  const prio = (n: number) => sujet(100 + n, { prioritaire: true, n });
  it("même si le plan 365 a un jour cible plus ancien", () => {
    const dus = sujetsDus([ancien, prio(2), prio(1)], "2026-12-16", new Set());
    expect(dus.map((s) => s.id)).toEqual(["C101", "C102", "C001"]);
  });
  it("chaque sujet n'est pris qu'une fois : un sujet déjà enfilé ne revient pas", () => {
    const dus = sujetsDus([ancien, prio(1), prio(2)], "2026-12-16", new Set(["C101"]));
    expect(dus.map((s) => s.id)).toEqual(["C102", "C001"]);
  });
  it("la console ne les compte pas comme « reportés »", () => {
    const v = construireVuePlan365({
      plan: [ancien, prio(1)],
      jobs: [],
      dejaEnfiles: new Set(),
      remisEnJeu: new Set(),
      maintenant: new Date("2026-12-16T10:00:00Z"),
    });
    expect(v.reportes.map((l) => l.id)).toEqual(["C001"]);
  });
});

function ports(over: Partial<PortsPlan365> = {}) {
  const enfiles: string[] = [];
  const ecartes: Array<{ id: string; code: string }> = [];
  const verrou = { pris: 0, max: 0 };
  const p: PortsPlan365 = {
    env: { CONTENT_PLAN_365: "true" },
    maintenant: () => new Date("2026-12-16T10:00:00Z"),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => enfiles.length,
    identifiantsDejaEnfiles: async () => new Set([...enfiles, ...ecartes.map((e) => e.id)]),
    prendreVerrouJour: async (_j, max) => {
      verrou.max = max;
      verrou.pris += 1;
      return true;
    },
    articlesPublies: async () => [],
    contenusEnFile: async () => [],
    ecarter: async (s, r) => {
      ecartes.push({ id: s.id, code: r.code });
    },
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
  return { p, enfiles, ecartes, verrou };
}

describe("tickPlan365 avec la liste prioritaire", () => {
  const plan = [
    sujet(1),
    sujet(2),
    sujet(101, { prioritaire: true, n: 1 }),
    sujet(102, { prioritaire: true, n: 2 }),
  ];

  it("prend le premier sujet prioritaire, avec la limite existante de 5 par jour (relevée nulle part)", async () => {
    const { p, enfiles, verrou } = ports();
    const r = await tickPlan365(p, plan, 3);
    expect(r).toEqual({ issue: "enfile", placesConsommees: 1, id: "C101" });
    expect(enfiles).toEqual(["C101"]);
    expect(verrou.max).toBe(SUJETS_PLAN_PAR_JOUR);
    expect(SUJETS_PLAN_PAR_JOUR).toBe(5);
  });

  it("la limite du jour s'applique à la liste prioritaire comme au plan", async () => {
    const { p, enfiles } = ports({ compterPlanCreesDepuis: async () => SUJETS_PLAN_PAR_JOUR });
    const r = await tickPlan365(p, plan, 3);
    expect(r.issue).toBe("deja_fait_aujourdhui");
    expect(enfiles).toEqual([]);
  });

  it("un doublon d'un contenu PUBLIÉ est écarté avec son motif et ne bloque pas le suivant", async () => {
    const { p, enfiles, ecartes } = ports({
      articlesPublies: async () => [{ titre: plan[2]!.question, slug: "deja-la" }],
    });
    const r = await tickPlan365(p, plan, 3);
    expect(ecartes).toEqual([{ id: "C101", code: "doublon_publie" }]);
    expect(enfiles).toEqual(["C102"]);
    expect(r.id).toBe("C102");
  });

  it("un doublon d'un contenu déjà EN FILE est écarté de même", async () => {
    const { p, enfiles, ecartes } = ports({
      contenusEnFile: async () => [{ titre: plan[2]!.question, slug: "" }],
    });
    await tickPlan365(p, plan, 3);
    expect(ecartes).toEqual([{ id: "C101", code: "doublon_en_file" }]);
    expect(enfiles).toEqual(["C102"]);
  });
});
