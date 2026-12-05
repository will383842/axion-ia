/**
 * C2 / C2c — « Arrêter la publication faible » (CONCEPTION-CHAINE-EDITORIALE-IA.md § 12).
 *
 * Preuve (durcie le 2026-12-05, décision de Will « OUI A ») : aucun contenu n'est publié sans
 * validation humaine, SANS EXCEPTION : ni la case console « publication sans relecture », ni les
 * anciens interrupteurs enregistrés en base, ni une réunion de tous les réglages à « vrai ».
 */
import { describe, expect, it } from "vitest";
import { resolveJudgeOutcome } from "../judge-outcome";
import {
  autoPublicationBlogActive,
  autoPublicationNewsActive,
  plafondGenerationEffectif,
  plafondActualitesEffectif,
  relectureExigeeParOrigine,
  relectureObligatoire,
  sansRelectureAutorisee,
  tierNaissancePublication,
  statutPageVilleApresGeneration,
} from "../relecture-obligatoire";
import { ARTICLES_MAX_JOUR_DEFAUT } from "../../scheduler/anti-burst";

const verdictPublier = {
  verdict: "publish" as const,
  judgeRan: true,
  reachedCap: false,
  doctrineCheckPassed: true,
};

describe("relecture obligatoire par défaut", () => {
  it("aucune politique : rien n'est auto-publié (blog et actualités)", () => {
    expect(autoPublicationBlogActive(undefined)).toBe(false);
    expect(autoPublicationBlogActive({})).toBe(false);
    expect(autoPublicationNewsActive({})).toBe(false);
    expect(relectureObligatoire({})).toBe(true);
  });

  it("ancienne config enregistrée (« true » partout) : reste en relecture sans l'autorisation explicite", () => {
    const ancienne = { factoryAutoPublishAllBlogTypes: true, newsAutoPublish: true };
    expect(autoPublicationBlogActive(ancienne)).toBe(false);
    expect(autoPublicationNewsActive(ancienne)).toBe(false);
  });

  it("la case « sans relecture » est conservée mais SANS EFFET, même avec tous les interrupteurs à vrai", () => {
    const toutAVrai = {
      publicationSansRelectureAutorisee: true,
      factoryAutoPublishAllBlogTypes: true,
      newsAutoPublish: true,
    };
    expect(sansRelectureAutorisee(toutAVrai)).toBe(false);
    expect(relectureObligatoire(toutAVrai)).toBe(true);
    expect(autoPublicationBlogActive(toutAVrai)).toBe(false);
    expect(autoPublicationNewsActive(toutAVrai)).toBe(false);
  });
});

describe("verdict du juge : un contenu validé par la machine va en relecture", () => {
  it("blog : « publish » sans politique → needs_review (avant : approved)", () => {
    expect(resolveJudgeOutcome({ ...verdictPublier, isRss: false, policies: {} })).toBe(
      "needs_review",
    );
  });
  it("actualité : « publish » sans politique → needs_review", () => {
    expect(resolveJudgeOutcome({ ...verdictPublier, isRss: true, policies: {} })).toBe(
      "needs_review",
    );
  });
  it("ancienne config « true » → needs_review", () => {
    expect(
      resolveJudgeOutcome({
        ...verdictPublier,
        isRss: false,
        policies: { factoryAutoPublishAllBlogTypes: true, newsAutoPublish: true },
      }),
    ).toBe("needs_review");
  });
  it("tous les réglages à vrai, y compris la case « sans relecture » → needs_review, jamais approved", () => {
    for (const isRss of [false, true]) {
      expect(
        resolveJudgeOutcome({
          ...verdictPublier,
          isRss,
          policies: {
            publicationSansRelectureAutorisee: true,
            factoryAutoPublishAllBlogTypes: true,
            newsAutoPublish: true,
          },
        }),
      ).toBe("needs_review");
    }
  });
});

describe("tier de naissance", () => {
  it("validé par un humain réel (identifiant de compte) → indexable", () => {
    expect(tierNaissancePublication({ reviewedBy: "0b9f2d6e-3c4a-4f1b-9a52-7d1e8c3a4b60" })).toBe(
      "tier_1_indexable",
    );
  });
  it("jamais validé, ou nom système → tier 2, jamais tier 1", () => {
    for (const v of [null, undefined, "", "   ", "auto", "system", "plan365", "user_1"]) {
      expect(tierNaissancePublication({ reviewedBy: v }), String(v)).toBe("tier_2_noindex_follow");
    }
  });
  it("la double condition du plan 365 ne libère plus rien : un ancien appelant n'obtient aucun tier 1", () => {
    const ancienAppel = { reviewedBy: null, doubleConditionPlan365Verifiee: true };
    expect(tierNaissancePublication(ancienAppel)).toBe("tier_2_noindex_follow");
  });
});

describe("plafond de génération", () => {
  it("relecture obligatoire : plafonné à ARTICLES_MAX_JOUR_DEFAUT (3), même si la clé stockée dit 15", () => {
    expect(ARTICLES_MAX_JOUR_DEFAUT).toBe(3);
    expect(plafondGenerationEffectif({ maxPerDay: 15 }, {})).toBe(3);
    expect(plafondGenerationEffectif(null, {})).toBe(3);
  });
  it("jamais relevé : un plafond stocké plus bas reste", () => {
    expect(plafondGenerationEffectif({ maxPerDay: 1 }, {})).toBe(1);
  });
  it("la case « sans relecture » ne relève plus le plafond", () => {
    expect(
      plafondGenerationEffectif({ maxPerDay: 15 }, { publicationSansRelectureAutorisee: true }),
    ).toBe(3);
    expect(plafondGenerationEffectif(null, { publicationSansRelectureAutorisee: true })).toBe(3);
  });
});

describe("C2c — pages villes gabaritées", () => {
  it("note haute : reste « generated » (file de validation humaine), jamais « approved »", () => {
    expect(statutPageVilleApresGeneration({ qualityScore: 95, seuil: 70, env: {} })).toBe(
      "generated",
    );
  });
  it("retour arrière par variable d'environnement", () => {
    expect(
      statutPageVilleApresGeneration({
        qualityScore: 95,
        seuil: 70,
        env: { VILLES_AUTO_APPROBATION_ACTIVE: "true" },
      }),
    ).toBe("approved");
    expect(
      statutPageVilleApresGeneration({
        qualityScore: 60,
        seuil: 70,
        env: { VILLES_AUTO_APPROBATION_ACTIVE: "true" },
      }),
    ).toBe("generated");
  });
  it("valeur autre que « true » : relecture", () => {
    expect(
      statutPageVilleApresGeneration({
        qualityScore: 95,
        seuil: 70,
        env: { VILLES_AUTO_APPROBATION_ACTIVE: "1" },
      }),
    ).toBe("generated");
  });
});

describe("plafond des actualités RSS", () => {
  it("relecture obligatoire : 2 au plus (réserve d'une place aux campagnes), même si la clé dit 10", () => {
    expect(plafondActualitesEffectif(10, {})).toBe(ARTICLES_MAX_JOUR_DEFAUT - 1);
    expect(plafondActualitesEffectif(undefined, {})).toBe(2);
  });
  it("jamais relevé : un plafond stocké plus bas reste", () => {
    expect(plafondActualitesEffectif(1, {})).toBe(1);
  });
  it("0 = pause RSS, conservé", () => {
    expect(plafondActualitesEffectif(0, {})).toBe(0);
    expect(plafondActualitesEffectif(-1, {})).toBe(0);
  });
  it("la case « sans relecture » ne relève plus le plafond", () => {
    expect(plafondActualitesEffectif(10, { publicationSansRelectureAutorisee: true })).toBe(2);
    expect(plafondActualitesEffectif(undefined, { publicationSansRelectureAutorisee: true })).toBe(
      2,
    );
  });
});

describe("relectureExigeeParOrigine (plan 365, § 8.3)", () => {
  it("vrai quand inputPayload.plan365 est un objet", () => {
    expect(relectureExigeeParOrigine({ plan365: { id: "E01" } })).toBe(true);
    expect(relectureExigeeParOrigine({ title: "x", plan365: {} })).toBe(true);
  });
  it("faux sinon", () => {
    for (const v of [
      {},
      null,
      undefined,
      "plan365",
      3,
      [],
      { plan365: null },
      { plan365: "x" },
      { plan365: [] },
    ]) {
      expect(relectureExigeeParOrigine(v), JSON.stringify(v)).toBe(false);
    }
  });
});
