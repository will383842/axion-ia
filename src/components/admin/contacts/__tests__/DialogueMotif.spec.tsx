// @vitest-environment jsdom
// Le dialogue de motif repart vide à chaque ouverture ; l'aide interdit de recopier une adresse.

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { DialogueMotif } from "../DialogueMotif";

function Hote(): React.ReactElement {
  const [cible, setCible] = useState<string | null>(null);
  return (
    <div>
      <button onClick={() => setCible("A")}>ouvrir A</button>
      <button onClick={() => setCible("B")}>ouvrir B</button>
      <DialogueMotif
        key={cible ?? "aucun"}
        ouvert={cible !== null}
        onFermer={() => setCible(null)}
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
  it("ouvrir A, taper, annuler, ouvrir B → champ vide", () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    render(<Hote />);
    fireEvent.click(screen.getByText("ouvrir A"));
    const champ = screen.getByLabelText("Motif") as HTMLTextAreaElement;
    fireEvent.change(champ, { target: { value: "texte tapé" } });
    expect(champ.value).toBe("texte tapé");
    fireEvent.click(screen.getByText("Annuler"));
    fireEvent.click(screen.getByText("ouvrir B"));
    expect((screen.getByLabelText("Motif") as HTMLTextAreaElement).value).toBe("");
  });

  it("l'aide demande de ne pas recopier d'adresse", () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    render(<Hote />);
    fireEvent.click(screen.getByText("ouvrir A"));
    expect(screen.getByText("Ne recopiez pas d'adresse dans le motif.")).toBeTruthy();
  });
});
