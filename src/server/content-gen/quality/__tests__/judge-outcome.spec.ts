/**
 * Fix 2026-07-17 — routage du verdict du LLM-judge.
 *
 * Bug corrigé : le verdict `publish` tombait dans le `: "needs_review"` final et
 * n'était JAMAIS re-soumis à la décision d'auto-publication → un article validé
 * par le juge dormait indéfiniment dans la file des rejets. Même classe de bug que
 * celui corrigé pour les news le 2026-07-03, resté ouvert pour les autres types.
 */

import { describe, expect, it } from "vitest";
import {
  resolveJudgeOutcome,
  type JudgeOutcomeInput,
} from "@/server/content-gen/quality/judge-outcome";

const base: JudgeOutcomeInput = {
  verdict: "publish",
  judgeRan: true,
  reachedCap: false,
  doctrineCheckPassed: true,
  isRss: false,
  // Réglages au maximum permissif : ils n'ont plus aucun effet (relecture-obligatoire.ts).
  policies: {
    publicationSansRelectureAutorisee: true,
    factoryAutoPublishAllBlogTypes: true,
    newsAutoPublish: true,
  },
};

describe("resolveJudgeOutcome — le verdict publish ne publie JAMAIS (2026-12-05)", () => {
  // Décision de Will : aucun article sans validation explicite d'une personne. Le verdict « publier »
  // du juge range le contenu en relecture, quels que soient les réglages enregistrés en base.
  const reglages = [
    {},
    { factoryAutoPublishAllBlogTypes: true, newsAutoPublish: true },
    { publicationSansRelectureAutorisee: true },
    {
      publicationSansRelectureAutorisee: true,
      factoryAutoPublishAllBlogTypes: true,
      newsAutoPublish: true,
    },
  ];

  it.each(reglages)("blog, réglages %j → needs_review", (policies) => {
    expect(resolveJudgeOutcome({ ...base, policies })).toBe("needs_review");
  });

  it.each(reglages)("actualité RSS, réglages %j → needs_review", (policies) => {
    expect(resolveJudgeOutcome({ ...base, isRss: true, policies })).toBe("needs_review");
  });

  it("cap d'itérations atteint : toujours needs_review", () => {
    expect(resolveJudgeOutcome({ ...base, reachedCap: true })).toBe("needs_review");
  });

  it("aucune combinaison d'entrées ne produit « approved »", () => {
    for (const verdict of ["publish", "improve", "reject"] as const) {
      for (const judgeRan of [true, false]) {
        for (const reachedCap of [true, false]) {
          for (const doctrineCheckPassed of [true, false, null]) {
            for (const isRss of [true, false]) {
              for (const policies of reglages) {
                expect(
                  resolveJudgeOutcome({
                    verdict,
                    judgeRan,
                    reachedCap,
                    doctrineCheckPassed,
                    isRss,
                    policies,
                  }),
                ).not.toBe("approved");
              }
            }
          }
        }
      }
    }
  });
});

describe("resolveJudgeOutcome — garde-fous conservés", () => {
  it("blockingFail (doctrineCheckPassed=false) → needs_review malgré publish", () => {
    expect(resolveJudgeOutcome({ ...base, doctrineCheckPassed: false })).toBe("needs_review");
  });

  it("juge absent (API down) → needs_review", () => {
    expect(resolveJudgeOutcome({ ...base, judgeRan: false })).toBe("needs_review");
  });
});

describe("resolveJudgeOutcome — comportements existants inchangés", () => {
  it("reject → quarantined_critical (priorité sur tout le reste)", () => {
    expect(resolveJudgeOutcome({ ...base, verdict: "reject", doctrineCheckPassed: false })).toBe(
      "quarantined_critical",
    );
  });

  it("improve sous le cap → quality_improving", () => {
    expect(resolveJudgeOutcome({ ...base, verdict: "improve" })).toBe("quality_improving");
  });

  it("improve avec cap atteint → needs_review", () => {
    expect(resolveJudgeOutcome({ ...base, verdict: "improve", reachedCap: true })).toBe(
      "needs_review",
    );
  });

  it("improve sans juge → needs_review (pas de re-génération à l'aveugle)", () => {
    // judge=null ⇒ verdict défaut "improve". Sans le garde `judgeRan`, on
    // re-générerait en boucle sans aucun feedback.
    expect(resolveJudgeOutcome({ ...base, verdict: "improve", judgeRan: false })).toBe(
      "needs_review",
    );
  });

  it("doctrineCheckPassed=null (job ancien) : needs_review, jamais approved", () => {
    expect(resolveJudgeOutcome({ ...base, doctrineCheckPassed: null })).toBe("needs_review");
  });
});
