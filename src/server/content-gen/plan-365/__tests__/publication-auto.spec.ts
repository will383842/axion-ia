/**
 * Plan 365 — publication automatique NEUTRALISÉE (décision de Will, 2026-12-05, « OUI A »).
 *
 * Ces tests remplacent ceux de la double condition (faits + porte → publication sans relecture).
 * Ils prouvent l'inverse, plus strict : avec TOUS les drapeaux allumés, la vérification des faits
 * réussie et la porte rendant « publier » sans critère toléré, RIEN ne se publie sans valideur.
 */
import { describe, expect, it } from "vitest";
import {
  DRAPEAU_PUBLICATION_AUTO_PLAN_365,
  doubleConditionPlan365Verifiee,
  publicationAutoPlan365Allumee,
  verifierConditionsAvantPorte,
  verifierPorteSansTolerance,
} from "../publication-auto";
import { resolveJudgeOutcome } from "../../quality/judge-outcome";
import { tierNaissancePublication } from "../../quality/relecture-obligatoire";
import type { IssuePointFinal } from "../../porte-qualite/point-final";

const ENV_OK = {
  CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
  CONTENT_GEN_FACTCHECK_CLAUDE: "true",
  CONTENT_GEN_BLOG_CLAUDE: "true",
  CONTENT_GEN_CLAUDE_TYPES: "blog_from_title",
};
const PLAN = { title: "T", plan365: { id: "E01" } };
const SORTIE = {
  factCheckClaudePasse: true,
  bodyHtml: "<p>Le coût moyen est de 40 % en 2025.</p>",
};
const base = { inputPayload: PLAN, contentType: "blog_from_title", output: SORTIE, env: ENV_OK };

const critere = (statut: "ok" | "echec" | "non_evalue") => ({ id: "B01", statut }) as never;
const verdict = (v: string, motifs: unknown[] = [], statuts = ["ok"] as const) =>
  ({
    verdict: v,
    motifs,
    criteres: statuts.map(critere),
  }) as never;
const publier = (v: never): IssuePointFinal => ({ action: "publier", verdict: v });

describe("réglage CONTENT_PLAN_365_PUBLICATION_AUTO : lu, jamais obéi", () => {
  it("n'allume rien, quelle que soit sa valeur", () => {
    expect(DRAPEAU_PUBLICATION_AUTO_PLAN_365).toBe("CONTENT_PLAN_365_PUBLICATION_AUTO");
    for (const v of [undefined, "", "false", "TRUE", "1", " true", "true "]) {
      expect(
        publicationAutoPlan365Allumee({ [DRAPEAU_PUBLICATION_AUTO_PLAN_365]: v }),
        `${v}`,
      ).toBe(false);
    }
    expect(publicationAutoPlan365Allumee(ENV_OK)).toBe(false);
    expect(
      publicationAutoPlan365Allumee({ ...ENV_OK, CONTENT_PLAN_365_PUBLICATION_AUTO: "true" }),
    ).toBe(false);
  });
});

describe("avant la porte : plus jamais d'autorisation", () => {
  it("tout réuni (origine, réglage, faits vérifiés) : REFUS « validation_humaine_obligatoire »", () => {
    expect(verifierConditionsAvantPorte(base)).toEqual({
      autorise: false,
      refus: "validation_humaine_obligatoire",
    });
  });
  it("autre origine que le plan 365 : refus aussi", () => {
    for (const p of [{}, null, undefined, { plan365: null }, { plan365: [] }, { plan365: "x" }]) {
      expect(verifierConditionsAvantPorte({ ...base, inputPayload: p }).autorise).toBe(false);
    }
  });
  it("aucune combinaison d'environnement, de sortie ou d'origine n'autorise", () => {
    const envs = [
      ENV_OK,
      {},
      { ...ENV_OK, CONTENT_PLAN_365_PUBLICATION_AUTO: "false" },
      { ...ENV_OK, CONTENT_GEN_FACTCHECK_CLAUDE: "false" },
    ];
    const sorties = [SORTIE, undefined, {}, { factCheckClaudePasse: false }];
    const origines = [PLAN, {}, null];
    for (const env of envs)
      for (const output of sorties)
        for (const inputPayload of origines)
          expect(
            verifierConditionsAvantPorte({ ...base, env, output, inputPayload }).autorise,
          ).toBe(false);
  });
});

describe("la porte qualité, mode bloquant, aucun critère toléré (contrôle de préparation)", () => {
  it("publiable, aucun motif, tous critères « ok » : la porte seule est satisfaite", () => {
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
  });
});

describe("routage du verdict du juge : jamais « approved »", () => {
  const juge = {
    verdict: "publish" as const,
    judgeRan: true,
    reachedCap: false,
    doctrineCheckPassed: true,
    isRss: false,
    policies: {},
  };
  it("plan 365, tout allumé, verdict « publier » : needs_review", () => {
    expect(resolveJudgeOutcome(juge)).toBe("needs_review");
    // @ts-expect-error — l'ancien drapeau `plan365AutoPublication` n'existe plus dans l'entrée
    expect(resolveJudgeOutcome({ ...juge, plan365AutoPublication: true })).toBe("needs_review");
  });
});

describe("preuve de la double condition : toujours fausse, et sans effet sur le tier", () => {
  const arg = { ...base, porte: publier(verdict("publiable")) };

  it("tout réuni, porte comprise : FAUSSE", () => {
    expect(doubleConditionPlan365Verifiee(arg)).toBe(false);
  });
  it("aucune variation ne la rend vraie", () => {
    const portes: IssuePointFinal[] = [
      { action: "inerte" } as never,
      { action: "reporter", raison: "x" } as never,
      publier(verdict("publiable")),
      publier(verdict("a_corriger")),
    ];
    for (const porte of portes)
      for (const env of [ENV_OK, {}])
        expect(doubleConditionPlan365Verifiee({ ...arg, porte, env })).toBe(false);
  });
  it("sans valideur humain réel, le tier de naissance n'est jamais indexable", () => {
    expect(tierNaissancePublication({ reviewedBy: null })).toBe("tier_2_noindex_follow");
    expect(tierNaissancePublication({ reviewedBy: "plan365" })).toBe("tier_2_noindex_follow");
  });
});
