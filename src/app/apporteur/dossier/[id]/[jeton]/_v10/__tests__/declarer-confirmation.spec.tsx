// C5 et C10 : après l'envoi, et le nom de la marque, dans la feuille de déclaration.
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ declarer: vi.fn(async () => ({ ok: true })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../../actions-declaration", () => ({
  declarerEntrepriseAction: h.declarer,
  rechercherEntrepriseDeclarationAction: vi.fn(async () => ({ ok: false })),
}));

import { DeclarationEntreprise } from "../../DeclarationEntreprise";
import { TEXTES_ENTREPRISES } from "../textes-v10/entreprises";

afterEach(cleanup);

/** Remplit tous les champs obligatoires et envoie. */
async function declarer(container: HTMLElement) {
  const v: Record<string, string> = {
    siret: "73282932000074",
    denomination: "Atelier",
    adresseRue: "12 rue de l'Exemple",
    adresseCodePostal: "69001",
    adresseVille: "Lyon",
    personnePrenom: "Camille",
    personneNomFamille: "Exemplaire",
    personneFonction: "Gérance",
    personneEmail: "camille@exemple.invalid",
    dateContact: "2026-10-01",
  };
  for (const [nom, valeur] of Object.entries(v))
    fireEvent.change(container.querySelector(`input[name="${nom}"]`)!, {
      target: { value: valeur },
    });
  fireEvent.click(container.querySelector('input[name="prevenue"]')!);
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(container.textContent).toContain("Déclaration reçue"));
}

const feuille = () =>
  render(
    <DeclarationEntreprise
      id="i"
      jeton="j"
      lignesComment={[]}
      confirmation={TEXTES_ENTREPRISES.confirmationDeclaration}
    />,
  ).container;

describe("C5 : après l'envoi, dans le nouvel espace", () => {
  it("la suite est dite et « Voir mes entreprises » y mène", async () => {
    const c = feuille();
    await declarer(c);
    expect(c.textContent).toContain("Nous vérifions. La réponse s'affiche dans");
    const lien = c.querySelector('a[href="/apporteur/dossier/i/j/entreprises"]');
    expect(lien?.textContent).toBe("Voir mes entreprises");
  });
});

describe("C10 : « Axion-IA.com » n'est jamais coupé dans la déclaration", () => {
  it("la case et son rappel le gardent d'un seul tenant", () => {
    const c = feuille();
    const coupable = () =>
      [...c.querySelectorAll("span.whitespace-nowrap")].map((s) => s.textContent);
    expect(coupable()).toEqual(["Axion-IA.com"]);
    const caseV = c.querySelector("label[data-case-prevenue]")!;
    expect(caseV.textContent).toBe("Je l'ai prévenue qu'Axion-IA.com va lui écrire de ma part");
  });
});
