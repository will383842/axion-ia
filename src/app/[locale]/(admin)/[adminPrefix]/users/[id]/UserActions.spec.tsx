// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  MSG_CODE_REFUSE,
  MSG_MOT_DE_PASSE_ACTUEL_INCORRECT,
} from "@/features/admin-auth/messages-identite";

const h = vi.hoisted(() => ({ maj: vi.fn() }));

vi.mock("@/features/admin-users/actions", () => ({
  updateAdminUserAction: h.maj,
  reset2FACrossUserAction: vi.fn(),
  resetPasswordCrossUserAction: vi.fn(),
}));

import { UserActions } from "./UserActions";

const props = {
  userId: "00000000-0000-4000-8000-000000000002",
  userName: "Nom Test",
  currentRole: "editor",
  currentStatus: "active",
  twoFactorEnabled: false,
  isSuperAdmin: true,
  cibleSuperAdmin: false,
  dernierSuperAdmin: false,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const menu = (nom: RegExp) => screen.getByRole<HTMLSelectElement>("combobox", { name: nom });
const champMotDePasse = () => screen.queryByLabelText("Votre mot de passe actuel");
const envoyer = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Mettre à jour" }));
  });

describe.each([
  ["Rôle", /^Rôle/, "admin", { currentRole: "admin" }],
  ["Statut", /^Statut/, "suspended", { currentStatus: "suspended" }],
] as const)("menu %s", (_nom, nom, valeur, recu) => {
  it("changer la valeur affiche les champs d'identité", () => {
    render(<UserActions {...props} />);
    expect(champMotDePasse()).toBeNull();
    fireEvent.change(menu(nom), { target: { value: valeur } });
    expect(champMotDePasse()).not.toBeNull();
  });

  it("après une réussite, le menu montre la nouvelle valeur", async () => {
    h.maj.mockResolvedValue({ ok: true });
    const vue = render(<UserActions {...props} />);
    fireEvent.change(menu(nom), { target: { value: valeur } });
    fireEvent.change(champMotDePasse()!, { target: { value: "mot de passe essai" } });
    await envoyer();
    // La page renvoie alors le compte à jour.
    vue.rerender(<UserActions {...props} {...recu} />);
    expect(menu(nom).value).toBe(valeur);
    expect(champMotDePasse()).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Mise à jour enregistrée.");
  });

  it("après une erreur, le choix et les champs restent, l'erreur est reliée", async () => {
    h.maj.mockResolvedValue({ ok: false, error: MSG_MOT_DE_PASSE_ACTUEL_INCORRECT });
    render(<UserActions {...props} />);
    fireEvent.change(menu(nom), { target: { value: valeur } });
    fireEvent.change(champMotDePasse()!, { target: { value: "faux" } });
    await envoyer();
    expect(h.maj).toHaveBeenCalledTimes(1);
    expect(menu(nom).value).toBe(valeur);
    const champ = champMotDePasse()!;
    expect(champ.getAttribute("aria-invalid")).toBe("true");
    expect(champ.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
  });
});

it("code refusé : seul le champ code est marqué", async () => {
  h.maj.mockResolvedValue({ ok: false, error: MSG_CODE_REFUSE });
  render(<UserActions {...props} />);
  fireEvent.change(menu(/^Statut/), { target: { value: "suspended" } });
  fireEvent.change(champMotDePasse()!, { target: { value: "mot de passe essai" } });
  await envoyer();
  const code = screen.getByLabelText(/^Votre code/);
  expect(code.getAttribute("aria-invalid")).toBe("true");
  expect(code.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
  expect(champMotDePasse()!.hasAttribute("aria-invalid")).toBe(false);
});
