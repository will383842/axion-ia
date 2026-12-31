/**
 * REFONTE-502 — FormationForm : le refus du slug s'affiche sous le champ et la
 * saisie est conservée.
 */

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const creer = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/formations", () => ({
  createFormationAction: (i: unknown) => creer(i),
  updateFormationAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/financements", () => ({ setMoyensFormationAction: vi.fn() }));

import { FormationForm } from "../FormationForm";

const offres = [
  { id: "o1", code: "J1", titreFr: "Journée", dureeHeuresMin: 1, dureeHeuresMax: 35 },
];
const champ = (re: RegExp) => screen.getByLabelText(re) as HTMLInputElement;

function remplir() {
  render(<FormationForm offres={offres} basePath="/x" />);
  fireEvent.change(champ(/Offre du catalogue/), { target: { value: "o1" } });
  fireEvent.change(champ(/^Titre/), { target: { value: "IA express" } });
  fireEvent.change(champ(/Durée/), { target: { value: "7" } });
}

const envoyer = () => fireEvent.submit(champ(/^Titre/).closest("form") as HTMLFormElement);

beforeEach(() => vi.clearAllMocks());

describe("FormationForm — création", () => {
  it("affiche le slug déjà pris sous le champ, saisie conservée", async () => {
    creer.mockResolvedValue({ error: "Ce slug est déjà utilisé.", champ: "slug" });
    remplir();
    envoyer();
    await waitFor(() => expect(champ(/Slug/).getAttribute("aria-invalid")).toBe("true"));
    expect(screen.getByRole("alert").id).toBe("ff-slug-erreur");
    expect(champ(/^Titre/).value).toBe("IA express");
    expect(champ(/Slug/).value).toBe("ia-express");
  });

  it("refuse un slug mal écrit sans appeler le serveur", async () => {
    remplir();
    fireEvent.change(champ(/Slug/), { target: { value: "Mauvais Slug !" } });
    envoyer();
    expect(screen.getByRole("alert").textContent).toMatch(/minuscules/);
    expect(creer).not.toHaveBeenCalled();
  });
});

describe("FormationForm — modification", () => {
  it("dit que le titre est obligatoire quand il est vidé", () => {
    render(
      <FormationForm
        id="f1"
        initial={{
          titre: "IA express",
          methodesPedagogiques: null,
          moyensTechniques: "",
          seuilReussitePct: null,
          ratioPratiquePct: null,
          accessibleHandicap: false,
          niveau: "tous_niveaux",
          prerequis: "",
          secteurCible: "",
          outilsClient: "",
          objectifsTexte: "",
        }}
      />,
    );
    fireEvent.change(champ(/^Titre/), { target: { value: "  " } });
    fireEvent.submit(champ(/^Titre/).closest("form") as HTMLFormElement);
    expect(screen.getByRole("alert").textContent).toBe("Le titre est obligatoire.");
  });
});
