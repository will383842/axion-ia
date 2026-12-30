// Dossier signé : la console dit si l'e-mail de la pièce refusée est parti. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ envoi: "envoye" as string }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u", role: "super_admin" } })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    pieceApporteur: { findFirst: async () => ({ id: "p", type: "identite" }) },
    activityLog: { create: async () => ({}) },
  },
}));
vi.mock("../verification", async (orig) => ({
  ...(await orig<typeof import("../verification")>()),
  jugerPiece: vi.fn(async () => ({ ok: true, signe: true, envoi: h.envoi })),
}));

import { jugerPieceAction } from "../actions-apporteurs";

const juger = () =>
  jugerPieceAction({
    apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    pieceId: "7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    verdict: "a_retransmettre",
    motif: "illisible",
  });

beforeEach(() => {
  h.envoi = "envoye";
});

describe("pièce refusée, dossier signé : le message de la console", () => {
  it("e-mail parti", async () => {
    expect((await juger()).message).toContain("prévenu par e-mail");
  });

  it("e-mail non parti : le dit, et demande de prévenir", async () => {
    h.envoi = "indisponible";
    const r = await juger();
    expect(r.message).toContain("n'est pas parti");
    expect(r.message).not.toContain("est prévenu");
  });
});
