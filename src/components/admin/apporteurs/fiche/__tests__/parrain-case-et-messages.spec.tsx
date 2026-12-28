/** Parrain : l'attestation ne suit pas d'un nom à l'autre. Messages : une panne se dit. Données FICTIVES. */
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  rattacherParrainAction: vi.fn(),
  enregistrerNoteAction: vi.fn(),
}));

import { ParrainEtNote } from "../BlocsFiche";
import { MessagesRecus } from "../MessagesRecus";

describe("case d'antériorité du parrain", () => {
  it("cochée pour un parrain, elle est décochée si l'on en choisit un autre", async () => {
    const u = userEvent.setup();
    render(
      <ParrainEtNote
        apporteurId="a"
        parrainId={null}
        parrainsPossibles={[
          { id: "p1", nom: "Alpha Un" },
          { id: "p2", nom: "Beta Deux" },
        ]}
        note={null}
        contratSigne
      />,
    );
    await u.selectOptions(screen.getByRole("combobox"), "p1");
    await u.click(screen.getByRole("checkbox"));
    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(true);
    await u.selectOptions(screen.getByRole("combobox"), "p2");
    expect(screen.getByRole<HTMLInputElement>("checkbox").checked).toBe(false);
  });
});

describe("messages reçus", () => {
  it("lecture en panne : dit, jamais « aucun message »", () => {
    render(<MessagesRecus messages={[]} panne />);
    expect(screen.getByRole("alert").textContent).toContain("n'ont pas pu être lus");
    expect(screen.queryByText(/Aucun message reçu/)).toBeNull();
  });
});
