// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MSG_MOT_DE_PASSE_ACTUEL_INCORRECT } from "@/features/admin-auth/messages-identite";

const h = vi.hoisted(() => ({ creer: vi.fn() }));

vi.mock("@/features/admin-users/actions", () => ({ createAdminUserAction: h.creer }));

import { CreateUserForm } from "./CreateUserForm";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const champ = (nom: string | RegExp) => screen.getByLabelText<HTMLInputElement>(nom);

async function remplirEtEnvoyer() {
  fireEvent.change(champ("Nom complet"), { target: { value: "Nom Test" } });
  fireEvent.change(champ("Email"), { target: { value: "a@example.test" } });
  fireEvent.change(champ(/^Mot de passe initial/), { target: { value: "mot de passe nouveau" } });
  fireEvent.change(champ("Rôle"), { target: { value: "editor" } });
  fireEvent.change(champ("Votre mot de passe actuel"), { target: { value: "le mien" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Créer l'utilisateur" }));
  });
}

describe("CreateUserForm", () => {
  it("envoie deux mots de passe sous deux noms distincts", async () => {
    h.creer.mockResolvedValue({ ok: true, id: "nouveau" });
    render(<CreateUserForm />);
    await remplirEtEnvoyer();
    const envoye = h.creer.mock.calls[0]![1] as FormData;
    expect(envoye.getAll("password")).toEqual(["le mien"]);
    expect(envoye.get("newPassword")).toBe("mot de passe nouveau");
    expect(champ("Nom complet").value).toBe("");
  });

  it("après une erreur, la saisie reste et le champ fautif est relié au message", async () => {
    h.creer.mockResolvedValue({ ok: false, error: MSG_MOT_DE_PASSE_ACTUEL_INCORRECT });
    render(<CreateUserForm />);
    await remplirEtEnvoyer();
    expect(champ("Nom complet").value).toBe("Nom Test");
    expect(champ("Rôle").value).toBe("editor");
    const mien = champ("Votre mot de passe actuel");
    expect(mien.getAttribute("aria-invalid")).toBe("true");
    expect(mien.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
  });
});
