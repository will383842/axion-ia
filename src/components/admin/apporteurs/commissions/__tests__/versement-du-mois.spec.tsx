/** La liste du mois à l'écran : vide, normale, en erreur. Noms et montants inventés. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  marquerVerseAction: vi.fn(async () => ({ etat: "ok", message: "Virement confirmé (essai)." })),
  ouvrirRibAVirerAction: vi.fn(),
  qualifierCommissionAction: vi.fn(),
}));

import { VersementDuMois } from "../VersementDuMois";

const piece = (numero: string, totalCents: number, echeance: string) => ({
  apporteurId: "a1",
  apporteur: "Camille Essai",
  numero,
  totalCents,
  lignes: 1,
  emissionAt: new Date("2027-01-11T09:00:00Z"),
  paiementIntegralAt: null,
  siren: "732829320",
  mois: "2027-01",
  echeance: new Date(`${echeance}T12:00:00Z`),
  echeanceDepassee: false,
  echeanceAvantFinDePeriode: false,
  avoirs: [],
  recue: false,
});

const LU = {
  mois: "2027-01",
  moisVersement: "2027-02",
  fenetre: { premier: "2027-02-01", dernier: "2027-02-08" },
  reference: "Axion-IA.com 01/2027",
  personnes: [
    {
      apporteurId: "a1",
      apporteur: "Camille Essai",
      siren: "732829320",
      gelee: false,
      compteFin4: "0000",
      precedentFin4: null,
      repriseEnAttenteCents: 0,
      groupees: [
        piece("AXI-APP-2027-0001", 1_000, "2027-02-10"),
        piece("AXI-APP-2027-0002", 2_000, "2027-02-10"),
      ],
      totalGroupeCents: 3_000,
      autres: [],
    },
  ],
  totalCents: 3_000,
  aPart: [],
  arrive: [{ apporteurId: "a2", apporteur: "Dominique Essai", totalCents: 500 }],
  dejaVire: [],
  primesAValider: 1,
};

const monter = (lu: Parameters<typeof VersementDuMois>[0]["lu"], peutPayer = true) =>
  render(
    <VersementDuMois
      lu={lu}
      examens={0}
      adminPrefix="x"
      peutPayer={peutPayer}
      v10={false}
      controleFin4={false}
    />,
  );

afterEach(cleanup);

describe("versement du mois à l'écran", () => {
  it("une ligne par personne, un montant, la liste exacte envoyée", () => {
    const { container } = monter(LU);
    expect(screen.getByText("Versement de février : clients payés en janvier")).toBeTruthy();
    expect(container.textContent).toContain("entre le lundi 1er février et le lundi 8 février");
    expect(container.textContent).toContain("1 prime(s) à valider");
    expect(container.textContent).toContain("Arrive en mars");
    expect(container.querySelector<HTMLInputElement>('input[name="numeros"]')!.value).toBe(
      "AXI-APP-2027-0001,AXI-APP-2027-0002",
    );
    expect(container.querySelector<HTMLInputElement>('input[name="attenduCents"]')!.value).toBe(
      "3000",
    );
    // Le mois en cours n'a aucun bouton.
    expect(container.querySelector('[data-section="arrive"]')!.querySelector("form")).toBeNull();
  });

  it("sans le droit de payer : la liste, aucun formulaire", () => {
    const { container } = monter(LU, false);
    expect(container.querySelector("form")).toBeNull();
  });

  it("reprise en attente : dite, aucun bouton, sauf pour la facture de la personne", () => {
    const p = { ...LU.personnes[0]!, repriseEnAttenteCents: 1_000 };
    const { container } = monter({ ...LU, personnes: [p] });
    expect(container.textContent).toContain("Ne virez pas nos factures à cette personne");
    expect(container.querySelector('input[name="attenduCents"]')).toBeNull();
    cleanup();
    const recue = { ...piece("AXI-FRA-2027-0001", 700, "2027-02-10"), recue: true };
    const r = monter({ ...LU, personnes: [{ ...p, autres: [recue] }] });
    const champs = r.container.querySelectorAll<HTMLInputElement>('input[name="attenduCents"]');
    expect([...champs].map((x) => x.value)).toEqual(["700"]);
  });

  it("vide", () => {
    const { container } = monter({ ...LU, personnes: [], totalCents: 0, arrive: [] });
    expect(container.textContent).toContain("Rien à virer pour les paiements de janvier.");
  });

  it("lecture en échec", () => {
    monter(null);
    expect(screen.getByRole("alert").textContent).toBe(
      "La liste n'a pas pu être lue. Rien n'a été modifié.",
    );
  });
});

describe("E-M5 : la réussite d'un virement du mois reste à l'écran", () => {
  it("le message s'affiche au-dessus de la liste, même quand la ligne virée la quitte", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const { container, rerender } = monter(LU);
    fireEvent.submit(container.querySelector('input[name="numeros"]')!.closest("form")!);
    await screen.findByRole("status");
    rerender(
      <VersementDuMois
        lu={{ ...LU, personnes: [], totalCents: 0 }}
        examens={0}
        adminPrefix="x"
        peutPayer
        v10={false}
        controleFin4={false}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Virement confirmé (essai).");
  });
});

describe("petits manques du versement du mois", () => {
  const recue = {
    ...piece("AXI-FRA-2027-0001", 700, "2027-02-10"),
    recue: true,
    echeanceDepassee: true,
  };
  const avec = (x: unknown) =>
    ({
      ...LU,
      personnes: [{ ...LU.personnes[0]!, groupees: [], autres: [x] }],
    }) as unknown as typeof LU;

  it("M6 : la facture reçue dit sa date et qu'elle est dépassée", () => {
    const { container } = monter(avec(recue));
    expect(container.textContent).toContain("due le 10 février 2027 (dépassée)");
  });

  it("M7 : l'encaissement manquant mène à la facture client", () => {
    const x = { ...piece("AXI-APP-2027-0009", 700, "2027-02-10"), facturesNonCouvertes: ["F-9"] };
    const { container } = render(
      <VersementDuMois
        lu={avec(x)}
        examens={0}
        adminPrefix="x"
        peutPayer
        v10={false}
        controleFin4={false}
        fichesFactures={new Map([["F-9", "fiche-9"]])}
      />,
    );
    expect(container.querySelector('a[href="/fr/x/qualiopi/facturation/fiche-9"]')).not.toBeNull();
  });
});
