// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { PieceSignaturePanel } from "../PieceSignaturePanel";

afterEach(cleanup);

function afficher(pieceType: string) {
  render(
    <PieceSignaturePanel
      documentGenereId="d1"
      numero="AXI-1"
      pieceType={pieceType}
      pieceLibelle={pieceType}
      parties={["client", "axionia"]}
      signatures={[
        {
          id: "s1",
          partie: "axionia",
          signataireNom: "Signataire Essai",
          signataireQualite: null,
          signeAtLisible: "1 janvier",
          empreinte: "abc",
          methode: "trace",
        },
      ]}
      mentionOrganisme={null}
      emettreAction={vi.fn()}
      contresignerAction={vi.fn()}
      envoyerParEmailAction={vi.fn()}
      revoquerLiensAction={vi.fn()}
    />,
  );
}

describe("panneau de signature : libellé de notre partie", () => {
  it("devis : « Axion-IA.com »", () => {
    afficher("devis");
    expect(screen.getByText("Axion-IA.com")).toBeTruthy();
    expect(screen.queryByText("Organisme de formation")).toBeNull();
  });

  it("convention : « Organisme de formation »", () => {
    afficher("convention_formation");
    expect(screen.getByText("Organisme de formation")).toBeTruthy();
  });
});
