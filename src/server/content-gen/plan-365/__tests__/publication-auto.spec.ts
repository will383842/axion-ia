/**
 * Plan 365 — publication automatique : chaque cas de refus rougit si la garde saute.
 */
import { describe, expect, it } from "vitest";
import {
  DRAPEAU_PUBLICATION_AUTO_PLAN_365,
  avertissementsPorte,
  doubleConditionPlan365Verifiee,
  publicationAutoPlan365Allumee,
  verifierConditionsAvantPorte,
  verifierPorteSansTolerance,
  verifierPreuveDesFaits,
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
const SORTIE = {
  factCheckClaudePasse: true,
  bodyHtml: "<p>Le coût moyen est de 40 % en 2025.</p>",
};
const base = { inputPayload: PLAN, contentType: "blog_from_title", output: SORTIE, env: ENV_OK };

const critere = (statut: "ok" | "echec" | "non_evalue") => ({ id: "B01", statut }) as never;
const verdict = (v: string, motifs: unknown[] = [], statuts = ["ok"] as const) =>
  ({
    verdict: v,
    note: 100,
    seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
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
  it("sans le réglage dédié (clé absente), rien ne s'ouvre", () => {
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

describe("L3 : zéro affirmation passe, texte tronqué jamais", () => {
  it("aucune affirmation à vérifier : pas de refus (le marqueur reste exigé)", () => {
    const output = { factCheckClaudePasse: true, bodyHtml: "<p>Un texte sans aucun chiffre.</p>" };
    expect(verifierConditionsAvantPorte({ ...base, output }).autorise).toBe(true);
    expect(
      verifierConditionsAvantPorte({ ...base, output: { factCheckClaudePasse: true } }).autorise,
    ).toBe(true);
    expect(
      verifierConditionsAvantPorte({ ...base, output: { bodyHtml: "<p>Sans chiffre.</p>" } }).refus,
    ).toBe("fact_check_absent");
  });
  const phrases = Array.from({ length: 40 }, (_, i) => `Le taux ${i + 1} est de ${i + 1} %.`);
  it("plus d'affirmations que le plafond de l'extracteur, sans preuve de couverture : refus", () => {
    const output = { factCheckClaudePasse: true, bodyHtml: phrases.join(" ") };
    expect(verifierConditionsAvantPorte({ ...base, output }).refus).toBe("fact_check_tronque");
    const partiel = { ...output, factCheckAffirmationsVerifiees: 30 };
    expect(verifierConditionsAvantPorte({ ...base, output: partiel }).refus).toBe(
      "fact_check_tronque",
    );
  });
  it("vérification par lots qui couvre tout le texte : autorisé", () => {
    const output = {
      factCheckClaudePasse: true,
      factCheckAffirmationsVerifiees: 40,
      bodyHtml: phrases.join(" "),
    };
    expect(verifierConditionsAvantPorte({ ...base, output }).autorise).toBe(true);
  });
  it("les affirmations de la FAQ comptent comme celles du corps", () => {
    const output = {
      factCheckClaudePasse: true,
      bodyHtml: "<p>Sans chiffre.</p>",
      faq: [{ answer: "Le coût est de 12 % en 2025." }],
    };
    expect(verifierConditionsAvantPorte({ ...base, output }).autorise).toBe(true);
  });
});

describe("la porte qualité : seul le FOND bloque (C44 lot 2)", () => {
  it("motif ou critère de FORME (B05, B11a…) : autorisé, noté en avertissement", () => {
    const p = publier(verdict("publiable", [{ id: "B05" }]));
    expect(verifierPorteSansTolerance(p).autorise).toBe(true);
    expect(avertissementsPorte(p)).toHaveLength(1);
    expect(avertissementsPorte(p)[0]).toMatch(/B05/);
  });
  it("retenue par un verdict a_corriger dont tous les motifs sont de forme : autorisée", () => {
    const retenue: IssuePointFinal = {
      action: "retenir",
      code: "porte_a_corriger:B05,B11a",
      raison: "r",
      verdict: verdict("a_corriger", [{ id: "B05" }, { id: "B11a" }]),
    };
    expect(verifierPorteSansTolerance(retenue).autorise).toBe(true);
  });
  it("un motif de FOND (B01 doctrine, B03 prix, B15 texte caché) : refus", () => {
    for (const id of ["B01", "B03", "B15"]) {
      const retenue: IssuePointFinal = {
        action: "retenir",
        code: `porte_bloque:${id}`,
        raison: "r",
        verdict: verdict("bloque", [{ id }, { id: "B05" }]),
      };
      expect(verifierPorteSansTolerance(retenue).refus).toBe("porte_critere_tolere");
    }
  });
  it("retenue de preuve (faits non vérifiés) : refus, même sans motif de fond", () => {
    const retenue: IssuePointFinal = {
      action: "retenir",
      code: "porte_faits_non_verifies",
      raison: "r",
      verdict: verdict("publiable"),
    };
    expect(verifierPorteSansTolerance(retenue).refus).toBe("porte_non_publiable");
  });
});

describe("la porte qualité, mode bloquant, critères de fond non tolérés", () => {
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
  it("« publiable » mais avec un motif de fond, ou un critère de fond non évalué / en échec : refus", () => {
    expect(verifierPorteSansTolerance(publier(verdict("publiable", [{ id: "B01" }]))).refus).toBe(
      "porte_critere_tolere",
    );
    expect(
      verifierPorteSansTolerance(publier(verdict("publiable", [], ["ok", "non_evalue"] as never)))
        .refus,
    ).toBe("porte_non_evalue");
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

describe("preuve de la double condition (naissance indexable, Q2)", () => {
  const ok = verdict("publiable");
  const arg = { ...base, porte: publier(ok) };

  it("tout réuni : vraie", () => {
    expect(doubleConditionPlan365Verifiee(arg)).toBe(true);
  });
  it("autre origine que le plan 365 : fausse", () => {
    for (const inputPayload of [{ title: "T" }, null, { plan365: "oui" }, { plan365: [] }]) {
      expect(doubleConditionPlan365Verifiee({ ...arg, inputPayload })).toBe(false);
    }
  });
  it("un champ d'entrée qui prétend avoir tout vérifié ne suffit pas", () => {
    const inputPayload = {
      plan365: { id: "E01" },
      factCheckClaudePasse: true,
      doubleCondition: true,
    };
    expect(
      doubleConditionPlan365Verifiee({
        ...arg,
        inputPayload,
        output: { bodyHtml: "<p>x 40 %.</p>" },
      }),
    ).toBe(false);
  });
  it("chaque contrôle manquant : fausse", () => {
    expect(doubleConditionPlan365Verifiee({ ...arg, env: {} })).toBe(false);
    expect(
      doubleConditionPlan365Verifiee({
        ...arg,
        env: { ...ENV_OK, CONTENT_PLAN_365_PUBLICATION_AUTO: "false" },
      }),
    ).toBe(false);
    expect(
      doubleConditionPlan365Verifiee({
        ...arg,
        env: { ...ENV_OK, CONTENT_GEN_FACTCHECK_CLAUDE: "false" },
      }),
    ).toBe(false);
    expect(doubleConditionPlan365Verifiee({ ...arg, output: { bodyHtml: SORTIE.bodyHtml } })).toBe(
      false,
    );
  });
  it("porte : inerte, reportée, retenue, critère toléré ou motif : fausse", () => {
    const portes: IssuePointFinal[] = [
      { action: "inerte" } as never,
      { action: "reporter", raison: "x" } as never,
      { action: "retenir", code: "c", raison: "x" } as never,
      publier(verdict("publiable", [], ["ok", "echec"] as never)),
      publier(verdict("publiable", [{ code: "m" }])),
      publier(verdict("a_corriger")),
    ];
    for (const porte of portes) {
      expect(doubleConditionPlan365Verifiee({ ...arg, porte })).toBe(false);
    }
  });
});

describe("C44 lot 2 : la porte sans tolérance, liste blanche de la FORME", () => {
  const motif = (id: string, statut: "echec" | "non_evalue" = "echec") => ({ id, statut });
  const retenue = (motifs: Array<{ id: string; statut: string }>) =>
    ({
      action: "retenir",
      code: `porte_a_corriger:${motifs[0]?.id}`,
      raison: "r",
      verdict: {
        verdict: "a_corriger",
        note: 100,
        seuilsFiges: { seuilBloque: 70, seuilPublication: 85 },
        motifs,
        criteres: motifs,
      },
    }) as unknown as IssuePointFinal;

  it("B05, B07, B08, B11a, B11b, B11c, B13 en échec : FORME, autorisé (liste unique C50)", () => {
    for (const id of ["B05", "B07", "B08", "B11a", "B11b", "B11c", "B13"]) {
      expect(verifierPorteSansTolerance(retenue([motif(id)])).autorise, id).toBe(true);
    }
  });
  it("B06, B11, B02, B04, B09, B12, B14, B01, B03, B15, B16 en échec : FOND, refusé", () => {
    for (const id of [
      "B06",
      "B11",
      "B02",
      "B04",
      "B09",
      "B12",
      "B14",
      "B01",
      "B03",
      "B15",
      "B16",
      "B99",
    ]) {
      expect(verifierPorteSansTolerance(retenue([motif(id)])).autorise, id).toBe(false);
    }
  });
  it("C50 : un « non évalué » de FOND refuse ; sur un critère de FORME il est noté, jamais bloquant", () => {
    for (const id of ["B11", "B01"]) {
      expect(verifierPorteSansTolerance(retenue([motif(id, "non_evalue")]))).toEqual({
        autorise: false,
        refus: "porte_non_evalue",
      });
    }
    for (const id of ["B05", "B06", "B13"]) {
      expect(verifierPorteSansTolerance(retenue([motif(id, "non_evalue")])).autorise, id).toBe(
        true,
      );
    }
  });
});

describe("C44 lot 2 : preuve des faits seule (blog)", () => {
  it("sans marqueur, ou fact-check éteint : refus ; avec les deux : autorisé", () => {
    const o = { bodyHtml: "<p>Texte.</p>" };
    expect(
      verifierPreuveDesFaits({ contentType: "blog_from_title", output: o, env: ENV_OK }).refus,
    ).toBe("fact_check_absent");
    expect(
      verifierPreuveDesFaits({
        contentType: "blog_from_title",
        output: SORTIE,
        env: { ...ENV_OK, CONTENT_GEN_FACTCHECK_CLAUDE: "false" },
      }).refus,
    ).toBe("fact_check_eteint");
    expect(
      verifierPreuveDesFaits({ contentType: "blog_from_title", output: SORTIE, env: ENV_OK })
        .autorise,
    ).toBe(true);
  });
});
