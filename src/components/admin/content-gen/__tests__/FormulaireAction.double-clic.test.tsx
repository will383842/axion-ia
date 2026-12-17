// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FormulaireAction } from "../FormulaireAction";

describe("FormulaireAction : double envoi", () => {
  it("deux soumissions rapprochées n'appellent l'action qu'une fois", async () => {
    let fin: () => void = () => {};
    const action = vi.fn(() => new Promise<void>((r) => (fin = r)));
    render(
      <FormulaireAction action={action}>
        <button type="submit">Activer</button>
      </FormulaireAction>,
    );
    const form = screen.getByRole("button", { name: "Activer" }).closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(action).toHaveBeenCalledTimes(1);
    fin();
    await waitFor(() => expect(form.getAttribute("aria-busy")).toBe("false"));
  });
});
