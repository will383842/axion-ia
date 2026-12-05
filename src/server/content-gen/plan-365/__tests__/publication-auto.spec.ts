/**
 * Plan 365 — publication automatique : chaque cas de refus rougit si la garde saute.
 */
import { describe, expect, it } from "vitest";
import {
  DRAPEAU_PUBLICATION_AUTO_PLAN_365,
  publicationAutoPlan365Allumee,
  verifierConditionsAvantPorte,
  verifierPorteSansTolerance,
} from "../publication-auto";
import { resolveJudgeOutcome } from "../../quality/judge-outcome";
import type { IssuePointFinal } from "../../porte-qualite/point-final";

const ENV_OK = {
  CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
  CONTENT_GEN_FACTCHECK_CLAUDE: "true",
  CONTENT_GEN_BLOG_CLAUDE: "true",
  CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
};
const PLAN = { title: "T", plan365: { id: "E01" } };
const SORTIE = { factCheckClaudePasse: true };
const base = { inputPayload: PLAN, contentType: "blog_from_title", output: SORTIE, env: ENV_OK };

const critere = (statut: "ok" | "echec" | "non_evalue") => ({ id: "B01", statut }) as never;
const verdict = (v: string, motifs: unknown[] = [], statuts = ["ok"] as const) =>
  ({
    verdict: v,
    motifs,
    criteres: statuts.map(critere),
  }) as never;
const publier = (v: never): IssuePointFinal => ({ action: "publier", verdict: v });

describe("réglage CONTENT_PLAN_365_PUBLICATION_AUTO", () => {
  it("éteint par défaut, « true » exact seulement", () => {
    expect(DRAPEAU_PUBLICATION_AUTO_PLAN_365).toBe("CONTENT_PLAN_365_PUBLICATION_AUTO");
    for (const v of [undefined, "", "false", "TRUE", "1", " true", "true "]) {
      expect(
        publicationAutoPlan365Allumee({ [DRAPEAU_PUBLICATION_AUTO_PLAN_365]: v }),
        `${v}`,
      ).toBe(false);
    }
    expect(publicationAutoPlan365Allumee(ENV_OK)).toBe(true);
  });
});

describe("avant la porte : origine, réglage, vérification des faits", () => {
  it("tout réuni : autorisé", () => {
    expect(verifierConditionsAvantPorte(base)).toEqual({ autorise: true, refus: null });
  });
  it("autre origine que le plan 365 : jamais, même tout allumé", () => {
    for (const p of [{}, null, undefined, { plan365: null }, { plan365: [] }, { plan365: "x" }]) {
      expect(verifierConditionsAvantPorte({ ...base, inputPayload: p }).refus).toBe("pas_plan_365");
    }
  });
  it("réglage éteint : refus", () => {
    const env = { ...ENV_OK, CONTENT_PLAN_365_PUBLICATION_AUTO: "false" };
    expect(verifierConditionsAvantPorte({ ...base, env }).refus).toBe("reglage_eteint");
  });
  it("la case « publication sans relecture » n'ouvre rien : seul le réglage dédié compte", () => {
    const env = { ...ENV_OK, CONTENT_PLAN_365_PUBLICATION_AUTO: undefined };
    expect(verifierConditionsAvantPorte({ ...base, env }).autorise).toBe(false);
  });
  it("vérification des faits éteinte (un des trois drapeaux, ou type hors liste) : refus", () => {
    for (const env of [
      { ...ENV_OK, CONTENT_GEN_FACTCHECK_CLAUDE: "false" },
      { ...ENV_OK, CONTENT_GEN_FACTCHECK_CLAUDE: undefined },
      { ...ENV_OK, CONTENT_GEN_BLOG_CLAUDE: "false" },
      { ...ENV_OK, CONTENT_GEN_CLAUDE_TYPES: "blog_article" },
    ]) {
      expect(verifierConditionsAvantPorte({ ...base, env }).refus).toBe("fact_check_eteint");
    }
  });
  it("verdict de vérification absent, faux, en erreur ou partiel : refus", () => {
    for (const output of [
      undefined,
      null,
      {},
      "texte",
      { factCheckClaudePasse: false },
      { factCheckClaudePasse: "true" },
      { factCheckClaudePasse: 1 },
      { factCheckClaude: { erreur: true } },
    ]) {
      expect(verifierConditionsAvantPorte({ ...base, output }).refus, JSON.stringify(output)).toBe(
        "fact_check_absent",
      );
    }
  });
});

describe("la porte qualité, mode bloquant, aucun critère toléré", () => {
  it("publiable, aucun motif, tous critères « ok » : autorisé", () => {
    expect(verifierPorteSansTolerance(publier(verdict("publiable")))).toEqual({
      autorise: true,
      refus: null,
    });
  });
  it("porte éteinte (inerte) : refus", () => {
    expect(verifierPorteSansTolerance({ action: "inerte" }).refus).toBe("porte_eteinte");
  });
  it("report, retenue : refus", () => {
    expect(verifierPorteSansTolerance({ action: "reporter", raison: "x" }).refus).toBe(
      "porte_non_publiable",
    );
    expect(verifierPorteSansTolerance({ action: "retenir", code: "c", raison: "r" }).refus).toBe(
      "porte_non_publiable",
    );
  });
  it("verdict « a_corriger » ou « bloque » : refus", () => {
    for (const v of ["a_corriger", "bloque"]) {
      expect(verifierPorteSansTolerance(publier(verdict(v))).refus).toBe("porte_non_publiable");
    }
  });
  it("« publiable » mais avec un motif, ou un critère non évalué / en échec : refus", () => {
    expect(verifierPorteSansTolerance(publier(verdict("publiable", [{ id: "B05" }]))).refus).toBe(
      "porte_critere_tolere",
    );
    expect(
      verifierPorteSansTolerance(publier(verdict("publiable", [], ["ok", "non_evalue"] as never)))
        .refus,
    ).toBe("porte_critere_tolere");
    expect(
      verifierPorteSansTolerance(publier(verdict("publiable", [], ["echec"] as never))).refus,
    ).toBe("porte_critere_tolere");
  });
});

describe("routage du verdict du juge", () => {
  const juge = {
    verdict: "publish" as const,
    judgeRan: true,
    reachedCap: false,
    doctrineCheckPassed: true,
    isRss: false,
    policies: {},
  };
  it("sans le drapeau plan 365, relecture (défaut)", () => {
    expect(resolveJudgeOutcome(juge)).toBe("needs_review");
    expect(resolveJudgeOutcome({ ...juge, plan365AutoPublication: false })).toBe("needs_review");
  });
  it("avec le drapeau plan 365 : approuvé, sauf blocage dur ou juge absent", () => {
    expect(resolveJudgeOutcome({ ...juge, plan365AutoPublication: true })).toBe("approved");
    expect(
      resolveJudgeOutcome({ ...juge, plan365AutoPublication: true, doctrineCheckPassed: false }),
    ).toBe("needs_review");
    expect(
      resolveJudgeOutcome({ ...juge, plan365AutoPublication: true, doctrineCheckPassed: null }),
    ).toBe("approved");
    expect(resolveJudgeOutcome({ ...juge, plan365AutoPublication: true, judgeRan: false })).toBe(
      "needs_review",
    );
  });
});
