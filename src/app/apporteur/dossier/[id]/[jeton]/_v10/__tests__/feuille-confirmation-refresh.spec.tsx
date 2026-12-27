// La confirmation de la déclaration reste visible après router.refresh(), feuille fermée.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ declarer: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("../../actions-declaration", () => ({
  declarerEntrepriseAction: (...a: unknown[]) => h.declarer(...a),
  rechercherEntrepriseDeclarationAction: vi.fn(),
}));

import { DeclarationEntreprise } from "../../DeclarationEntreprise";
import { Feuille } from "../../_communs/Feuille";
import { TEXTES_ENTREPRISES } from "../textes-v10/entreprises";

// Le formulaire de 34 refuse désormais l'envoi sans les champs obligatoires (prénom, nom, SIRET, adresse,
// poste, ligne directe) : le test le remplit comme l'apporteur.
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

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

it("après l'envoi, router.refresh() est appelé, la feuille est fermée et la confirmation reste dans la page", async () => {
  h.declarer.mockResolvedValue({ ok: true });
  const { container } = render(
    <Feuille titre={TEXTES_ENTREPRISES.feuilleTitre} ouverture={TEXTES_ENTREPRISES.declarer}>
      <DeclarationEntreprise id="i" jeton="j" lignesComment={[]} />
    </Feuille>,
  );
  const panneau = container.querySelector("[popover]") as HTMLElement;
  expect(panneau.hasAttribute("open")).toBe(false); // feuille fermée (jamais ouverte)
  for (const [nom, valeur] of Object.entries(COMPLET)) {
    const champ = container.querySelector(`input[name="${nom}"]`) as HTMLInputElement | null;
    if (champ) fireEvent.change(champ, { target: { value: valeur } });
  }
  // Case « j'ai prévenu la personne » (obligatoire depuis la PR 3551).
  fireEvent.click(container.querySelector('input[name="prevenue"]') as HTMLInputElement);
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(h.refresh).toHaveBeenCalledTimes(1));
  // Le composant n'est pas démonté par le refresh : la confirmation est toujours rendue.
  expect(await screen.findAllByText(/./, { selector: "[aria-live='polite'] p" })).not.toHaveLength(
    0,
  );
  expect(container.querySelector("form")).toBeNull();
  expect(container.querySelector("[aria-live='polite']")).not.toBeNull();
});
