// @vitest-environment jsdom
// ALLUMAGE-2 : formulaire court de /contact — rappel => téléphone obligatoire, focus du résumé à chaque envoi
// invalide, nom limité à 80 caractères, refus serveur rattaché au champ fautif.
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { envoyer } = vi.hoisted(() => ({ envoyer: vi.fn() }));
vi.mock("@/features/unified-contact/actions", () => ({ submitUnifiedContactAction: envoyer }));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: null, widget: null, reset: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { FormulaireContactCourt } from "../FormulaireContactCourt";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const champ = (id: string, valeur: string) =>
  fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value: valeur } });
function remplir() {
  champ("f-nom", "Camille Dupont");
  champ("f-mail", "camille@example.org");
  champ("f-msg", "Bonjour, nous voudrions comprendre comment l'IA peut aider.");
}
const envoyerFormulaire = () => fireEvent.submit(document.querySelector("form") as HTMLFormElement);

describe("FormulaireContactCourt — ALLUMAGE-2", () => {
  it("limite le nom à 80 caractères", () => {
    render(<FormulaireContactCourt />);
    expect(document.getElementById("f-nom")?.getAttribute("maxlength")).toBe("80");
  });

  it("rappel coché sans téléphone : erreur sur le champ, rien n'est envoyé", () => {
    render(<FormulaireContactCourt />);
    remplir();
    fireEvent.click(document.querySelector('input[name="rappel"]') as HTMLElement);
    envoyerFormulaire();
    expect(envoyer).not.toHaveBeenCalled();
    expect(document.getElementById("e-tel")?.textContent).toMatch(/téléphone pour être rappelé/);
    expect(document.getElementById("f-tel")?.getAttribute("aria-invalid")).toBe("true");
  });

  it("rappel coché avec téléphone : l'envoi part", async () => {
    envoyer.mockResolvedValue({ ok: true, submissionId: "abc" });
    render(<FormulaireContactCourt />);
    remplir();
    champ("f-tel", "06 12 34 56 78");
    fireEvent.click(document.querySelector('input[name="rappel"]') as HTMLElement);
    envoyerFormulaire();
    await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
  });

  it("redonne le focus au résumé à CHAQUE envoi invalide", () => {
    render(<FormulaireContactCourt />);
    const resume = document.getElementById("errsum") as HTMLElement;
    envoyerFormulaire();
    expect(document.activeElement).toBe(resume);
    (document.getElementById("f-nom") as HTMLElement).focus();
    expect(document.activeElement).not.toBe(resume);
    envoyerFormulaire();
    expect(document.activeElement).toBe(resume);
  });

  it("résumé d'erreurs : la virgule est collée au nom de champ qui précède", () => {
    render(<FormulaireContactCourt />);
    envoyerFormulaire();
    expect(document.getElementById("errsum")?.textContent).toBe(
      "3 champs à corriger : votre nom, votre e-mail, votre message.",
    );
    // Une marge à droite du lien se lit comme un espace avant la virgule.
    const css = readFileSync("public/refonte/pages/contact-recherche.css", "utf8");
    const regle = css.match(/\.cr-errsum a \{([^}]*)\}/)?.[1] ?? "";
    expect(regle).toContain("min-height: 44px");
    expect(regle).not.toMatch(/padding|margin/);
  });

  it("un refus serveur qui désigne le téléphone s'affiche sur ce champ", async () => {
    envoyer.mockResolvedValue({ ok: false, error: "Numéro trop court.", champ: "telephone" });
    render(<FormulaireContactCourt />);
    remplir();
    envoyerFormulaire();
    await waitFor(() =>
      expect(document.getElementById("e-tel")?.textContent).toContain("Numéro trop court."),
    );
    expect(document.getElementById("errsum")?.textContent).toContain("votre téléphone");
  });
});
