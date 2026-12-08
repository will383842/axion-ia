// @vitest-environment jsdom
// Le dialogue de motif repart vide à chaque ouverture, sans dépendre d'une `key` de l'appelant.

import { describe, expect, it, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/admin-calendly/interdictions-actions", () => ({
  interdireAdresseAction: vi.fn(async () => ({ ok: false, error: "Refus du serveur." })),
}));

import { DialogueMotif } from "../DialogueMotif";
import { BoutonInterdireAdresse } from "../BoutonInterdireAdresse";

beforeEach(() => {
  cleanup();
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
});

function Hote(): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div>
      <button onClick={() => setOuvert(true)}>ouvrir</button>
      <DialogueMotif
        ouvert={ouvert}
        onFermer={() => setOuvert(false)}
        titre="Titre"
        description="Description"
        libelleMotif="Motif"
        confirmer="Confirmer"
        onValider={vi.fn(async () => null)}
      />
    </div>
  );
}

describe("DialogueMotif", () => {
  it("ouvrir, taper, annuler, rouvrir le même dialogue → champ vide, plus d'erreur", () => {
    render(<Hote />);
    fireEvent.click(screen.getByText("ouvrir"));
    fireEvent.change(screen.getByLabelText("Motif"), { target: { value: "ab" } });
    fireEvent.click(screen.getByText("Confirmer"));
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByText("Annuler"));
    fireEvent.click(screen.getByText("ouvrir"));
    expect((screen.getByLabelText("Motif") as HTMLTextAreaElement).value).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("l'aide est reliée au champ et demande de ne pas recopier d'adresse", () => {
    render(<Hote />);
    fireEvent.click(screen.getByText("ouvrir"));
    expect(screen.getByText("Ne recopiez pas d'adresse dans le motif.")).toBeTruthy();
    expect(screen.getByLabelText("Motif").getAttribute("aria-describedby")).toBe(
      "dialogue-motif-aide",
    );
  });
});

describe("BoutonInterdireAdresse", () => {
  it("rouvrir le dialogue après annulation → champ vide et plus d'alerte", async () => {
    render(<BoutonInterdireAdresse adresse="x@example.com" />);
    fireEvent.click(screen.getByText("Interdire cette adresse"));
    fireEvent.change(screen.getByLabelText("Motif (obligatoire)"), {
      target: { value: "motif valable" },
    });
    fireEvent.click(screen.getByText("Interdire"));
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByText("Annuler"));
    fireEvent.click(screen.getByText("Interdire cette adresse"));
    expect((screen.getByLabelText("Motif (obligatoire)") as HTMLTextAreaElement).value).toBe("");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
