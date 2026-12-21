// Page de contact d'un apporteur : la case « rappelé(e) » cochée est confirmée à l'écran de succès, sans délai promis.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/marketing/Cta", () => ({
  Cta: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import { EcranEnvoyeEcrireA } from "../EcranEnvoyeEcrireA";

const rendre = (rappelSouhaite?: boolean) =>
  renderToStaticMarkup(
    <EcranEnvoyeEcrireA
      prenom="Camille"
      accord="f"
      issue={null}
      depuisAppel="x"
      {...(rappelSouhaite === undefined ? {} : { rappelSouhaite })}
    />,
  ).replace(/&#x27;/g, "'");

describe("écran de succès « Écrire à »", () => {
  it("rappel coché : confirmé, sans délai ni heure", () => {
    const t = rendre(true);
    expect(t).toContain("Vous acceptez d'être rappelé(e) : c'est noté.");
    expect(t).not.toMatch(/\d+\s*(h|heure|minute|jour)|bientôt|rapidement|sous /i);
  });
  it("rappel non coché : rien de plus", () => {
    expect(rendre(false)).not.toContain("rappelé(e)");
    expect(rendre()).not.toContain("rappelé(e)");
  });
});
