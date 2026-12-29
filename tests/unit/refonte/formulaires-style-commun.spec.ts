/**
 * REFONTE-409 : les formulaires publics gardent le style commun 2027. Titres de groupe des candidatures en police des
 * titres 2027 (le composant partagé pose `font-serif`), liens du formulaire de devis à 16 px.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (feuille: string): string =>
  readFileSync(join(__dirname, "../../../public/refonte/pages", feuille), "utf8");

describe("formulaires au style commun", () => {
  it("les titres de groupe des candidatures prennent la police des titres 2027", () => {
    expect(lire("candidature-formulaire.css")).toMatch(
      /\.p27 \.csp \.cfo-feuille legend,\s*\.p27 \.cpo \.cfo-feuille legend \{\s*font-family: var\(--font-sans\);/,
    );
  });

  it("« Choisir des fichiers » et « Ajouter des détails » font 16 px sur la demande de devis", () => {
    expect(lire("demande-devis.css")).toMatch(
      /label\[for="unified-pieces"\],\s*\.p27\[data-page="demande-devis"\] button\[aria-controls="unified-advanced"\] \{\s*font-size: 1rem;/,
    );
  });
});
