/**
 * Mettre une fiche à la corbeille réussit parfois AVEC une consigne (échange Calendly prévu :
 * pensez à le décommander). Sans affichage, l'administrateur ne la lit jamais.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

const soft = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/admin-submissions/actions", () => ({ eraseSubmissionAction: vi.fn() }));
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  archiveSubmissionAction: vi.fn(),
  unarchiveSubmissionAction: vi.fn(),
  classerSansSuiteAction: vi.fn(),
  marquerPretASignerAction: vi.fn(),
  remettreATraiterAction: vi.fn(),
  marquerTraiteAction: vi.fn(),
  markNeedsAttentionAction: vi.fn(),
  softDeleteSubmissionAction: (...a: unknown[]) => soft(...a),
  restoreSubmissionAction: vi.fn(),
}));

import { SubmissionRowActions } from "../SubmissionRowActions";

const props = {
  id: "s1",
  archived: false,
  needsAttention: false,
  status: "new",
  deleted: false,
  sansSuite: false,
  apporteur: false,
  pretASigner: false,
  transmissionOuverte: false,
};

afterEach(cleanup);

describe("corbeille d'une ligne : l'avertissement se lit", () => {
  it("🔴 ok: true + avertissement → le texte est affiché", async () => {
    soft.mockResolvedValue({ ok: true, avertissement: "Échange Calendly prévu : décommandez-le." });
    render(<SubmissionRowActions {...props} />);
    fireEvent.click(screen.getByRole("menuitem", { name: "Supprimer", hidden: true }));
    await waitFor(() => expect(screen.getByText(/Échange Calendly prévu/)).toBeTruthy());
  });
  it("ok: true sans avertissement → rien d'affiché", async () => {
    soft.mockResolvedValue({ ok: true });
    render(<SubmissionRowActions {...props} />);
    fireEvent.click(screen.getByRole("menuitem", { name: "Supprimer", hidden: true }));
    await waitFor(() => expect(soft).toHaveBeenCalled());
    expect(screen.queryByText(/Calendly/)).toBeNull();
  });
});
