// Un geste réussi retire souvent son propre formulaire (démenti noté, annulation qualifiée, rendez-vous écarté)
// dans le même rendu que sa réponse. La confirmation doit quand même se lire dans la zone de la page.
// Aujourd'hui elle est perdue (`it.fails`) : le correctif doit retirer les trois `.fails`.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ retirer: () => {} }));
const rendre = vi.hoisted(() => async () => {
  h.retirer();
  return { etat: "ok" as const, message: "C'est fait." };
});

vi.mock("@/features/apporteurs-reseau/actions-presentations", () => ({
  confirmerPresentationAction: rendre,
  dementirPresentationAction: rendre,
  constaterManquementAction: rendre,
  noterPresentationAction: rendre,
  rendreDisponibleAction: rendre,
  validerPropositionAction: rendre,
  ecarterPropositionAction: rendre,
  saisirRendezVousAction: rendre,
}));
vi.mock("@/features/apporteurs-reseau/actions-annulations", () => ({
  qualifierAnnulationAction: rendre,
  lierReportAction: rendre,
}));

import { ActionsPresentation } from "./ActionsPresentation";
import { QualifierAnnulation } from "./AnnulationRendezVous";
import { FournisseurConfirmation, ZoneConfirmation } from "./ConfirmationReponse";
import { ActionsProposition } from "./ValidationRendezVous";

afterEach(cleanup);

function Page({ children }: { children: React.ReactNode }) {
  const [carte, setCarte] = useState(true);
  useEffect(() => {
    h.retirer = () => setCarte(false);
  }, []);
  return (
    <FournisseurConfirmation onglet="a_traiter">
      <ZoneConfirmation />
      {carte ? <article>{children}</article> : null}
    </FournisseurConfirmation>
  );
}

async function envoyer(bouton: HTMLElement) {
  await act(async () => {
    fireEvent.submit(bouton.closest("form")!);
  });
  expect(screen.queryByRole("article")).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("C'est fait.");
}

describe("la confirmation d'un geste qui retire son formulaire", () => {
  it.fails("se lit après « Noter le démenti »", async () => {
    render(
      <Page>
        <ActionsPresentation
          id="p"
          peutConfirmer={false}
          peutDementir
          note={null}
          aujourdhui="2026-12-29"
        />
      </Page>,
    );
    await envoyer(screen.getByRole("button", { name: "Noter le démenti" }));
  });

  it.fails("se lit après avoir dit qui a annulé le rendez-vous", async () => {
    render(
      <Page>
        <QualifierAnnulation id="a" />
      </Page>,
    );
    await envoyer(screen.getByRole("button", { name: "Annulé par Axion-IA.com" }));
  });

  it.fails("se lit après avoir écarté un rendez-vous proposé", async () => {
    render(
      <Page>
        <ActionsProposition id="r" dateTenueConnue aujourdhuiLocal="2026-12-29T10:00" />
      </Page>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ce n'est pas lui" }));
    await envoyer(screen.getByRole("button", { name: "Oui, l'écarter" }));
  });
});
