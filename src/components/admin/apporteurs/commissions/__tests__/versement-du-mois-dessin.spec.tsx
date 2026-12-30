/** Nouveau dessin du versement : mêmes montants et mêmes gestes que l'écran actuel. Données inventées. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  marquerVerseAction: vi.fn(),
  ouvrirRibAVirerAction: vi.fn(),
  qualifierCommissionAction: vi.fn(),
}));

import { VersementDuMois } from "../VersementDuMois";
import { VersementDuMoisDessin } from "../VersementDuMoisDessin";

const piece = (numero: string, totalCents: number, o: Record<string, unknown> = {}) => ({
  apporteurId: "a1",
  apporteur: "Camille Essai",
  numero,
  totalCents,
  lignes: 1,
  emissionAt: new Date("2027-01-11T09:00:00Z"),
  paiementIntegralAt: null,
  siren: "732829320",
  mois: "2027-01",
  echeance: new Date("2027-02-10T12:00:00Z"),
  echeanceDepassee: false,
  echeanceAvantFinDePeriode: false,
  avoirs: [] as string[],
  recue: false,
  ...o,
});
const compte = {
  gelee: false,
  compteFin4: "0000",
  precedentFin4: null,
  repriseEnAttenteCents: 0,
};
const personne = (id: string, o: Record<string, unknown>) => ({
  ...compte,
  apporteurId: id,
  apporteur: `Personne ${id}`,
  siren: "732829320",
  groupees: [] as ReturnType<typeof piece>[],
  totalGroupeCents: 0,
  autres: [] as ReturnType<typeof piece>[],
  ...o,
});

const LU = {
  mois: "2027-01",
  moisVersement: "2027-02",
  fenetre: { premier: "2027-02-01", dernier: "2027-02-08" },
  reference: "Axion-IA.com 01/2027",
  personnes: [
    personne("a1", {
      groupees: [
        piece("AXI-APP-1", 1_100, { echeanceDepassee: true, avoirs: ["AV-1"] }),
        piece("AXI-APP-2", 2_200),
      ],
      totalGroupeCents: 3_300,
      autres: [piece("AXI-APP-3", 700, { facturesNonCouvertes: ["F-9"] })],
    }),
    personne("a2", { gelee: true, groupees: [piece("AXI-APP-4", 4_400)], totalGroupeCents: 4_400 }),
    personne("a3", {
      repriseEnAttenteCents: 150,
      groupees: [piece("AXI-APP-5", 5_500)],
      totalGroupeCents: 5_500,
    }),
  ],
  totalCents: 13_200,
  aPart: [{ ...compte, piece: piece("AXI-APP-6", 600, { apporteurId: "a4" }) }],
  arrive: [{ apporteurId: "a5", apporteur: "Dominique Essai", totalCents: 500 }],
  dejaVire: [{ apporteurId: "a6", apporteur: "Alix Essai", totalCents: 900 }],
  primesAValider: 2,
};

/** Le texte, élément par élément : deux nombres voisins ne se collent pas. */
const texte = (e: Element): string =>
  [...e.querySelectorAll("*")]
    .map((x) =>
      [...x.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join(""),
    )
    .join(" | ");
const montants = (t: string) =>
  [...new Set(t.replace(/[\u00a0\u202f]/g, " ").match(/\d[\d ]*(,\d\d)? €/g) ?? [])].sort();
const envois = (c: Element) =>
  [...c.querySelectorAll("form")]
    .map((f) =>
      ["apporteurId", "numero", "numeros", "avoirs", "attenduCents"]
        .map((n) => f.querySelector<HTMLInputElement>(`input[name="${n}"]`)?.value ?? "-")
        .join("|"),
    )
    .sort();

const props = { examens: 0, adminPrefix: "x", controleFin4: false, peutPayer: true };

afterEach(cleanup);

describe("versement du mois, nouveau dessin", () => {
  it("écrit les mêmes montants et envoie les mêmes listes que l'écran actuel", () => {
    const actuel = render(<VersementDuMois lu={LU} v10 {...props} />);
    const attendus = montants(texte(actuel.container));
    const envoisActuels = envois(actuel.container);
    cleanup();
    const neuf = render(<VersementDuMoisDessin lu={LU} {...props} />);
    const lus = montants(texte(neuf.container));
    for (const m of attendus) expect(lus).toContain(m);
    // Aucun montant neuf : rien n'est recalculé.
    expect(lus.filter((m) => !attendus.includes(m))).toEqual([]);
    expect(envois(neuf.container)).toEqual(envoisActuels);
    for (const n of [
      "AXI-APP-3",
      "F-9",
      "Gelée",
      "Reprise en attente",
      "Arrive en mars",
      "2 prime",
    ])
      expect(neuf.container.textContent).toContain(n);
  });

  it("sans le droit de facturer : aucun bouton « Virer » ni formulaire", () => {
    const { container, queryAllByRole } = render(
      <VersementDuMoisDessin lu={LU} {...props} peutPayer={false} hrefPrimes="/x" />,
    );
    expect(queryAllByRole("button", { name: /Virer/ })).toEqual([]);
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector('a[href="/x"]')).toBeNull();
  });

  it("panne de lecture : dite, rien d'autre", () => {
    const { container } = render(<VersementDuMoisDessin lu={null} {...props} />);
    expect(container.querySelector('[role="alert"]')!.textContent).toContain("n'a pas pu être lue");
  });
});

describe("M7 au nouveau dessin", () => {
  it("l'encaissement manquant mène à la facture client", () => {
    const { container } = render(
      <VersementDuMoisDessin
        lu={LU as never}
        examens={0}
        adminPrefix="x"
        peutPayer
        controleFin4={false}
        fichesFactures={new Map([["F-9", "fiche-9"]])}
      />,
    );
    expect(container.querySelector('a[href="/fr/x/qualiopi/facturation/fiche-9"]')).not.toBeNull();
  });
});
