// @vitest-environment node
import { describe, expect, it } from "vitest";

import { ALL_KB_FACTS } from "../../../../prisma/seeds/content-gen/seed-kb-facts";
import { KB_UN_A_UN } from "@/server/content-gen/kb/un-a-un";
import {
  REDIRECTIONS_KB_FACT_ESSAI,
  cibleKbFactRetiree,
  listerLiensKbFactRetirees,
} from "../kb-fact-retirees";

const ALLUME = { KB_FACT_REDIRECTIONS_ESSAI: "true" };

describe("listerLiensKbFactRetirees", () => {
  it("liste les liens vers des fiches absentes du code, pas les fiches conservées", () => {
    const liens = listerLiensKbFactRetirees(
      [
        {
          origine: "a.md",
          texte: [
            "[x](/fr/connaissances/kb-fact-audit-022-fr) et /fr/connaissances/kb-fact-audit-004-fr",
            '<a href="https://axion-ia.com/fr/connaissances/kb-fact-roi-ia-040-fr#a">y</a>',
            "identifiant seul kb-fact-audit-001, sans lien",
          ].join("\n"),
        },
      ],
      new Set(["audit-004"]),
    );
    expect(liens).toEqual([
      { origine: "a.md", ligne: 1, slug: "kb-fact-audit-022-fr" },
      { origine: "a.md", ligne: 2, slug: "kb-fact-roi-ia-040-fr" },
    ]);
  });
});

describe("cibleKbFactRetiree", () => {
  it("drapeau éteint : aucune redirection", () => {
    expect(cibleKbFactRetiree("kb-fact-audit-022-fr", {})).toBeNull();
    expect(
      cibleKbFactRetiree("kb-fact-audit-022-fr", { KB_FACT_REDIRECTIONS_ESSAI: "1" }),
    ).toBeNull();
  });

  it("allumé : équivalent réel seulement, sinon 404", () => {
    expect(cibleKbFactRetiree("kb-fact-audit-022-fr", ALLUME)).toBe("kb-fact-audit-004-fr");
    expect(cibleKbFactRetiree("kb-fact-audit-033-fr", ALLUME)).toBeNull();
    expect(cibleKbFactRetiree("constructor", ALLUME)).toBeNull();
  });

  it("projection Gartner retirée → la fiche publique qui dit la même chose", () => {
    expect(cibleKbFactRetiree("kb-fact-impl-013-fr", ALLUME)).toBe("kb-fact-roi-ia-003-fr");
  });

  it("sources retirées, cibles conservées, thème témoin intact", () => {
    const presentes = new Set(ALL_KB_FACTS.map((f) => `kb-fact-${f.id}-fr`));
    for (const [source, cible] of Object.entries(REDIRECTIONS_KB_FACT_ESSAI)) {
      expect(presentes.has(source), source).toBe(false);
      expect(presentes.has(cible), cible).toBe(true);
    }
    // Témoin (un-à-un) : aucune entrée, ses fiches retirées restent en 404.
    expect(KB_UN_A_UN.length).toBeGreaterThan(0);
    expect(Object.keys(REDIRECTIONS_KB_FACT_ESSAI).some((s) => s.startsWith("kb-fact-ua-"))).toBe(
      false,
    );
  });
});
