/** Inter-entreprises : le formulaire de facture de session cède la place à la marche à suivre. */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/qualiopi/financements", () => ({
  genererFactureFormationAction: vi.fn(),
  genererFacturePdfAction: vi.fn(),
}));

import { GenererFactureButton } from "../GenererFactureButton";

describe("GenererFactureButton", () => {
  it("🔴 inter : pas de bouton, le renvoi vers la facture par participant", () => {
    render(<GenererFactureButton sessionId="s" interEntreprises />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/elle se facture par participant/)).toBeTruthy();
  });

  it("intra : le formulaire, comme avant", () => {
    render(<GenererFactureButton sessionId="s" />);
    expect(screen.getByRole("button", { name: "Générer la facture de formation" })).toBeTruthy();
  });
});
