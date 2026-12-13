import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import EditeurReponse from "../EditeurReponse";

afterEach(cleanup);

describe("EditeurReponse", () => {
  it("expose des boutons nommés en français, sans aucune syntaxe à connaître", async () => {
    render(<EditeurReponse id="e" contenuInitial={null} onChange={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Message" })).toBeTruthy());
    for (const nom of ["Gras", "Italique", "Lien", "Liste à puces", "Annuler"]) {
      expect(screen.getByRole("button", { name: nom })).toBeTruthy();
    }
    expect(screen.getByRole("toolbar").textContent?.toLowerCase()).not.toContain("markdown");
  });

  it("charge un document existant", async () => {
    render(
      <EditeurReponse
        id="e"
        contenuInitial={{
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Bonjour" }] }],
        }}
        onChange={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByText("Bonjour")).toBeTruthy());
  });

  it("le bouton actif garde sa classe de base et prend le gras (relecture PR 3580, N1)", async () => {
    render(<EditeurReponse id="e" contenuInitial={null} onChange={vi.fn()} />);
    const gras = await screen.findByRole("button", { name: "Gras" });
    await waitFor(() => expect((gras as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(gras);
    await waitFor(() => expect(gras.getAttribute("aria-pressed")).toBe("true"));
    expect(gras.className).toContain("admin-button-ghost font-semibold underline");
  });

  it("refuse un lien sans https:// et le dit en français (relecture PR 3580, N3)", async () => {
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("www.exemple.fr");
    render(<EditeurReponse id="e" contenuInitial={null} onChange={vi.fn()} />);
    const lien = await screen.findByRole("button", { name: "Lien" });
    await waitFor(() => expect((lien as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(lien);
    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toContain("https://");
    prompt.mockRestore();
  });
});
