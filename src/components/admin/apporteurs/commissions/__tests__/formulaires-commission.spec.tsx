// Lot 6 (refonte console apporteurs) — chaque bouton de la page des commissions déclenche la bonne
// action serveur, avec les bons champs. Les actions sont mockées : on ne vérifie ici que le câblage
// interface → serveur (le calcul reste celui du serveur, inchangé).

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  ajuster: vi.fn(async (_fd: FormData) => undefined),
  annulerRealisation: vi.fn(async (_fd: FormData) => undefined),
  classer: vi.fn(async (_fd: FormData) => undefined),
  nonCommissionne: vi.fn(async (_fd: FormData) => undefined),
  lever: vi.fn(async (_fd: FormData) => undefined),
  horsGrille: vi.fn(async (_fd: FormData) => undefined),
  realisee: vi.fn(async (_fd: FormData) => undefined),
  suspendre: vi.fn(async (_fd: FormData) => undefined),
  qualifier: vi.fn(async (_p: unknown, _fd: FormData) => ({ etat: "ok", message: "Qualifiée." })),
  verser: vi.fn(async (_p: unknown, _fd: FormData) => ({ etat: "ok", message: "Versé." })),
  attribuer: vi.fn(async (_p: unknown, _fd: FormData) => ({ etat: "ok", message: "Attribuée." })),
}));

vi.mock("@/features/apporteurs-reseau/actions-commissions", () => ({
  ajusterCommissionAction: m.ajuster,
  annulerRealisationAction: m.annulerRealisation,
  classerActiviteAction: m.classer,
  constaterNonCommissionneAction: m.nonCommissionne,
  leverSuspensionAction: m.lever,
  marquerHorsGrilleAction: m.horsGrille,
  marquerRealiseeAction: m.realisee,
  suspendreCommissionAction: m.suspendre,
  qualifierCommissionAction: m.qualifier,
  marquerVerseAction: m.verser,
}));
vi.mock("@/features/apporteurs-reseau/actions-etablissement", () => ({
  deciderAttributionAction: m.attribuer,
}));

import { CommandeAAttribuer } from "@/components/admin/apporteurs/CommandeAAttribuer";
import {
  AjusterForm,
  AnnulerRealisationForm,
  AutresDecisions,
  ClasserForm,
  HorsGrilleForm,
  LeverSuspensionForm,
  NonCommissionneForm,
  RealiserForm,
  SuspendreForm,
} from "../DecisionsCommission";
import { QualifierForm, VerserForm } from "../FormulairesCommission";

const ID = "11111111-1111-4111-8111-111111111111";

function champs(fd: FormData): Record<string, string> {
  return Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
}
function envoyer(el: HTMLElement) {
  const form = el.closest("form");
  if (!form) throw new Error("pas de formulaire");
  fireEvent.submit(form);
}

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("décisions d'une commission (server components, action directe)", () => {
  it("Marquer la prestation réalisée : la date par défaut est le jour donné, plafonnée à ce jour", async () => {
    render(<RealiserForm id={ID} jour="2026-12-04" principal />);
    const date = screen.getByLabelText("Réalisée le") as HTMLInputElement;
    expect(date.defaultValue).toBe("2026-12-04");
    expect(date.max).toBe("2026-12-04");
    envoyer(screen.getByRole("button", { name: "Marquer la prestation réalisée" }));
    await waitFor(() => expect(m.realisee).toHaveBeenCalledTimes(1));
    expect(champs(m.realisee.mock.calls[0]![0])).toEqual({ id: ID, realiseeLe: "2026-12-04" });
  });

  it("le bouton « Marquer la prestation réalisée » n'est plein que s'il est l'action principale", () => {
    const { rerender } = render(<RealiserForm id={ID} jour="2026-12-04" principal />);
    const bouton = () => screen.getByRole("button", { name: /Marquer la prestation/ });
    expect(bouton().className).toBe("admin-button");
    rerender(<RealiserForm id={ID} jour="2026-12-04" principal={false} />);
    expect(bouton().className).toBe("admin-button-secondary");
  });

  it("Annuler la réalisation envoie l'id et le motif", async () => {
    render(<AnnulerRealisationForm id={ID} />);
    fireEvent.change(screen.getByLabelText("Motif de l'annulation"), {
      target: { value: "Saisie par erreur" },
    });
    envoyer(screen.getByRole("button", { name: "Annuler la réalisation" }));
    await waitFor(() => expect(m.annulerRealisation).toHaveBeenCalledTimes(1));
    expect(champs(m.annulerRealisation.mock.calls[0]![0])).toEqual({
      id: ID,
      motif: "Saisie par erreur",
    });
  });

  it("Lever la suspension envoie l'id", async () => {
    render(<LeverSuspensionForm id={ID} />);
    envoyer(screen.getByRole("button", { name: "Lever la suspension" }));
    await waitFor(() => expect(m.lever).toHaveBeenCalledTimes(1));
    expect(champs(m.lever.mock.calls[0]![0])).toEqual({ id: ID });
  });

  it("Suspendre la commission envoie l'id et la contestation", async () => {
    render(<SuspendreForm id={ID} />);
    fireEvent.change(screen.getByLabelText("Contestation du client"), {
      target: { value: "Courrier du 02/12" },
    });
    envoyer(screen.getByRole("button", { name: "Suspendre la commission" }));
    await waitFor(() => expect(m.suspendre).toHaveBeenCalledTimes(1));
    expect(champs(m.suspendre.mock.calls[0]![0])).toEqual({ id: ID, motif: "Courrier du 02/12" });
  });

  it("Réduire ou annuler (Enregistrer) envoie mode, prix, motif et confirmation", async () => {
    render(<AjusterForm id={ID} />);
    fireEvent.change(screen.getByLabelText("Prix HT net conservé en euros"), {
      target: { value: "1500" },
    });
    fireEvent.change(screen.getByLabelText("Motif"), { target: { value: "Remise accordée" } });
    fireEvent.click(screen.getByLabelText(/Je confirme/));
    envoyer(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(m.ajuster).toHaveBeenCalledTimes(1));
    expect(champs(m.ajuster.mock.calls[0]![0])).toEqual({
      id: ID,
      mode: "reduire",
      prix: "1500",
      motif: "Remise accordée",
      confirmer: "oui",
    });
  });

  it("Constater non commissionné envoie l'id, le motif et la confirmation", async () => {
    render(<NonCommissionneForm id={ID} />);
    fireEvent.change(screen.getByLabelText("Motif"), {
      target: { value: "Produit hors périmètre du contrat" },
    });
    fireEvent.click(screen.getByLabelText(/Je confirme/));
    envoyer(screen.getByRole("button", { name: "Constater non commissionné" }));
    await waitFor(() => expect(m.nonCommissionne).toHaveBeenCalledTimes(1));
    expect(champs(m.nonCommissionne.mock.calls[0]![0])).toEqual({
      id: ID,
      motif: "Produit hors périmètre du contrat",
      confirmer: "oui",
    });
  });

  it("Produit hors grille envoie l'id", async () => {
    render(<HorsGrilleForm id={ID} />);
    envoyer(screen.getByRole("button", { name: "Produit hors grille (A1.7)" }));
    await waitFor(() => expect(m.horsGrille).toHaveBeenCalledTimes(1));
    expect(champs(m.horsGrille.mock.calls[0]![0])).toEqual({ id: ID });
  });

  it("Classer envoie l'id et l'activité choisie", async () => {
    render(<ClasserForm id={ID} />);
    fireEvent.change(screen.getByLabelText(/Activité de la facture/), {
      target: { value: "audit" },
    });
    envoyer(screen.getByRole("button", { name: "Classer" }));
    await waitFor(() => expect(m.classer).toHaveBeenCalledTimes(1));
    expect(champs(m.classer.mock.calls[0]![0])).toEqual({ id: ID, activite: "audit" });
  });

  it("« Autres décisions » est un volet natif, fermé par défaut", () => {
    const { container } = render(
      <AutresDecisions>
        <p>contenu</p>
      </AutresDecisions>,
    );
    const d = container.querySelector("details")!;
    expect(d.open).toBe(false);
    expect(d.querySelector("summary")?.textContent).toBe("Autres décisions");
  });
});

describe("formulaires client de la page des commissions", () => {
  const PALIERS = [{ id: "p1", libelle: "Palier 1", detail: "100 € si 1 000 € HT" }];

  it("Qualifier envoie l'id, le palier et la quantité", async () => {
    render(<QualifierForm id={ID} paliers={PALIERS} />);
    fireEvent.change(screen.getByLabelText("Palier de formation"), { target: { value: "p1" } });
    fireEvent.change(screen.getByLabelText("Nombre de sessions du palier"), {
      target: { value: "2" },
    });
    envoyer(screen.getByRole("button", { name: "Qualifier" }));
    await waitFor(() => expect(m.qualifier).toHaveBeenCalledTimes(1));
    expect(champs(m.qualifier.mock.calls[0]![1])).toEqual({ id: ID, palier: "p1", quantite: "2" });
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Qualifiée.");
  });

  it("Virement fait envoie l'apporteur, le numéro, la confirmation et les 4 derniers caractères", async () => {
    render(
      <VerserForm
        apporteurId={ID}
        numero="AXI-APP-2026-0001"
        montant="500,00 €"
        fin4Exigee
        compteFin4="1234"
      />,
    );
    fireEvent.change(screen.getByLabelText(/Quatre derniers caractères/), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByLabelText(/Virement de 500,00 € fait/));
    envoyer(screen.getByRole("button", { name: "Virement fait" }));
    await waitFor(() => expect(m.verser).toHaveBeenCalledTimes(1));
    expect(champs(m.verser.mock.calls[0]![1])).toEqual({
      apporteurId: ID,
      numero: "AXI-APP-2026-0001",
      fin4: "1234",
      confirmer: "oui",
    });
  });

  it("Commande à attribuer : « Attribuer à … » envoie la facture, la présentation et le motif", async () => {
    render(
      <CommandeAAttribuer
        factureId="f-1"
        candidats={[{ presentationId: "pr-1", apporteur: "Alice Martin", perimetre: "Lyon" }]}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Motif pour les candidats écartés/), {
      target: { value: "Premier déclaré" },
    });
    envoyer(screen.getByRole("button", { name: /Attribuer à Alice Martin/ }));
    await waitFor(() => expect(m.attribuer).toHaveBeenCalledTimes(1));
    expect(champs(m.attribuer.mock.calls[0]![1])).toEqual({
      factureId: "f-1",
      presentationId: "pr-1",
      motif: "Premier déclaré",
    });
  });

  it("Commande à attribuer : « Aucun apporteur » envoie « aucune » et le motif", async () => {
    render(<CommandeAAttribuer factureId="f-1" candidats={[]} />);
    fireEvent.change(screen.getByLabelText(/Motif \(envoyé à l'apporteur\)/), {
      target: { value: "Aucune déclaration antérieure" },
    });
    envoyer(screen.getByRole("button", { name: "Aucun apporteur" }));
    await waitFor(() => expect(m.attribuer).toHaveBeenCalledTimes(1));
    expect(champs(m.attribuer.mock.calls[0]![1])).toEqual({
      factureId: "f-1",
      presentationId: "aucune",
      motif: "Aucune déclaration antérieure",
    });
  });
});
