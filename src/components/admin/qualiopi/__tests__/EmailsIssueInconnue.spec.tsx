// S6-SORTIE — la liste et ses deux boutons : confirmation, action appelée, file muette.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lister: vi.fn(), action: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("@/server/email/trancher-issue-outbox", () => ({
  listerIssuesInconnues: () => h.lister(),
}));
vi.mock("@/server/actions/qualiopi/email-outbox-issue", () => ({
  trancherIssueOutboxAction: (...a: unknown[]) => h.action(...a),
}));

import { EmailsIssueInconnue } from "@/components/admin/qualiopi/EmailsIssueInconnue";

const LIGNE = {
  id: "l1",
  template: "devis-envoi",
  recipient: "client@exemple.test",
  sujet: "Votre devis",
  approuveAt: new Date("2026-12-24T10:00:00Z"),
};

async function rendre(fileInjoignable = false) {
  h.lister.mockResolvedValue({ lignes: [LIGNE], fileInjoignable });
  return render(<>{await EmailsIssueInconnue({ adminPrefix: "prefixe" })}</>);
}
const bouton = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

beforeEach(() => {
  vi.clearAllMocks();
  window.confirm = vi.fn(() => true);
  h.action.mockResolvedValue({ data: { devisBrouillonId: null } });
});

describe("E-mails d'issue inconnue", () => {
  it("rien à trancher : rien à l'écran", async () => {
    h.lister.mockResolvedValue({ lignes: [], fileInjoignable: false });
    await expect(EmailsIssueInconnue({ adminPrefix: "prefixe" })).resolves.toBeNull();
  });

  it("la confirmation dit où chercher ; refusée, aucune action", async () => {
    await rendre();
    window.confirm = vi.fn(() => false);
    fireEvent.click(bouton("Vérifié : parti"));
    expect(vi.mocked(window.confirm).mock.calls[0]![0]).toContain("Processed emails");
    expect(h.action).not.toHaveBeenCalled();
  });

  it("devis resté brouillon : le message et le lien de la fiche, sans rechargement", async () => {
    h.action.mockResolvedValue({ data: { devisBrouillonId: "d1" } });
    await rendre();
    fireEvent.click(bouton("Vérifié : parti"));
    const lien = await screen.findByRole("link", { name: "Ouvrir la fiche du devis" });
    expect(lien.getAttribute("href")).toBe("/fr/prefixe/qualiopi/devis/d1");
    expect(h.action).toHaveBeenCalledWith({ id: "l1", verdict: "parti" });
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it("« non parti » recharge la page", async () => {
    await rendre();
    fireEvent.click(bouton("Vérifié : non parti"));
    await waitFor(() => expect(h.refresh).toHaveBeenCalled());
    expect(h.action).toHaveBeenCalledWith({ id: "l1", verdict: "non_parti" });
  });

  it("convention sans le droit sur le PDF : boutons désactivés, avec la phrase", async () => {
    h.lister.mockResolvedValue({
      lignes: [{ ...LIGNE, template: "convention-envoi" }],
      fileInjoignable: false,
    });
    render(<>{await EmailsIssueInconnue({ adminPrefix: "prefixe" })}</>);
    expect(bouton("Vérifié : parti").disabled).toBe(true);
    expect(bouton("Vérifié : non parti").disabled).toBe(true);
    expect(screen.getByText(/comme l'ouverture de son PDF/)).toBeTruthy();
  });

  it("file muette : boutons désactivés, avec la raison", async () => {
    await rendre(true);
    expect(bouton("Vérifié : parti").disabled).toBe(true);
    expect(bouton("Vérifié : non parti").disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain("La file d'envoi ne répond pas");
  });
});
