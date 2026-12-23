import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Depenses } from "../_v2/Depenses";
import {
  assemblerDepensesEquipe,
  assemblerDepensesJournal,
  assemblerJournalEquipe as assemblerBrut,
  assemblerRapportsEquipe,
  type LigneEquipeBrute,
} from "@/server/seo-pilotage/lecture-unique/depenses";
import { periodesDepenses } from "@/server/seo-pilotage/lecture-unique/periodes-paris";
import { lirePlafondsEquipe } from "@/server/seo-pilotage/lecture-unique/plafonds-equipe";

// Valeurs INVENTÉES pour les tests (aucun rapport avec les plafonds réels).
const PF = lirePlafondsEquipe({
  SEO_EQUIPE_PLAFOND_PASSAGE_USD: "12",
  SEO_EQUIPE_PLAFOND_JOUR_USD: "6",
  SEO_EQUIPE_PLAFOND_SEMAINE_USD: "25",
  SEO_EQUIPE_PLAFOND_MENSUEL_USD: "56",
});
const assemblerJournalEquipe = (
  l: Parameters<typeof assemblerBrut>[0],
  p: Parameters<typeof assemblerBrut>[1],
  m: Date,
) => assemblerBrut(l, p, m, PF);

const P = periodesDepenses(new Date("2026-12-09T12:00:00Z"));
const LUE = "2026-12-09T12:00:00.000Z";
const MAINT = new Date(LUE);

const ligneEquipe = (o: Partial<LigneEquipeBrute> = {}): LigneEquipeBrute => ({
  id: "e1",
  compte: "A",
  mode: "secours",
  etat: "soldee",
  reserve: "250000",
  cout: "112000",
  coutDeclare: "112000",
  coutRecalcule: "112000",
  depassement: false,
  alerte: null,
  runId: "9001",
  reserveLe: "2026-12-09T08:00:00Z",
  soldeLe: "2026-12-09T09:00:00Z",
  ...o,
});

describe("onglet Dépenses", () => {
  it("éditeur : « réservé », aucun montant", () => {
    render(<Depenses donnees="reserve" lueLe={LUE} />);
    expect(screen.getByText("Réservé aux administrateurs")).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it("journal illisible : « indisponible », jamais 0 $", () => {
    render(
      <Depenses
        donnees={{ journal: null, equipe: assemblerDepensesEquipe(null, null) }}
        lueLe={LUE}
      />,
    );
    expect(screen.getAllByText("indisponible").length).toBe(3);
    expect(screen.queryByText(/0,00/)).toBeNull();
  });

  it("zéro réel : 0,00 $ et état vide par fournisseur", () => {
    const journal = assemblerDepensesJournal([], P);
    render(
      <Depenses
        donnees={{
          journal,
          equipe: assemblerDepensesEquipe(
            assemblerJournalEquipe([], P, MAINT),
            assemblerRapportsEquipe([], P.debutMois),
          ),
        }}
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
      assemblerJournalEquipe([ligneEquipe()], P, MAINT),
      assemblerRapportsEquipe(
        [{ semaine: "2026-W50", recuLe: "2026-12-08T08:00:00Z", coutUsd: null }],
        P.debutMois,
      ),
    );
    render(<Depenses donnees={{ journal, equipe }} lueLe={LUE} />);
    expect(screen.getAllByText("1,24 $").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/2 appels sans prix connu/)).toBeTruthy();
    expect(screen.getByText("incomplet")).toBeTruthy();
    expect(screen.getByText("non indiqué")).toBeTruthy();
    const jauge = [...document.querySelectorAll("p")].find((x) =>
      (x.textContent ?? "").startsWith("Ce mois :"),
    )?.textContent;
    expect(jauge ?? "").toContain("11,20");
    expect(jauge ?? "").toContain("(20 %)");
    // La console n'affiche aucun montant de plafond.
    expect(jauge ?? "").not.toContain("56,00");
    expect(screen.getAllByText("secret GitHub").length).toBe(2);
    expect(screen.queryByText("12,00 $")).toBeNull();
    expect(screen.queryByText("56,00 $")).toBeNull();
    expect(screen.getByText(/Dernier passage/).textContent).toContain("compte A");
  });

  it("équipe : plafond non renseigné = « plafond non renseigné », sans pourcentage", () => {
    const j = assemblerBrut([ligneEquipe()], P, MAINT, lirePlafondsEquipe({}));
    render(
      <Depenses
        donnees={{
          journal: null,
          equipe: assemblerDepensesEquipe(
            j,
            assemblerRapportsEquipe([], P.debutMois),
            lirePlafondsEquipe({}),
          ),
        }}
        lueLe={LUE}
      />,
    );
    const jauge = [...document.querySelectorAll("p")].find((x) =>
      (x.textContent ?? "").startsWith("Ce mois :"),
    )?.textContent;
    expect(jauge ?? "").toContain("plafond non renseigné");
    expect(jauge ?? "").not.toContain("%");
    expect(jauge ?? "").not.toContain("atteint");
  });

  it("équipe : aucune ligne = « aucun passage payé » et trois jauges affichées à zéro", () => {
    render(
      <Depenses
        donnees={{
          journal: null,
          equipe: assemblerDepensesEquipe(
            assemblerJournalEquipe([], P, MAINT),
            assemblerRapportsEquipe([], P.debutMois),
          ),
        }}
        lueLe={LUE}
      />,
    );
    expect(screen.getByText("Aucun passage payé ce mois")).toBeTruthy();
    // Début de mois : les trois jauges restent affichées, à zéro (jamais masquées).
    const textes = [...document.querySelectorAll("p")].map((x) => x.textContent ?? "");
    for (const libelle of ["Ce mois :", "Cette semaine :", "Aujourd'hui :"]) {
      const jauge = textes.find((t) => t.startsWith(libelle));
      expect(jauge, libelle).toBeTruthy();
      expect(jauge).toContain("0,00");
      expect(jauge).toContain("(0 %)");
    }
  });

  it("équipe : table absente = « indisponible » pour le journal, rapports lus", () => {
    render(
      <Depenses
        donnees={{
          journal: null,
          equipe: assemblerDepensesEquipe(null, assemblerRapportsEquipe([], P.debutMois)),
        }}
        lueLe={LUE}
      />,
    );
    expect(screen.getByText(/Le journal des dépenses de l'équipe/)).toBeTruthy();
    expect(screen.queryByText("Aucun passage payé ce mois")).toBeNull();
  });

  it("équipe : non soldée (montant maximal), dépassement et écart signalés en mots", () => {
    const j = assemblerJournalEquipe(
      [
        ligneEquipe({
          id: "n1",
          compte: "B",
          etat: "reservee",
          cout: null,
          coutDeclare: null,
          coutRecalcule: null,
          soldeLe: null,
          reserve: "275000",
          reserveLe: "2026-12-09T06:00:00Z",
        }),
        ligneEquipe({
          id: "d1",
          reserve: "100000",
          cout: "111000",
          coutDeclare: "100000",
          coutRecalcule: "111000",
          depassement: true,
        }),
      ],
      P,
      MAINT,
    );
    render(
      <Depenses
        donnees={{
          journal: null,
          equipe: assemblerDepensesEquipe(j, assemblerRapportsEquipe([], P.debutMois)),
        }}
        lueLe={LUE}
      />,
    );
    expect(screen.getByText("Non soldée")).toBeTruthy();
    expect(screen.getByText(/comptée au maximum \(27,50/)).toBeTruthy();
    expect(screen.getByText("Dépassement")).toBeTruthy();
    expect(screen.getByText(/1,10.*au-dessus de la réservation/)).toBeTruthy();
    expect(screen.getByText("À vérifier")).toBeTruthy();
  });
});
