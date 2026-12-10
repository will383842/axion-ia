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
import { Feuille } from "../blocs/Feuille";
import { TEXTES_ENTREPRISES } from "../textes-v10/entreprises";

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
  fireEvent.submit(container.querySelector("form")!);
  await waitFor(() => expect(h.refresh).toHaveBeenCalledTimes(1));
  // Le composant n'est pas démonté par le refresh : la confirmation est toujours rendue.
  expect(await screen.findAllByText(/./, { selector: "[aria-live='polite'] p" })).not.toHaveLength(
    0,
  );
  expect(container.querySelector("form")).toBeNull();
  expect(container.querySelector("[aria-live='polite']")).not.toBeNull();
});
