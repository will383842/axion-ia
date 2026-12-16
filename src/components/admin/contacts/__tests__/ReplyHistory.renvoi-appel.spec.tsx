/**
 * Lot L4c — fil des réponses : bandeaux de pré-vol, « Renvoyer », « Appeler » (`tel:`).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

const findMany = vi.fn();
const bandeau = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: { submissionReply: { findMany: () => findMany() } } }));
vi.mock("@/server/email/webhook-battement", () => ({
  lireDernierAppelWebhook: () => Promise.resolve(new Date().toISOString()),
}));
vi.mock("../RetryFailedReplyButton", () => ({
  RetryFailedReplyButton: ({ incertain }: { incertain?: boolean }) => (
    <button type="button">{incertain ? "Réessayer (à confirmer)" : "Réessayer l'envoi"}</button>
  ),
}));
vi.mock("../BoutonsRenvoiReponse", () => ({
  BoutonsRenvoiReponse: () => <button type="button">Renvoyer</button>,
}));
vi.mock("@/features/admin-submissions/pre-vol-reponse", () => ({
  lireBandeauPreVol: () => bandeau(),
}));

import { ReplyHistory } from "../ReplyHistory";

const NUMERO = "06 12 34 56 78";

function reponse(statut: string, extra: Record<string, unknown> = {}) {
  return {
    id: "r1",
    repliedAt: new Date("2026-12-10T10:00:00Z"),
    repliedByName: "Équipe",
    subject: "Votre demande",
    bodyHtml: "<p>Bonjour</p>",
    bodyText: "Bonjour",
    deliveryStatus: statut,
    providerMessageId: null,
    sentAt: null,
    failedAt: null,
    errorMsg: null,
    retryCount: 0,
    livraisonEvenement: null,
    livraisonLe: null,
    livraisonMotif: null,
    ...extra,
  };
}

beforeEach(() => bandeau.mockResolvedValue(null));
afterEach(() => {
  cleanup();
  findMany.mockReset();
  bandeau.mockReset();
});

describe("ReplyHistory — renvoi", () => {
  it.each(["bounced"])("`%s` : « Renvoyer » est proposé", async (s) => {
    findMany.mockResolvedValue([reponse(s)]);
    render(await ReplyHistory({ submissionId: "s1" }));
    expect(screen.getByRole("button", { name: "Renvoyer" })).toBeTruthy();
  });

  it("🔴 plainte : ni « Renvoyer » ni « Appeler »", async () => {
    findMany.mockResolvedValue([reponse("complained")]);
    render(await ReplyHistory({ submissionId: "s1", numeroAppel: NUMERO }));
    expect(screen.queryByRole("button", { name: "Renvoyer" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Appeler" })).toBeNull();
  });

  it("réponse partie normalement : rien à renvoyer", async () => {
    findMany.mockResolvedValue([reponse("sent", { sentAt: new Date(Date.now() - 3600_000) })]);
    render(await ReplyHistory({ submissionId: "s1" }));
    expect(screen.queryByRole("button", { name: "Renvoyer" })).toBeNull();
  });

  it("retardée depuis moins de 24 h : pas de renvoi, mais l'explication", async () => {
    const il = new Date(Date.now() - 2 * 3600_000);
    findMany.mockResolvedValue([
      reponse("sent", { sentAt: il, livraisonLe: il, livraisonEvenement: "rebond-mou" }),
    ]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(screen.queryByRole("button", { name: "Renvoyer" })).toBeNull();
    expect(container.textContent).toContain("Le renvoi sera possible 24 h après");
  });

  it("retardée depuis plus de 24 h : « Renvoyer » est proposé", async () => {
    const il = new Date(Date.now() - 30 * 3600_000);
    findMany.mockResolvedValue([
      reponse("sent", { sentAt: il, livraisonLe: il, livraisonEvenement: "rebond-mou" }),
    ]);
    render(await ReplyHistory({ submissionId: "s1" }));
    expect(screen.getByRole("button", { name: "Renvoyer" })).toBeTruthy();
  });

  it("issue inconnue : le bouton de rejeu sait qu'il faut une confirmation", async () => {
    findMany.mockResolvedValue([
      reponse("failed", { errorMsg: "[issue-inconnue] Envoi interrompu" }),
    ]);
    render(await ReplyHistory({ submissionId: "s1" }));
    expect(screen.getByRole("button", { name: "Réessayer (à confirmer)" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Renvoyer" })).toBeNull();
  });
});

describe("ReplyHistory — appeler", () => {
  it("🔴 sans numéro donné (rôle sans le droit) : aucun lien « Appeler », aucun chiffre", async () => {
    findMany.mockResolvedValue([reponse("bounced")]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(screen.queryByRole("link", { name: "Appeler" })).toBeNull();
    expect(container.innerHTML).not.toContain("tel:");
  });

  it("avec le numéro : un lien tel: sur une réponse non remise", async () => {
    findMany.mockResolvedValue([reponse("bounced")]);
    render(await ReplyHistory({ submissionId: "s1", numeroAppel: NUMERO }));
    expect(screen.getByRole("link", { name: "Appeler" }).getAttribute("href")).toBe(
      "tel:0612345678",
    );
  });

  it("numéro inutilisable : pas de lien cassé", async () => {
    findMany.mockResolvedValue([reponse("bounced")]);
    render(await ReplyHistory({ submissionId: "s1", numeroAppel: "n/a" }));
    expect(screen.queryByRole("link", { name: "Appeler" })).toBeNull();
  });

  it("réponse partie normalement : pas de « Appeler »", async () => {
    findMany.mockResolvedValue([reponse("sent", { sentAt: new Date(Date.now() - 3600_000) })]);
    render(await ReplyHistory({ submissionId: "s1", numeroAppel: NUMERO }));
    expect(screen.queryByRole("link", { name: "Appeler" })).toBeNull();
  });
});

describe("ReplyHistory — bandeaux de pré-vol", () => {
  it("adresse morte : le motif est écrit, même sans aucune réponse", async () => {
    bandeau.mockResolvedValue({ refus: "adresse_en_rebond_dur", opposition: false });
    findMany.mockResolvedValue([]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("a déjà refusé un message");
  });

  it("personne mise à l'écart : le motif est écrit", async () => {
    bandeau.mockResolvedValue({ refus: "personne_ecartee", opposition: false });
    findMany.mockResolvedValue([reponse("sent", { sentAt: new Date() })]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("a demandé l'effacement");
  });

  it("opposition : simple avertissement, la réponse reste possible", async () => {
    bandeau.mockResolvedValue({ refus: null, opposition: true });
    findMany.mockResolvedValue([]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("ne plus être sollicitée");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("plainte passée : avertissement en tête du fil", async () => {
    findMany.mockResolvedValue([reponse("complained")]);
    const { container } = render(await ReplyHistory({ submissionId: "s1" }));
    expect(container.textContent).toContain("déjà classé l'une de vos réponses en indésirable");
  });

  it("police : aucun texte sous 14 px", async () => {
    bandeau.mockResolvedValue({ refus: "adresse_en_rebond_dur", opposition: true });
    findMany.mockResolvedValue([reponse("bounced"), reponse("complained", { id: "r2" })]);
    const { container } = render(await ReplyHistory({ submissionId: "s1", numeroAppel: NUMERO }));
    expect(container.innerHTML).not.toMatch(/text-xs|text-\[1[0-3]px\]/);
  });
});
