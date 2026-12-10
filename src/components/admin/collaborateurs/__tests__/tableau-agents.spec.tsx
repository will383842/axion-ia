import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { TableauAgents, TotauxAgents } from "../TableauAgents";

const LIGNE = {
  memberId: "m1",
  etapes: [
    { etape: "analyse", libelle: "Analyse locale", etat: "absente", detail: null },
    { etape: "redaction", libelle: "Rédaction", etat: "fait", detail: "2 passages" },
    { etape: "anti_doublon", libelle: "Anti-doublon", etat: "fait", detail: null },
    { etape: "examen", libelle: "Examen", etat: "fait", detail: "2 examens, dernier : prete" },
    { etape: "decision", libelle: "Décision", etat: "fait", detail: "bloquee" },
  ],
  cycles: 2,
  coutUsd: 1.234,
  decision: "bloquee",
  cause: "cycles",
} as const;

describe("TableauAgents (lot 12)", () => {
  it("montre les étapes, les cycles, le coût et la cause, en libellés", () => {
    const h = renderToStaticMarkup(<TableauAgents ligne={LIGNE as never} />);
    for (const t of ["Analyse locale", "Rédaction", "Anti-doublon", "Examen", "Décision"]) {
      expect(h).toContain(t);
    }
    expect(h).toContain("bloquée par l&#x27;équipe IA");
    expect(h).toContain("Reprises : 2");
    expect(h).toContain("plusieurs reprises sans y arriver");
  });

  it("lecture seule : aucun bouton, aucun formulaire", () => {
    const h = renderToStaticMarkup(<TableauAgents ligne={LIGNE as never} />);
    expect(h).not.toMatch(/<(button|form|input|a )/);
  });

  it("le total du mois : chiffres seulement", () => {
    const h = renderToStaticMarkup(
      <TotauxAgents
        totaux={{ preparees: 4, publieesParWill: 3, bloquees: 1, coutMoyenUsd: 0.9 }}
      />,
    );
    expect(h).toContain("Pages préparées : 4");
    expect(h).toContain("Pages publiées par Will : 3");
    expect(h).toContain("Pages bloquées : 1");
    expect(h).not.toMatch(/<(button|form|input)/);
  });
});
