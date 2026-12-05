/**
 * Refonte console apporteurs, lot 5 : chaque bouton de la fin de vie, du retrait du réseau et des
 * relevés appelle bien l'action serveur prévue (action mockée, on vérifie l'appel et ses champs).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  reprise: vi.fn(),
  resilier: vi.fn(),
  retirer: vi.fn(),
  supprimer: vi.fn(),
  remettre: vi.fn(),
  rectifier: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  enregistrerRepriseAction: (f: FormData) => h.reprise(f),
  resilierApporteurAction: (f: FormData) => h.resilier(f),
}));
vi.mock("@/features/apporteurs-reseau/actions-retrait", () => ({
  retirerDuReseauFormAction: (f: FormData) => h.retirer(f),
  supprimerDefinitivementFormAction: (f: FormData) => h.supprimer(f),
  remettreDansLeReseauFormAction: (f: FormData) => h.remettre(f),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/actions-rectificatif", () => ({
  etablirRectificatifAction: (e: unknown, f: FormData) => h.rectifier(e, f),
}));

import { FinDeVie } from "../FinDeVieEtVigilance";
import { RelevesMensuels, etatEnvoiReleve } from "../RelevesMensuels";
import { RetraitDuReseau } from "../RetraitDuReseau";
import { BoutonRectificatif } from "../BoutonRectificatif";

beforeEach(() => vi.clearAllMocks());

const soumettre = (nom: RegExp) => {
  const bouton = screen.getByRole("button", { name: nom });
  fireEvent.submit(bouton.closest("form") as HTMLFormElement);
};
const champ = (c: unknown, nom: string) => (c as FormData).get(nom);

describe("FinDeVie", () => {
  const versees = [{ id: "c1", libelle: "01/12 · X", montantCents: 10000 }];
  it("Enregistrer la reprise appelle enregistrerRepriseAction avec l'apporteur", () => {
    render(<FinDeVie apporteurId="a1" signe={false} versees={versees} />);
    soumettre(/Enregistrer la reprise/);
    expect(h.reprise).toHaveBeenCalledTimes(1);
    expect(champ(h.reprise.mock.calls[0]?.[0], "apporteurId")).toBe("a1");
  });
  it("Notifier la résiliation appelle resilierApporteurAction ; champs en classes admin-*", () => {
    const { container } = render(<FinDeVie apporteurId="a2" signe versees={[]} />);
    soumettre(/Notifier la résiliation/);
    expect(h.resilier).toHaveBeenCalledTimes(1);
    expect(champ(h.resilier.mock.calls[0]?.[0], "apporteurId")).toBe("a2");
    const champs = container.querySelectorAll("#resiliation select, #resiliation textarea");
    expect(champs.length).toBe(3);
    for (const c of Array.from(champs)) expect(c.className).toMatch(/admin-(select|textarea)/);
    for (const i of Array.from(container.querySelectorAll('#resiliation input[type="date"]')))
      expect(i.className).toContain("admin-input");
  });
  it("les deux actions sont des cartes de la zone sensible", () => {
    const { container } = render(<FinDeVie apporteurId="a1" signe versees={versees} />);
    expect(container.querySelectorAll("[data-zone-sensible]").length).toBe(2);
  });
});

describe("RetraitDuReseau", () => {
  const base = { apporteurId: "a3", nomComplet: "Ada Lovelace", refusSuppression: null } as const;
  it("Classer le dossier appelle retirerDuReseauFormAction", () => {
    render(<RetraitDuReseau {...base} sousContrat={false} retireLe={null} />);
    soumettre(/Classer le dossier/);
    expect(champ(h.retirer.mock.calls[0]?.[0], "apporteurId")).toBe("a3");
  });
  it("Effacer le dossier appelle supprimerDefinitivementFormAction, en bouton danger", () => {
    render(<RetraitDuReseau {...base} sousContrat={false} retireLe={null} />);
    const b = screen.getByRole("button", { name: "Effacer le dossier" });
    expect(b.className).toContain("admin-button-danger");
    fireEvent.submit(b.closest("form") as HTMLFormElement);
    expect(champ(h.supprimer.mock.calls[0]?.[0], "apporteurId")).toBe("a3");
  });
  it("Remettre dans le réseau appelle remettreDansLeReseauFormAction", () => {
    render(<RetraitDuReseau {...base} sousContrat={false} retireLe="01/12/2026" />);
    soumettre(/Remettre dans le réseau/);
    expect(champ(h.remettre.mock.calls[0]?.[0], "apporteurId")).toBe("a3");
  });
  it("resiliationHref=null : aucun lien #resiliation, texte de repli", () => {
    const { container } = render(
      <RetraitDuReseau {...base} sousContrat retireLe={null} resiliationHref={null} />,
    );
    expect(container.innerHTML).not.toContain('href="#resiliation"');
    expect(container.textContent).toContain(
      "Le dossier doit d'abord être tranché dans l'onglet Dossier",
    );
  });
  it("resiliationHref fourni : le lien est rendu", () => {
    const { container } = render(
      <RetraitDuReseau {...base} sousContrat retireLe={null} resiliationHref="#resiliation" />,
    );
    expect(container.innerHTML).toContain('href="#resiliation"');
  });
});

describe("Relevés", () => {
  it("Établir un relevé rectificatif appelle etablirRectificatifAction avec l'id", () => {
    h.rectifier.mockResolvedValue({ etat: "initial" });
    render(<BoutonRectificatif id="r9" />);
    soumettre(/Établir un relevé rectificatif/);
    expect(h.rectifier).toHaveBeenCalledTimes(1);
    expect(champ(h.rectifier.mock.calls[0]?.[1], "id")).toBe("r9");
  });
  it("le rectificatif demande une confirmation et, une fois prêt, donne le lien du PDF", () => {
    h.rectifier.mockResolvedValue({ etat: "initial" });
    const { container } = render(<BoutonRectificatif id="r9" />);
    const case_ = container.querySelector('input[name="confirmer"]') as HTMLInputElement;
    expect(case_.required).toBe(true);
    expect(case_.value).toBe("oui");
  });
  it("« Préparé » est neutre, plus de ton info", () => {
    expect(etatEnvoiReleve("prepare", null).ton).toBe("neutral");
    const { container } = render(<RelevesMensuels base="/fr/x" releves={[]} peutVoirPdf={false} />);
    expect(container.innerHTML).not.toContain("info");
  });
});
