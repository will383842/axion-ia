import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import EmailsLayout from "../layout";

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: "admin" } }) }));

describe("layout des e-mails à valider : pose la peau dossier", () => {
  it("enveloppe la page dans .admin-ton-dossier sans rien ajouter d'autre", async () => {
    const { container } = render(await EmailsLayout({ children: <p>contenu de la page</p> }));
    const racine = container.firstElementChild;
    expect(racine?.className).toBe("admin-ton-dossier");
    expect(racine?.textContent).toBe("contenu de la page");
    expect(container.children).toHaveLength(1);
  });
});
