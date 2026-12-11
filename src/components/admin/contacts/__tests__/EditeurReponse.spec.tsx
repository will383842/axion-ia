import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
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
});
