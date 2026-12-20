import { describe, expect, it, vi } from "vitest";
import { preControleSujet, tickPlan365, type PortsPlan365 } from "../plan-365";
import type { SujetPlan365 } from "../types";

const S: SujetPlan365 = {
  n: 1,
  jourCible: "2026-12-10",
  id: "C001",
  question: "Quel budget prévoir pour former une équipe à l'IA ?",
  motCle: "budget former équipe",
  intention: "information",
  modele: "guide",
  cta: "diagnostic",
  cible: "PME",
  secteurSlug: null,
  activiteSlug: null,
  titreDate: false,
};
const opts = { financementPublicAutorise: false };

describe("autresPages : le slug d'une FAQ n'écarte jamais un sujet", () => {
  it("slug de FAQ réaliste contenant le mot-clé : le sujet PASSE (slug vidé pour la détection)", () => {
    const r = preControleSujet(S, [], {
      ...opts,
      autresPages: [
        {
          titre: "Combien coûte une formation ?",
          slug: "",
          slugReel: "article-x-combien-coute-budget-former-equipe-pme",
          genre: "faq",
        },
      ],
    });
    expect(r).toBeNull();
  });
  it("même un slug non vidé par l'appelant n'est pas lu par la détection", () => {
    const r = preControleSujet(S, [], {
      ...opts,
      autresPages: [
        {
          titre: "Combien coûte une formation ?",
          slug: "article-x-combien-coute-budget-former-equipe-pme",
          genre: "faq",
        },
      ],
    });
    expect(r).toBeNull();
  });
  it("un titre de glossaire réel (le terme) identique au sujet écarte toujours", () => {
    const g = { ...S, question: "Chatbot RAG", motCle: "chatbot rag" };
    expect(
      preControleSujet(g, [], {
        ...opts,
        autresPages: [{ titre: "Chatbot RAG", slug: "", genre: "glossaire" }],
      })?.code,
    ).toBe("doublon_publie");
  });
});

function ports(over: Partial<PortsPlan365>): PortsPlan365 {
  return {
    env: { CONTENT_PLAN_365: "true" },
    maintenant: () => new Date("2026-12-10T10:00:00Z"),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => 0,
    identifiantsDejaEnfiles: async () => new Set(),
    prendreVerrouJour: async () => true,
    articlesPublies: async () => [],
    ecarter: async () => undefined,
    enfiler: async () => "enfile",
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
}

describe("tickPlan365 et autresPages", () => {
  it("transmet autresPages : un sujet identique à une FAQ publiée est écarté pendant le tick", async () => {
    const ecarter = vi.fn(async (_s: unknown, _r: unknown) => undefined);
    const enfiler = vi.fn(async () => "enfile" as const);
    const r = await tickPlan365(
      ports({
        ecarter,
        enfiler,
        autresPages: async () => [{ titre: S.question, slug: "", genre: "faq" }],
      }),
      [S],
      3,
    );
    expect(ecarter).toHaveBeenCalledOnce();
    expect(ecarter.mock.calls[0]![1]).toMatchObject({ code: "doublon_publie" });
    expect(enfiler).not.toHaveBeenCalled();
    expect(r.issue).toBe("tous_ecartes");
  });
  it("une erreur de autresPages arrête tout AVANT le verrou du jour", async () => {
    const verrou = vi.fn(async () => true);
    const enfiler = vi.fn();
    await expect(
      tickPlan365(
        ports({
          prendreVerrouJour: verrou,
          enfiler,
          autresPages: async () => {
            throw new Error("faq illisible");
          },
        }),
        [S],
        3,
      ),
    ).rejects.toThrow("faq illisible");
    expect(verrou).not.toHaveBeenCalled();
    expect(enfiler).not.toHaveBeenCalled();
  });
});
