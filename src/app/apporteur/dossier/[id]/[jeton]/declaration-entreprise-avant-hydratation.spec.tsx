// Recette lot 5, D-02 : « Déclaration reçue » n'apparaissait pas toujours après la première déclaration.
// Cause prouvée : avant l'hydratation (page froide, réseau lent), le bouton d'envoi existe déjà dans le HTML
// du serveur ; le formulaire n'a ni `action` ni `method`, donc un clic à ce moment-là fait une navigation
// native GET vers la même page, avec toute la saisie (e-mail, téléphone de la personne) dans l'adresse, et
// sans appel à l'action serveur. Le bouton ne s'active donc qu'une fois le JavaScript du formulaire prêt.
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions-declaration", () => ({
  declarerEntrepriseAction: vi.fn(),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));

import { DeclarationEntreprise } from "./DeclarationEntreprise";
import { TEXTES_DECLARATION as T } from "./textes-declaration";

afterEach(cleanup);

describe("DeclarationEntreprise avant et après l'hydratation", () => {
  it("dans le HTML du serveur (avant hydratation), le bouton d'envoi est inactif", () => {
    const html = renderToStaticMarkup(
      <DeclarationEntreprise id="i" jeton="j" lignesComment={["a"]} />,
    );
    expect(html).toMatch(/<button type="submit"[^>]*\sdisabled(=""|\s|>)/);
  });

  it("une fois le formulaire prêt, le bouton est actif", async () => {
    render(<DeclarationEntreprise id="i" jeton="j" lignesComment={["a"]} />);
    const bouton = await screen.findByRole("button", { name: T.envoyer });
    expect((bouton as HTMLButtonElement).disabled).toBe(false);
  });
});
