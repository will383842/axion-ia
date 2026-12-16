import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Depenses } from "../_v2/Depenses";
import {
  assemblerDepensesEquipe,
  assemblerDepensesJournal,
} from "@/server/seo-pilotage/lecture-unique/depenses";
import { periodesDepenses } from "@/server/seo-pilotage/lecture-unique/periodes-paris";

const P = periodesDepenses(new Date("2026-12-09T12:00:00Z"));
const LUE = "2026-12-09T12:00:00.000Z";

describe("onglet Dépenses", () => {
  it("éditeur : « réservé », aucun montant", () => {
    render(<Depenses donnees="reserve" lueLe={LUE} />);
    expect(screen.getByText("Réservé aux administrateurs")).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it("journal illisible : « indisponible », jamais 0 $", () => {
    render(<Depenses donnees={{ journal: null, equipe: null }} lueLe={LUE} />);
    expect(screen.getAllByText("indisponible").length).toBe(2);
    expect(screen.queryByText(/0,00/)).toBeNull();
  });

  it("zéro réel : 0,00 $ et état vide par fournisseur", () => {
    const journal = assemblerDepensesJournal([], P);
    render(
      <Depenses
        donnees={{ journal, equipe: assemblerDepensesEquipe([], P.debutMois) }}
        lueLe={LUE}
      />,
    );
    expect(screen.getByText("Aucune dépense ce mois-ci")).toBeTruthy();
    expect(screen.getByText("Aucun rapport de l'équipe")).toBeTruthy();
    expect(screen.getAllByText("0,00 $").length).toBeGreaterThan(0);
  });

  it("montants, prix inconnu signalé, équipe incomplète", () => {
    const journal = assemblerDepensesJournal(
      [
        {
          poste: "visio",
          provider: "openai",
          sept: "12350",
          semaine: "12350",
          mois: "25000",
          sansPrix: "0",
        },
        {
          poste: "generation",
          provider: "anthropic",
          sept: "0",
          semaine: "0",
          mois: "0",
          sansPrix: "2",
        },
      ],
      P,
    );
    const equipe = assemblerDepensesEquipe(
      [{ semaine: "2026-W50", recuLe: "2026-12-08T08:00:00Z", coutUsd: null }],
      P.debutMois,
    );
    render(<Depenses donnees={{ journal, equipe }} lueLe={LUE} />);
    expect(screen.getAllByText("1,24 $").length).toBeGreaterThan(0);
    expect(screen.getByText(/2 appels sans prix connu/)).toBeTruthy();
    expect(screen.getByText("incomplet")).toBeTruthy();
    expect(screen.getByText("non indiqué")).toBeTruthy();
    // La console n'affiche plus aucun montant de plafond : le secret GitHub fait foi.
    expect(screen.getAllByText("secret GitHub").length).toBe(2);
    expect(screen.queryByText("30,00 $")).toBeNull();
    expect(screen.queryByText("80,00 $")).toBeNull();
  });
});
