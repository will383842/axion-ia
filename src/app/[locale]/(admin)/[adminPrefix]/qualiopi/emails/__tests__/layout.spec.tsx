import { describe, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import EmailsLayout from "../layout";
import { EmailOutboxItem } from "@/components/admin/qualiopi/EmailOutboxItem";

const h = vi.hoisted(() => ({ role: "admin" as string | null }));
vi.mock("@/auth", () => ({
  auth: async () => (h.role === null ? null : { user: { id: "u-1", role: h.role } }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const carte = (
  <EmailOutboxItem
    id="e1"
    template="facture-envoi"
    destinataire="a@example.invalid"
    sujet="S"
    clientNom={null}
    creeLe="12/11/2026"
    apercu={[]}
    nbPiecesJointes={1}
    accepteMessagePersonnalise={false}
    approuverAction={async () => ({ data: { id: "e1", envoye: true } })}
    refuserAction={async () => ({ data: { id: "e1" } })}
    apercuAction={async () => ({ error: "x" })}
  />
);

describe("layout des e-mails à valider : pose la peau dossier", () => {
  it("enveloppe la page dans .admin-ton-dossier sans rien ajouter d'autre", async () => {
    h.role = "admin";
    const { container } = render(await EmailsLayout({ children: <p>contenu de la page</p> }));
    const racine = container.firstElementChild;
    expect(racine?.className).toBe("admin-ton-dossier");
    expect(racine?.textContent).toBe("contenu de la page");
    expect(container.children).toHaveLength(1);
  });

  it.each(["editor", "secretaire", null, "admin"])(
    "rôle %s : la carte d'une facture suit le droit",
    async (role) => {
      h.role = role;
      cleanup();
      render(await EmailsLayout({ children: carte }));
      const refuser = screen.getByRole("button", { name: "Refuser" }) as HTMLButtonElement;
      expect(refuser.disabled).toBe(role !== "admin");
    },
  );
});
