import { beforeEach, describe, expect, it, vi } from "vitest";

// Une erreur levée pendant la demande de pièces peut citer une personne, une adresse ou un jeton :
// seul le NOM de l'erreur part à Sentry, jamais son message ni sa pile.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  apercu: vi.fn(),
  envoyer: vi.fn(),
  captureMessage: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({
  captureMessage: (...a: unknown[]) => h.captureMessage(...a),
  captureException: (...a: unknown[]) => h.captureException(...a),
}));
vi.mock("../verification", () => ({
  apercuDemandePieces: (...a: unknown[]) => h.apercu(...a),
  envoyerDemandePieces: (...a: unknown[]) => h.envoyer(...a),
}));
vi.mock("@/server/auth/habilitations", () => ({ peutEngager: () => true }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: "admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { apercuDemandePiecesAction, envoyerDemandePiecesAction } from "../actions-apporteurs";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const SECRET = "claire.martin@exemple.fr jeton=abc123SECRET";

beforeEach(() => {
  vi.clearAllMocks();
  const err = new TypeError(SECRET);
  err.stack = `TypeError: ${SECRET}\n    at /app/x.ts:1:1`;
  h.apercu.mockRejectedValue(err);
  h.envoyer.mockRejectedValue(err);
});

describe("demande de pièces : Sentry sans message ni pile", () => {
  it.each([
    ["aperçu", () => apercuDemandePiecesAction({ apporteurId: ID }), "apercu"],
    ["envoi", () => envoyerDemandePiecesAction({ apporteurId: ID }), "envoi"],
  ])("%s : captureMessage du seul nom d'erreur", async (_n, appel, step) => {
    const r = await appel();
    expect(r.ok).toBe(false);
    expect(h.captureException).not.toHaveBeenCalled();
    expect(h.captureMessage).toHaveBeenCalledTimes(1);
    expect(h.captureMessage).toHaveBeenCalledWith("apporteurs-pieces: TypeError", {
      tags: { action: "apporteurs-pieces", step },
    });
    const tout = JSON.stringify(h.captureMessage.mock.calls);
    expect(tout).not.toContain("claire");
    expect(tout).not.toContain("abc123");
    expect(tout).not.toContain("/app/x.ts");
  });

  it("valeur levée qui n'est pas une Error : « Error »", async () => {
    h.apercu.mockRejectedValue("jeton=abc123SECRET");
    await apercuDemandePiecesAction({ apporteurId: ID });
    expect(h.captureMessage.mock.calls[0]![0]).toBe("apporteurs-pieces: Error");
  });
});
