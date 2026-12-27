// Recette « parcours » et « appareils » du 27/12 : focus après un refus, confirmation gardée quand l'arbre change,
// retour à l'espace, légende des fiches d'appel.
import { readFileSync } from "node:fs";
import { join } from "node:path";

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
import { FeuillePhoto } from "../photo/FeuillePhoto";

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

function envoyer(container: HTMLElement, autres: Record<string, string> = {}) {
  for (const [nom, valeur] of Object.entries({ ...COMPLET, ...autres }))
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
    // Elle est aussi ATTEINTE : la page est revenue en haut.
    expect(document.activeElement).toBe(container.querySelector("[aria-live='polite']"));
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
  // Safari 17 : dans un `fieldset` en grille, la légende d'une feuille qui s'ouvre a une largeur nulle.
  expect(html).not.toMatch(/<fieldset[^>]*class="[^"]*\bgrid\b/);
});

it("A3 : un champ faux est atteint, marqué et relié à son message", () => {
  const { container } = render(<DeclarationEntreprise id="c" jeton="j" lignesComment={[]} />);
  // Safari : la mise au point seule laisse le champ sous l'en-tête de la feuille.
  const defiler = vi.fn();
  Element.prototype.scrollIntoView = defiler;
  envoyer(container, { siret: "1" });
  const siret = container.querySelector<HTMLInputElement>('input[name="siret"]')!;
  expect(document.activeElement).toBe(siret);
  expect(defiler.mock.contexts).toContain(siret);
  expect(siret.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(siret.getAttribute("aria-describedby")!)?.textContent).toMatch(
    /SIRET/,
  );
  expect(h.declarer).not.toHaveBeenCalled();
});

it.each(["avenant", "avenant-appel", "avenant-page"])(
  "R3 : %s, « aucune mise à jour » porte le retour à l'espace",
  (page) => {
    const source = readFileSync(join(__dirname, "../..", page, "page.tsx"), "utf8");
    expect(source).toContain("<RetourEspace id={id} jeton={jeton} />");
  },
);

it("R2 : la feuille de la photo passe la légende de la carte à 18 px", () => {
  const html = renderToStaticMarkup(<FeuillePhoto id="x" jeton="y" aPhoto={false} />);
  expect(html).toContain("[data-legende-carte]]:text-[18px]");
});
