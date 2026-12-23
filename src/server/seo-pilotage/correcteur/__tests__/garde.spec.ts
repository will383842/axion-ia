import { describe, expect, it } from "vitest";

import { RECETTES, type CauseDiagnostic } from "../../diagnostic/recettes";
import { cheminsInterdits, planifierPr, PR_MAX_PAR_PASSAGE, type Candidat } from "../garde";

const ENV = { SEO_CORRECTEUR_ENABLED: "true" };
const causeA = (Object.keys(RECETTES) as CauseDiagnostic[]).find(
  (c) => RECETTES[c].classe === "A",
)!;
const causeC = (Object.keys(RECETTES) as CauseDiagnostic[]).find(
  (c) => RECETTES[c].classe === "C",
)!;
const candidat = (plus: Partial<Candidat> = {}): Candidat => ({
  cause: causeA,
  eprouvee: true,
  pages: ["/fr/a"],
  ...plus,
});

describe("correcteur classe A (O5-r) : garde-fous", () => {
  it.each([
    ".github/workflows/ci.yml",
    "prisma/schema.prisma",
    "tests/unit/x.spec.ts",
    "src/lib/__tests__/a.ts",
    "src/lib/a.test.ts",
    ".claude/agents/x.md",
    "src/proxy.ts",
    "next.config.ts",
    "package.json",
    "pnpm-lock.yaml",
    "src/app/robots.ts",
    "public/robots.txt",
    "public/images/a.webp",
    "src/content/journee-ia/page.ts",
    "../hors-depot.ts",
    "scripts/x.ts",
    "src/../prisma/schema.prisma",
  ])("chemin interdit : %s", (chemin) => {
    expect(cheminsInterdits([chemin])).toEqual([chemin]);
  });

  it("chemins permis : contenu et gabarits", () => {
    expect(cheminsInterdits(["src/content/services.ts", "messages/fr.json"])).toEqual([]);
  });

  it("éteint : aucun plan", () => {
    expect(planifierPr([candidat()], {})).toEqual({ pr: [], ecartes: [] });
  });

  it("une cause = une PR ; classe A, éprouvée et 50 pages au plus", () => {
    const beaucoup = Array.from({ length: 51 }, (_, i) => `/fr/p${i}`);
    const p = planifierPr(
      [
        candidat({ pages: ["/fr/a"] }),
        candidat({ pages: ["/fr/b", "/fr/a"] }),
        candidat({ cause: causeC }),
        candidat({ cause: causeA, eprouvee: false }),
      ],
      ENV,
    );
    expect(p.pr).toEqual([{ cause: causeA, pages: ["/fr/a", "/fr/b"] }]);
    expect(p.ecartes.map((e) => e.motif)).toEqual(["classe", "non_eprouvee"]);
    expect(planifierPr([candidat({ pages: beaucoup })], ENV).ecartes[0]?.motif).toBe("portee");
  });

  it("jamais plus de 3 PR par passage", () => {
    expect(PR_MAX_PAR_PASSAGE).toBe(3);
  });
});
