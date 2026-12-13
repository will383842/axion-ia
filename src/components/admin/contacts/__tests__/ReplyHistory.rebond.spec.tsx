/**
 * Historique des réponses : pas de « Réessayer » sur un rebond, texte visible
 * d'emblée, en-tête De / Répondre à, HTML enregistré toujours masqué.
 */

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

const findMany = vi.fn();
const dernierAppel = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { submissionReply: { findMany: () => findMany() } } }));
vi.mock("@/server/email/webhook-battement", () => ({
  lireDernierAppelWebhook: () => dernierAppel(),
}));
vi.mock("../RetryFailedReplyButton", () => ({
  RetryFailedReplyButton: () => <button type="button">Réessayer l&apos;envoi</button>,
}));
vi.mock("../BoutonsRenvoiReponse", () => ({
  BoutonsRenvoiReponse: () => <button type="button">Renvoyer</button>,
}));
// Le bandeau de pré-vol lit la demande : par défaut, rien à dire (les cas à bandeau sont dans
// `ReplyHistory.renvoi-appel.spec.tsx`).
vi.mock("@/features/admin-submissions/pre-vol-reponse", () => ({
  lireBandeauPreVol: () => Promise.resolve(null),
}));

import { ReplyHistory } from "../ReplyHistory";

const JETON = "abcdefghijklmnopqrstuvwxyz0123456789ABCD";

function reponse(statut: string, extra: Record<string, unknown> = {}) {
  return {
    id: "r1",
    repliedAt: new Date("2026-11-17T10:00:00Z"),
    repliedByName: "Équipe",
    subject: "Votre demande",
    bodyHtml: "<p>Bonjour</p>",
    bodyText: "Bonjour, voici la réponse.",
    deliveryStatus: statut,
    providerMessageId: null,
    sentAt: null,
    failedAt: null,
    errorMsg: null,
    retryCount: 0,
    ...extra,
  };
}

async function rendre(): Promise<void> {
  render(await ReplyHistory({ submissionId: "s1" }));
}

beforeEach(() => {
  // Par défaut le suivi des refus est vivant.
  dernierAppel.mockResolvedValue(new Date().toISOString());
});

afterEach(() => {
  cleanup();
  findMany.mockReset();
  dernierAppel.mockReset();
});

describe("ReplyHistory — rebond", () => {
  it("🔴 `bounced` : aucun bouton « Réessayer », la phrase est là", async () => {
    findMany.mockResolvedValue([reponse("bounced")]);
    await rendre();
    expect(screen.queryByRole("button", { name: /Réessayer/ })).toBeNull();
    expect(screen.getByText(/Non remise : refusée par la messagerie de la personne/)).toBeTruthy();
    expect(screen.getByText("Vérifiez l'adresse avant d'écrire de nouveau.")).toBeTruthy();
  });

  it("témoin : `failed` garde son bouton, sans la phrase de rebond", async () => {
    findMany.mockResolvedValue([reponse("failed")]);
    await rendre();
    expect(screen.getByRole("button", { name: /Réessayer l'envoi/ })).toBeTruthy();
    expect(screen.queryByText(/Vérifiez l'adresse/)).toBeNull();
    expect(screen.getByText(/Échec : rien n'est parti/)).toBeTruthy();
  });

  it("le texte est visible sans clic (hors de tout <details>)", async () => {
    findMany.mockResolvedValue([reponse("sent")]);
    await rendre();
    const visibles = screen
      .getAllByText("Bonjour, voici la réponse.")
      .filter((el) => el.closest("details") === null);
    expect(visibles).toHaveLength(1);
    expect(screen.getByText("Voir la mise en forme envoyée")).toBeTruthy();
  });

  it("🔴 un lien d'opposition à jeton est affiché `[masqué]`, jamais en clair", async () => {
    const lien = `https://axion-ia.com/fr/opposition/${JETON}`;
    findMany.mockResolvedValue([
      reponse("sent", {
        bodyHtml: `<p>Bonjour</p><a href="${lien}">Se désinscrire</a>`,
        bodyText: `Bonjour\nSe désinscrire : ${lien}`,
      }),
    ]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.innerHTML).not.toContain(JETON);
    expect(container.innerHTML).toContain("[masqué]");
  });

  it("l'en-tête porte De et Répondre à", async () => {
    findMany.mockResolvedValue([reponse("sent")]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toMatch(/De\s*:?/);
    expect(container.textContent).toMatch(/Répondre à/);
    expect(container.textContent).toMatch(/axion-ia\.com/);
  });

  it("🔴 `sent` récent : « Partie », jamais « Envoyé » ni « Reçue »", async () => {
    findMany.mockResolvedValue([reponse("sent", { sentAt: new Date(Date.now() - 2 * 3600_000) })]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("Partie");
    expect(container.textContent).toMatch(/acceptée par notre service d'envoi le \d{2}\/\d{2}/);
    expect(container.textContent).not.toMatch(/Envoyé\b|Reçue|Délivré/);
  });

  it("`sent` + rebond mou : « Retardée », sans « Rejeté » ni consigne de rebond", async () => {
    findMany.mockResolvedValue([
      reponse("sent", {
        sentAt: new Date(Date.now() - 2 * 3600_000),
        livraisonEvenement: "rebond-mou",
      }),
    ]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("Retardée");
    expect(container.textContent).not.toMatch(/Rejeté|Non remise/);
    expect(screen.queryByText(/Vérifiez l'adresse/)).toBeNull();
  });

  it("`bounced` avec motif « adresse inexistante » : le dit en clair", async () => {
    findMany.mockResolvedValue([
      reponse("bounced", { livraisonMotif: "550 5.1.1 p****@x.fr: user unknown" }),
    ]);
    await rendre();
    expect(screen.getByText(/Non remise : l'adresse n'existe pas/)).toBeTruthy();
  });

  it("`complained` : « Signalée comme indésirable par la personne »", async () => {
    findMany.mockResolvedValue([reponse("complained")]);
    await rendre();
    expect(screen.getByText(/Signalée comme indésirable par la personne/)).toBeTruthy();
  });

  it("🔴 `complained` : jamais « Vérifiez l'adresse », mais « ne lui écrivez plus »", async () => {
    findMany.mockResolvedValue([reponse("complained")]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).not.toContain("Vérifiez l'adresse");
    expect(container.textContent).toContain("ne lui écrivez plus sans son accord");
  });

  it("suivi des refus muet : avertissement, jamais « Aucun refus signalé »", async () => {
    dernierAppel.mockResolvedValue(null);
    findMany.mockResolvedValue([reponse("sent", { sentAt: new Date(Date.now() - 5 * 86400_000) })]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("Suivi des refus indisponible en ce moment.");
    expect(container.textContent).not.toContain("Aucun refus signalé");
  });

  it("suivi des refus vivant, plus de 72 h : « Aucun refus signalé »", async () => {
    findMany.mockResolvedValue([reponse("sent", { sentAt: new Date(Date.now() - 5 * 86400_000) })]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("Aucun refus signalé");
    expect(container.textContent).not.toContain("Suivi des refus indisponible");
  });

  it("colonnes de livraison absentes (P2022) : relit sans elles, l'écran reste lisible", async () => {
    findMany
      .mockRejectedValueOnce({ code: "P2022" })
      .mockResolvedValueOnce([reponse("sent", { sentAt: new Date(Date.now() - 2 * 3600_000) })]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Partie");
  });

  it("une autre erreur de base n'est pas avalée", async () => {
    findMany.mockRejectedValueOnce(new Error("base indisponible"));
    await expect(ReplyHistory({ submissionId: "s1" })).rejects.toThrow("base indisponible");
  });

  it("police : aucun texte sous 14 px (pas de `text-xs`)", async () => {
    findMany.mockResolvedValue([
      reponse("bounced", { errorMsg: "550 refusé" }),
      reponse("sent", { id: "r2", sentAt: new Date(Date.now() - 2 * 3600_000) }),
    ]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.innerHTML).not.toMatch(/text-xs|text-\[1[0-3]px\]/);
  });
});
