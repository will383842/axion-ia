/**
 * Composeur : sur un rebond, aucun « Réessayer » (phase `rebond` distincte) ;
 * sur un échec, le bouton reste. Après un envoi réussi, aucune confirmation
 * n'est redemandée.
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";

const repondre = vi.fn();
const etat = vi.fn();
const rejouerMock = vi.fn();
vi.mock("@/features/admin-job-applications/reply-actions", () => ({
  repondreAuCandidatAction: (...a: unknown[]) => repondre(...a),
  rejouerReponseEchoueeAction: (...a: unknown[]) => rejouerMock(...a),
  etatLivraisonReponseAction: (...a: unknown[]) => etat(...a),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ComposerReponse } from "../ComposerReponse";
import { MOTIF_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";

beforeEach(() => {
  vi.useFakeTimers();
  repondre.mockReset();
  etat.mockReset();
  rejouerMock.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function envoyerPuisSonder(statut: string, erreur: string | null = null): Promise<void> {
  repondre.mockResolvedValue({ ok: true, replyId: "r1" });
  etat.mockResolvedValue({ statut, erreur });
  render(
    <ComposerReponse
      applicationId="11111111-1111-1111-1111-111111111111"
      prenom="Amina"
      poste="Monteur"
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Répondre au candidat" }));
  fireEvent.change(screen.getByLabelText("Objet"), { target: { value: "Votre candidature" } });
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Bonjour" } });
  fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
  await act(async () => {
    await Promise.resolve();
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3_100);
  });
}

describe("ComposerReponse — rebond", () => {
  it("🔴 `bounced` : la phrase de rebond, aucun « Réessayer »", async () => {
    await envoyerPuisSonder("bounced", "550 rejeté");
    expect(screen.getByText(/Adresse refusée par le serveur du destinataire/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull();
    // On peut écrire de nouveau.
    expect((screen.getByRole("button", { name: "Envoyer" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("témoin : `failed` garde « Réessayer »", async () => {
    await envoyerPuisSonder("failed", "délai dépassé");
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
  });

  it("W1-S3 : `failed` en issue inconnue propose « Marquer comme envoyée »", async () => {
    await envoyerPuisSonder("failed", MOTIF_ISSUE_INCONNUE);
    expect(screen.getByRole("button", { name: "Marquer comme envoyée" })).toBeTruthy();
  });

  it("W1-S3 : `failed` sans issue inconnue (rien n'est parti) ne le propose pas", async () => {
    await envoyerPuisSonder("failed", "délai dépassé");
    expect(screen.queryByRole("button", { name: "Marquer comme envoyée" })).toBeNull();
  });

  it("W1-S3 : un rebond ne propose pas « Marquer comme envoyée »", async () => {
    await envoyerPuisSonder("bounced", "550 rejeté");
    expect(screen.queryByRole("button", { name: "Marquer comme envoyée" })).toBeNull();
  });
});

describe("ComposerReponse — après un envoi réussi", () => {
  it("🔴 aucune confirmation n'est redemandée", async () => {
    const confirmer = vi.spyOn(window, "confirm").mockReturnValue(true);
    await envoyerPuisSonder("sent");
    expect(confirmer).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("button", { name: /confirmer|valider/i })).toBeNull();
    expect(repondre).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Envoyé/)).toBeTruthy();
  });
});

describe("ComposerReponse — rejeu refusé par le serveur", () => {
  async function rejouerApres(erreurRejeu: string, etatSuivant: string): Promise<void> {
    await envoyerPuisSonder("failed", "délai dépassé");
    rejouerMock.mockResolvedValue({ ok: false, error: erreurRejeu });
    etat.mockResolvedValue({ statut: etatSuivant, erreur: null });
    etat.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await act(async () => {
      await Promise.resolve();
    });
  }

  it("🔴 A5 : `not_retryable` : « Envoyer » reste désactivé et le sondage relit l'état réel", async () => {
    await rejouerApres("not_retryable", "sent");
    expect((screen.getByRole("button", { name: "Envoyer" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(screen.queryByText(/n'est plus rejouable/)).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    expect(etat).toHaveBeenCalled();
    expect(screen.getByText(/Envoyé/)).toBeTruthy();
  });

  it("🔴 A6 : `deja_envoyee` : « Envoyé », sans « Réessayer »", async () => {
    await rejouerApres("deja_envoyee", "sent");
    expect(screen.getByText(/Envoyé/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull();
  });

  it("🔴 `verification_requise` : la case à cocher s'affiche avant tout renvoi", async () => {
    await rejouerApres("verification_requise", "failed");
    expect(screen.getByRole("checkbox")).toBeTruthy();
    const renvoyer = screen.getByRole("button", { name: "Réessayer l'envoi" });
    expect((renvoyer as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull();
  });

  it("le lien de complément expiré s'affiche sans « Réessayer »", async () => {
    await rejouerApres("lien_complement_expire", "failed");
    expect(screen.getByText(/Le lien pour compléter la candidature a expiré/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull();
  });
});
