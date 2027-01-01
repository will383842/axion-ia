/**
 * REFONTE-535 — le dossier du formateur à la charte : barre des étapes (seule l'étape
 * affichée porte une ancre), phrase de l'étape 1 selon ce qui est rempli, aucun délai à
 * l'étape 4, nom « Axion-IA.com ».
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions", () => ({}));

import { DossierFormateur, type DossierPublic } from "./DossierFormateur";
import { ETAPES, TEXTES } from "./textes";

const DOSSIER: DossierPublic = {
  id: "00000000-0000-4000-8000-000000000001",
  jeton: "jeton",
  prenom: "Camille",
  nom: "Exemple",
  email: "camille@exemple.example",
  telephone: null,
  codePostalPro: "69003",
  adressePro: null,
  siret: null,
  siretEnregistre: false,
  nda: null,
  regimeTva: null,
  ibanSaisi: false,
  ibanFige: false,
  codeUrssafSaisi: false,
  pieces: [],
  piecesDemandees: [],
};

afterEach(cleanup);

describe("dossier formateur à la charte", () => {
  it("la barre montre le logo et les 4 étapes ; seule l'étape affichée est une ancre", () => {
    render(<DossierFormateur dossier={DOSSIER} etapeInitiale={2} />);
    expect(screen.getByRole("img", { name: "Axion-IA.com" })).toBeInTheDocument();
    const barre = screen.getByRole("navigation", { name: TEXTES.etapesDuDossier });
    expect(within(barre).getAllByRole("listitem")).toHaveLength(ETAPES.length);
    const ancre = within(barre).getByRole("link");
    expect(ancre).toHaveAttribute("href", "#etape-titre");
    expect(ancre).toHaveAttribute("aria-current", "step");
    expect(ancre).toHaveTextContent(ETAPES[1]);
    expect(document.getElementById("etape-titre")).toHaveTextContent(ETAPES[1]);
  });

  it("étape 1 : « Tout est déjà rempli » seulement quand le code postal est là", () => {
    render(<DossierFormateur dossier={DOSSIER} etapeInitiale={1} />);
    expect(screen.getByText(TEXTES.prerempli)).toBeInTheDocument();
    expect(screen.queryByText(TEXTES.aCompleter)).toBeNull();
    cleanup();
    render(<DossierFormateur dossier={{ ...DOSSIER, codePostalPro: null }} etapeInitiale={1} />);
    expect(screen.getByText(TEXTES.aCompleter)).toBeInTheDocument();
    expect(screen.queryByText(TEXTES.prerempli)).toBeNull();
  });

  it("étape 4 sans contrat : aucun délai annoncé", () => {
    render(<DossierFormateur dossier={DOSSIER} etapeInitiale={4} />);
    expect(screen.getByText("Votre contrat vous sera proposé ici.")).toBeInTheDocument();
  });
});
