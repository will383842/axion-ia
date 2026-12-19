import { describe, it, expect } from "vitest";
import { estLienFinancementFormation } from "./hors-sujet-formation";
import { selectExternalLinksPure } from "./helpers-server-safe";
import { ALL_EXTERNAL_LINKS } from "./master";
import type { ExternalLink } from "./types";

const base = ALL_EXTERNAL_LINKS.find(
  (l) =>
    l.authority >= 4 &&
    l.status === "active" &&
    !l.isCompetitor &&
    !l.paywall &&
    l.indexable &&
    l.isHttps &&
    l.language === "fr" &&
    !estLienFinancementFormation(l),
)!;

function lien(id: string, url: string, title: string, topics: string[] = []): ExternalLink {
  return { ...base, id, url, title, topics, organization: id, verticales: [] };
}

describe("liens de financement/certification de formation", () => {
  it("détecte RNCP, France compétences, OPCO, CPF", () => {
    expect(
      estLienFinancementFormation(
        lien("a", "https://www.francecompetences.fr/recherche/rncp/", "Recherche", []),
      ),
    ).toBe(true);
    expect(estLienFinancementFormation(lien("b", "https://x.fr/y", "Guide OPCO", []))).toBe(true);
    expect(estLienFinancementFormation(lien("c", "https://x.fr/y", "Aides", ["cpf"]))).toBe(true);
    expect(estLienFinancementFormation(lien("d", "https://www.cnil.fr/ia", "CNIL IA", []))).toBe(
      false,
    );
  });

  it("n'est jamais choisi à la sélection, sans rien inventer", () => {
    const rncp = lien(
      "rncp",
      "https://www.francecompetences.fr/recherche/rncp/",
      "Recherche RNCP",
      ["rncp"],
    );
    const fil = lien("fil", "https://www.francecompetences.fr/actualites/", "Le fil FC", []);
    const cnil = lien("cnil", "https://www.cnil.fr/ia", "CNIL IA", []);
    const res = selectExternalLinksPure([rncp, fil, cnil], { count: 4, minAuthority: 1 });
    expect(res.map((l) => l.id)).toEqual(["cnil"]);
  });

  it("les deux titres du catalogue n'ont plus d'astérisques", () => {
    const fc = ALL_EXTERNAL_LINKS.filter(
      (l) => l.id === "auto-natfr-7-196" || l.id === "auto-natfr-7-197",
    );
    expect(fc).toHaveLength(2);
    for (const l of fc) expect(l.title).not.toContain("*");
  });
});
