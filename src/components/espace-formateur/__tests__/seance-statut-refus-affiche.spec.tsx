// @vitest-environment jsdom
/** Le refus d'un changement de statut s'affiche, et l'écran revient au statut enregistré. */
import type { ComponentProps } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ changer: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("@/server/actions/formateur/coaching.actions", () => ({
  updateSessionStatutAction: h.changer,
}));

import { SeanceEditor } from "../SeanceEditor";

const session = {
  id: "s1",
  statut: "planifiee",
  cartographie: null,
  optimisations: [],
  plan: null,
  comptesRendus: [],
  journaux: [],
} as ComponentProps<typeof SeanceEditor>["session"];

const liste = () => screen.getByLabelText("Statut de la séance") as HTMLSelectElement;
const choisir = (value: string) => fireEvent.change(liste(), { target: { value } });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("🔴 refus du serveur : message affiché, statut précédent rétabli", async () => {
  h.changer.mockResolvedValue({ ok: false, error: "Statut invalide." });
  render(<SeanceEditor session={session} />);
  choisir("reportee");

  expect((await screen.findByRole("alert")).textContent).toBe("Statut invalide.");
  expect(liste().value).toBe("planifiee");
  expect(h.refresh).not.toHaveBeenCalled();
});

it("accepté : le statut choisi reste, et un refus suivant revient à lui", async () => {
  h.changer.mockResolvedValueOnce({ ok: true });
  render(<SeanceEditor session={session} />);
  choisir("reportee");
  await waitFor(() => expect(h.refresh).toHaveBeenCalledOnce());
  expect(liste().value).toBe("reportee");
  expect(screen.queryByRole("alert")).toBeNull();

  h.changer.mockResolvedValueOnce({ ok: false, error: "Statut invalide." });
  await waitFor(() => expect(liste().disabled).toBe(false));
  choisir("annulee");
  await screen.findByRole("alert");
  expect(liste().value).toBe("reportee");
});
