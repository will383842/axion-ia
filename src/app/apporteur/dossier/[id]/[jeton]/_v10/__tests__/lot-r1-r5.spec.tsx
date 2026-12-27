// Recette « parcours » et « appareils » du 27/12 : focus après un refus, confirmation gardée quand l'arbre change,
// retour à l'espace, légende des fiches d'appel.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ declarer: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("../../actions-declaration", () => ({
  declarerEntrepriseAction: (...a: unknown[]) => h.declarer(...a),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));

import { DeclarationEntreprise } from "../../DeclarationEntreprise";
import { Groupe } from "../../demandes/appel/champs-appel";
import { RetourEspace } from "../../RetourEspace";

const COMPLET: Record<string, string> = {
  siret: "73282932000074",
  denomination: "Boulangerie Martin",
  adresseRue: "12 rue des Fleurs",
  adresseCodePostal: "75001",
  adresseVille: "Paris",
  personnePrenom: "Claire",
  personneNomFamille: "Durand",
  personneFonction: "Gérante",
  personneEmail: "claire@exemple.fr",
  personneTelephone: "06 39 98 12 34",
  dateContact: "2026-10-01",
};

function envoyer(container: HTMLElement) {
  for (const [nom, valeur] of Object.entries(COMPLET))
    fireEvent.change(container.querySelector(`input[name="${nom}"]`)!, {
      target: { value: valeur },
    });
  const case_ = container.querySelector<HTMLInputElement>('input[name="prevenue"]')!;
  if (!case_.checked) fireEvent.click(case_);
  fireEvent.submit(container.querySelector("form")!);
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("déclaration", () => {
  it("refus du serveur : le focus va sur le message, à chaque refus", async () => {
    h.declarer.mockResolvedValue({ ok: false, message: "Refus d'essai" });
    const { container } = render(<DeclarationEntreprise id="a" jeton="j" lignesComment={[]} />);
    for (let i = 0; i < 2; i++) {
      (document.activeElement as HTMLElement).blur();
      envoyer(container);
      await waitFor(() => expect(document.activeElement?.textContent).toBe("Refus d'essai"));
      await waitFor(() =>
        expect(container.querySelector("button[type=submit]")).toHaveProperty("disabled", false),
      );
    }
  });

  it("R5 : le rafraîchissement rend un autre arbre, la confirmation reste ; elle part avec « autre »", async () => {
    h.declarer.mockResolvedValue({ ok: true });
    const forme = <DeclarationEntreprise id="b" jeton="j" lignesComment={[]} />;
    const { container, rerender } = render(<div>{forme}</div>);
    envoyer(container);
    await waitFor(() => expect(h.refresh).toHaveBeenCalledTimes(1));
    // L'espace a été éteint pendant la saisie : même composant, autre place dans l'arbre.
    rerender(<section>{forme}</section>);
    expect(container.querySelector("[aria-live='polite']")).not.toBeNull();
    expect(container.querySelector("form")).toBeNull();
    fireEvent.click(screen.getByRole("button"));
    rerender(<div>{forme}</div>);
    expect(container.querySelector("form")).not.toBeNull();
  });
});

it("R3 : le retour mène à l'accueil de l'espace", () => {
  const html = renderToStaticMarkup(<RetourEspace id="x" jeton="y" />);
  expect(html).toContain('href="/apporteur/dossier/x/y"');
  expect(html).toContain("Retour à mon espace");
});

it("fiche d'appel : la légende prend la largeur (iOS 16.4 à 18.1)", () => {
  const html = renderToStaticMarkup(<Groupe legende="Comment ?">x</Groupe>);
  expect(html).toMatch(/<legend class="[^"]*\bw-full\b/);
});
