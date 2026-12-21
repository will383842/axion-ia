/**
 * C31 — anti-doublon du tirage des campagnes dans `selectKeywordRich`.
 * Le contrôle est celui de la chaîne (`quality/garde-doublon-sujet`) ; ici on vérifie le
 * branchement : sujet trop proche d'un titre 2027 / d'un publié => sauté, neuf => gardé,
 * vivier épuisé => comportement existant (repli puis `null`, F120 en aval).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const queryRawMock = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const publiesMock = vi.fn<() => Promise<Array<{ titre: string; slug: string }>>>();
const enFileMock = vi.fn<() => Promise<Array<{ titre: string; slug: string }>>>();

vi.mock("@/lib/prisma", () => ({
  prisma: { $queryRaw: (...args: unknown[]) => queryRawMock(...args) },
}));
vi.mock("../lib/mot-cle-deja-vise", async (orig) => ({
  ...(await orig<typeof import("../lib/mot-cle-deja-vise")>()),
  chargerMotsClesDejaVises: async () => ({ requetes: new Set(), titres: [], complet: true }),
}));
vi.mock("../plan-365/controle-doublon-io", () => ({
  lireArticlesPublies: () => publiesMock(),
  lireContenusEnFile: () => enFileMock(),
}));
vi.mock("../plan-365/titres-2027-donnees", () => ({
  TITRES_2027_PRIORITE: [
    { question: "Automatiser avec l'IA le suivi des devis clients d'une PME de services" },
  ],
}));
vi.mock("@/content/keywords/master", () => ({ ALL_KEYWORD_SEEDS: [] }));

import { selectKeywordRich, __resetInMemoryCounters } from "../keyword-selector";
import { __reinitialiserCorpusCampagne, doublonDeCampagne } from "../lib/garde-doublon-campagne";

const ligne = (term: string) => [{ term, search_intent: null, cluster_id: null }];

beforeEach(() => {
  queryRawMock.mockReset();
  publiesMock.mockReset().mockResolvedValue([]);
  enFileMock.mockReset().mockResolvedValue([]);
  __resetInMemoryCounters();
  __reinitialiserCorpusCampagne();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("selectKeywordRich — anti-doublon de campagne (C31)", () => {
  it("saute un sujet trop proche d'un titre 2027 et tire le suivant", async () => {
    queryRawMock
      .mockResolvedValueOnce(
        ligne("Automatiser avec l'IA le suivi des devis clients d'une PME de services"),
      )
      .mockResolvedValueOnce(ligne("audit IA pour TPE"));
    const sautes = vi.fn();
    const r = await selectKeywordRich({ vertical: "audits", surSujetsSautes: sautes });
    expect(r?.term).toBe("audit IA pour TPE");
    expect(sautes).toHaveBeenLastCalledWith(1);
  });

  it("saute un sujet trop proche d'un article publié", async () => {
    publiesMock.mockResolvedValue([
      { titre: "Automatiser la facturation des cabinets comptables", slug: "facturation-cabinets" },
    ]);
    queryRawMock
      .mockResolvedValueOnce(ligne("Automatiser la facturation des cabinets comptables"))
      .mockResolvedValueOnce(ligne("audit IA pour TPE"));
    const r = await selectKeywordRich({ vertical: "audits" });
    expect(r?.term).toBe("audit IA pour TPE");
  });

  it("saute un sujet trop proche d'un job en file", async () => {
    enFileMock.mockResolvedValue([{ titre: "chatbot support client pour une PME", slug: "" }]);
    queryRawMock
      .mockResolvedValueOnce(ligne("chatbot support client pour une PME"))
      .mockResolvedValueOnce(ligne("audit IA pour TPE"));
    const r = await selectKeywordRich({ vertical: "audits" });
    expect(r?.term).toBe("audit IA pour TPE");
  });

  it("garde un sujet neuf, sans rien sauter", async () => {
    queryRawMock.mockResolvedValueOnce(ligne("audit IA pour TPE"));
    const sautes = vi.fn();
    const r = await selectKeywordRich({ vertical: "audits", surSujetsSautes: sautes });
    expect(r?.term).toBe("audit IA pour TPE");
    expect(queryRawMock).toHaveBeenCalledTimes(1);
    expect(sautes).toHaveBeenLastCalledWith(0);
  });

  it("vivier épuisé : au plus 8 tirages, puis comportement existant (null, F120 en aval)", async () => {
    queryRawMock.mockResolvedValue(
      ligne("Automatiser avec l'IA le suivi des devis clients d'une PME de services"),
    );
    const sautes = vi.fn();
    const r = await selectKeywordRich({ vertical: "audits", surSujetsSautes: sautes });
    expect(queryRawMock).toHaveBeenCalledTimes(8);
    expect(r).toBeNull();
    expect(sautes).toHaveBeenLastCalledWith(8);
  });

  it("lecture du corpus en échec : échec ouvert, le sujet est gardé", async () => {
    publiesMock.mockRejectedValue(new Error("base muette"));
    queryRawMock.mockResolvedValueOnce(ligne("audit IA pour TPE"));
    const r = await selectKeywordRich({ vertical: "audits" });
    expect(r?.term).toBe("audit IA pour TPE");
  });
});

describe("doublonDeCampagne — règle 3 non appliquée aux mots-clés de campagne", () => {
  const publie = [
    {
      titre: "Comment mener un audit complet en PME",
      slug: "audit-ia-pme",
      source: "publie" as const,
    },
  ];

  it("n'écarte pas « audit IA » contenu dans le slug publié « audit-ia-pme »", () => {
    expect(doublonDeCampagne("audit IA", publie)).toBeNull();
  });

  it("écarte toujours un vrai doublon de titre (règle 1)", () => {
    const d = doublonDeCampagne("Comment mener un audit complet en PME", publie);
    expect(d?.regle).toBe("titre_proche");
  });

  it("écarte toujours des mots communs (règle 2)", () => {
    const corpus = [
      {
        titre: "Automatiser le suivi des devis clients dans une PME de services",
        slug: "suivi-devis",
        source: "publie" as const,
      },
    ];
    const d = doublonDeCampagne(
      "Automatiser le suivi des devis clients d'une PME de services",
      corpus,
    );
    expect(d?.regle).not.toBe("mot_cle_dans_slug");
    expect(d).not.toBeNull();
  });
});
