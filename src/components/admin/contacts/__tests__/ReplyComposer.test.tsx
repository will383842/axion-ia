// Tests ReplyComposer : composeur sans markdown (lot L2).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const replyActionMock = vi.fn();
const statusActionMock = vi.fn();
const retryActionMock = vi.fn().mockResolvedValue({ ok: true });
const apercuActionMock = vi.fn();
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  replyToSubmissionAction: (...args: unknown[]) => replyActionMock(...args),
  getReplyDeliveryStatusAction: (...args: unknown[]) => statusActionMock(...args),
  retryFailedReplyAction: (...args: unknown[]) => retryActionMock(...args),
  apercuReponseAction: (...args: unknown[]) => apercuActionMock(...args),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
// L'éditeur Tiptap est remplacé par un champ simple qui fabrique un document : on teste ici le
// composeur (brouillon, états, boutons), pas ProseMirror.
vi.mock("../EditeurReponse", () => ({
  default: ({
    id,
    contenuInitial,
    onChange,
  }: {
    id: string;
    contenuInitial: { content?: { content?: { text?: string }[] }[] } | null;
    onChange: (d: unknown) => void;
  }) => (
    <textarea
      id={id}
      aria-label="Message"
      defaultValue={contenuInitial?.content?.[0]?.content?.[0]?.text ?? ""}
      onChange={(e) =>
        onChange({
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: e.target.value }] }],
        })
      }
    />
  ),
}));

import { ReplyComposer } from "../ReplyComposer";

const baseProps = {
  submissionId: "11111111-1111-1111-1111-111111111111",
  contactName: "Personne Test",
  contactEmail: "test@example.invalid",
};
const CLE = `reponse-brouillon:${baseProps.submissionId}`;

beforeEach(() => {
  window.localStorage.clear();
  replyActionMock.mockReset().mockResolvedValue({ ok: true, replyId: "ck123" });
  statusActionMock.mockReset().mockResolvedValue({ status: "sent", errorMsg: null, retryCount: 0 });
  apercuActionMock.mockReset().mockResolvedValue({ ok: true, html: "<p>aperçu</p>", objet: "x" });
});
afterEach(cleanup);

async function ouvrir() {
  render(<ReplyComposer {...baseProps} />);
  fireEvent.click(screen.getByRole("button", { name: /Répondre/i }));
  return screen.findByLabelText("Message");
}
const taper = (champ: HTMLElement, v: string) => fireEvent.change(champ, { target: { value: v } });

describe("ReplyComposer", () => {
  it("rend le bouton fermé par défaut puis ouvre la fenêtre", async () => {
    await ouvrir();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("aria-labelledby", "reply-composer-title");
    expect(screen.getByText(/test@example\.invalid/)).toBeInTheDocument();
  });

  it("🔴 aucun mot « markdown » dans ce que Will lit", async () => {
    await ouvrir();
    expect(screen.getByRole("dialog").textContent?.toLowerCase()).not.toContain("markdown");
    expect(screen.getByRole("dialog").innerHTML).not.toMatch(/\*\*gras\*\*/);
  });

  it("propose les trois modèles demandés", async () => {
    await ouvrir();
    const noms = screen.getAllByRole("option").map((o) => o.textContent);
    expect(noms).toEqual(["Message vide", "Suivi audit", "Suivi intervention"]);
  });

  it("l'aperçu vient du serveur (même HTML que l'envoi)", async () => {
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    await waitFor(() => expect(apercuActionMock).toHaveBeenCalled(), { timeout: 3000 });
    const arg = apercuActionMock.mock.calls[0]?.[0] as { corps: unknown; submissionId: string };
    expect(arg.submissionId).toBe(baseProps.submissionId);
    expect(JSON.stringify(arg.corps)).toContain("Bonjour");
  });

  it("ferme la fenêtre au clic sur Annuler quand rien n'est écrit", async () => {
    await ouvrir();
    fireEvent.click(screen.getByRole("button", { name: /Annuler/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("ReplyComposer — brouillon du navigateur", () => {
  it("🔴 un brouillon écrit est repris à la réouverture, avec son bandeau", async () => {
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    await waitFor(() => expect(window.localStorage.getItem(CLE)).not.toBeNull());
    cleanup();
    render(<ReplyComposer {...baseProps} />);
    fireEvent.click(screen.getByRole("button", { name: "Répondre" }));
    expect(await screen.findByText(/Brouillon du .* repris\./)).toBeInTheDocument();
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("Bonjour");
  });

  it("un brouillon de plus de 7 jours n'est pas repris", async () => {
    window.localStorage.setItem(
      CLE,
      JSON.stringify({
        corps: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "vieux" }] }],
        },
        sujet: "s",
        note: "",
        modele: "default",
        enregistreLe: Date.now() - 8 * 24 * 3600 * 1000,
      }),
    );
    await ouvrir();
    expect(screen.queryByText(/repris/)).toBeNull();
  });

  it("🔴 le brouillon n'est PAS effacé quand l'envoi est refusé, il l'est quand il est accepté", async () => {
    replyActionMock.mockResolvedValueOnce({ ok: false, error: "db_failed" });
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    await waitFor(() => expect(window.localStorage.getItem(CLE)).not.toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    await screen.findByRole("alert");
    expect(window.localStorage.getItem(CLE)).not.toBeNull();

    replyActionMock.mockResolvedValueOnce({ ok: true, replyId: "r2" });
    fireEvent.click(screen.getByRole("button", { name: "Renvoyer" }));
    await waitFor(() => expect(window.localStorage.getItem(CLE)).toBeNull());
  });

  it("🔴 fermer en confirmant efface le brouillon ; refuser le garde", async () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("dialog")).not.toBeNull();
    confirmer.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(CLE)).toBeNull();
    confirmer.mockRestore();
  });
});

describe("ReplyComposer — états honnêtes", () => {
  it("🔴 écrit « Partie », jamais « Reçue » ni « Délivrée »", async () => {
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    const msg = await screen.findByText(/Partie/, undefined, { timeout: 6000 });
    expect(msg.textContent).not.toMatch(/Reçue|Délivrée/);
  });

  it("🔴 sur une issue inconnue, plus de bouton « Réessayer » nu", async () => {
    statusActionMock.mockResolvedValue({
      status: "failed",
      errorMsg: "[issue-inconnue] Envoi interrompu, on ne sait pas si l'e-mail est parti.",
      retryCount: 0,
    });
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    await screen.findByText(/Envoi incertain/, undefined, { timeout: 6000 });
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Renvoyer" })).toBeNull();
  });

  it("n'affiche jamais le préfixe technique d'une issue inconnue (relecture PR 3580, N5)", async () => {
    statusActionMock.mockResolvedValue({
      status: "failed",
      errorMsg: "[issue-inconnue] Envoi interrompu, on ne sait pas si l'e-mail est parti.",
      retryCount: 0,
    });
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    const alerte = await screen.findByRole("alert", undefined, { timeout: 6000 });
    expect(alerte.textContent).not.toContain("[issue-inconnue]");
    expect(alerte.textContent).toContain("ZeptoMail");
  });

  it("un aperçu refusé pour mise en forme ne promet pas que l'envoi reste possible (N2)", async () => {
    apercuActionMock.mockResolvedValue({ ok: false, error: "corps_invalide" });
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    const apercu = await screen.findByLabelText("Aperçu du message", undefined, { timeout: 3000 });
    await waitFor(() => expect(apercu.textContent).toContain("mise en forme"), { timeout: 3000 });
    expect(apercu.textContent).not.toContain("L'envoi reste possible");
  });

  it("garde « Réessayer » sur un échec ordinaire", async () => {
    statusActionMock.mockResolvedValue({ status: "failed", errorMsg: "Échec", retryCount: 0 });
    const champ = await ouvrir();
    taper(champ, "Bonjour");
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(
      await screen.findByRole("button", { name: "Réessayer" }, { timeout: 6000 }),
    ).toBeTruthy();
  });
});

describe("ReplyComposer — modèles", () => {
  it("demande avant d'écraser un texte tapé, et garde le texte si on refuse", async () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(false);
    const champ = await ouvrir();
    taper(champ, "Mon texte");
    fireEvent.change(screen.getByLabelText("Modèle de réponse"), {
      target: { value: "audit_followup" },
    });
    expect(confirmer).toHaveBeenCalled();
    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("Mon texte");
    confirmer.mockRestore();
  });

  it("applique un modèle sans question quand rien n'est écrit", async () => {
    const confirmer = vi.spyOn(window, "confirm");
    await ouvrir();
    fireEvent.change(screen.getByLabelText("Modèle de réponse"), {
      target: { value: "audit_followup" },
    });
    expect(confirmer).not.toHaveBeenCalled();
    await waitFor(() =>
      expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("Bonjour,"),
    );
    confirmer.mockRestore();
  });
});
