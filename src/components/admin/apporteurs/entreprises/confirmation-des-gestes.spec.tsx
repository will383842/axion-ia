// La confirmation d'un geste de la console (attribution, extension, prise en charge, annulation, présentation)
// part dans la zone de la page : visible, avec le focus, et elle ne disparaît pas quand la liste est rafraîchie.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const action = vi.fn();
  return { action, apercu: vi.fn(), rendre: (...a: unknown[]) => action(...a) };
});

vi.mock("@/features/apporteurs-reseau/actions-presentations", () => ({
  confirmerPresentationAction: h.rendre,
  dementirPresentationAction: h.rendre,
  constaterManquementAction: h.rendre,
  noterPresentationAction: h.rendre,
  rendreDisponibleAction: h.rendre,
}));
vi.mock("@/features/apporteurs-reseau/actions-attribution", () => ({
  confirmerAttributionMaintenantAction: h.rendre,
}));
vi.mock("@/features/apporteurs-reseau/actions-etablissement", () => ({
  apercuExtensionAction: (...a: unknown[]) => h.apercu(...a),
  etendreALEntrepriseAction: h.rendre,
}));
vi.mock("@/features/apporteurs-reseau/actions-prise-en-charge-societe", () => ({
  prendreEnChargeAction: h.rendre,
}));
vi.mock("@/features/apporteurs-reseau/actions-annulations", () => ({
  qualifierAnnulationAction: h.rendre,
  lierReportAction: h.rendre,
}));

import { ActionsPresentation } from "./ActionsPresentation";
import { QualifierAnnulation } from "./AnnulationRendezVous";
import { FournisseurConfirmation, ZoneConfirmation } from "./ConfirmationReponse";
import { ConfirmerAttribution } from "./ConfirmerAttribution";
import { EtendreALEntreprise } from "./EtendreALEntreprise";
import { PriseEnChargeSociete } from "./PriseEnChargeSociete";

beforeEach(() => {
  vi.clearAllMocks();
  h.action.mockResolvedValue({ etat: "ok", message: "C'est fait." });
});
afterEach(cleanup);

/** La page : la zone de confirmation, puis une carte que le rafraîchissement retire dès que l'action a répondu. */
function Page({ children }: { children: React.ReactNode }) {
  const [carte, setCarte] = useState(true);
  return (
    <FournisseurConfirmation onglet="a_traiter">
      <ZoneConfirmation />
      {carte ? <article>{children}</article> : null}
      <button type="button" onClick={() => setCarte(false)}>
        rafraichir
      </button>
    </FournisseurConfirmation>
  );
}

async function verifier() {
  await waitFor(() => expect(h.action).toHaveBeenCalledTimes(1));
  const zone = await screen.findByText("C'est fait.");
  expect(zone.getAttribute("role")).toBe("status");
  await waitFor(() => expect(document.activeElement).toBe(zone));
  // La carte retirée par le rafraîchissement n'emporte pas le message.
  fireEvent.click(screen.getByRole("button", { name: "rafraichir" }));
  expect(screen.queryByRole("article")).toBeNull();
  expect(screen.getByText("C'est fait.")).toBeTruthy();
  // Un seul exemplaire à l'écran : pas de doublon dans la carte.
  expect(screen.getAllByText("C'est fait.")).toHaveLength(1);
}

describe("confirmation des gestes de la console", () => {
  it("ConfirmerAttribution", async () => {
    render(
      <Page>
        <ConfirmerAttribution id="p1" />
      </Page>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'attribution maintenant" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, confirmer" }));
    await verifier();
  });

  it("EtendreALEntreprise", async () => {
    h.apercu.mockResolvedValue({ ok: true, exclusions: [] });
    render(
      <Page>
        <EtendreALEntreprise id="p1" />
      </Page>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Étendre à toute l'entreprise" }));
    fireEvent.click(await screen.findByRole("button", { name: "Oui, étendre" }));
    await verifier();
  });

  it("PriseEnChargeSociete", async () => {
    render(
      <Page>
        <PriseEnChargeSociete />
      </Page>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Prise en charge par Axion-IA.com" }));
    fireEvent.change(screen.getByLabelText(/SIREN/), { target: { value: "123456789" } });
    fireEvent.click(screen.getByRole("button", { name: "Oui, prendre en charge" }));
    await verifier();
  });

  it("QualifierAnnulation", async () => {
    render(
      <Page>
        <QualifierAnnulation id="p1" />
      </Page>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Annulé par Axion-IA.com" }));
    await verifier();
  });

  it("ActionsPresentation (note)", async () => {
    render(
      <Page>
        <ActionsPresentation
          id="p1"
          peutConfirmer={false}
          peutDementir={false}
          note={null}
          aujourdhui="2026-12-08"
        />
      </Page>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await verifier();
  });

  it("hors page à zone de confirmation : le message reste à l'endroit du clic (comportement d'avant)", async () => {
    render(<ConfirmerAttribution id="p1" />);
    fireEvent.click(screen.getByRole("button", { name: "Confirmer l'attribution maintenant" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, confirmer" }));
    expect(await screen.findByText("C'est fait.")).toBeTruthy();
  });
});
