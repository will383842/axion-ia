/** Lot 4-F1 : réglage éteint, une facture acceptée ou retirée reste lisible, les autres non. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const lue = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a", role: "admin" } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurFactureRecue: { findUnique: lue }, activityLog: { findMany: async () => [] } },
}));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: async () => Buffer.from("x") }));
vi.mock("@/features/apporteurs-reseau/pieces-chiffrement", () => ({
  lireContenuPiece: (o: Buffer) => o,
}));

import { GET } from "./route";

const demander = () =>
  GET(
    {
      nextUrl: new URL("https://x.invalid/?id=00000000-0000-4000-8000-000000000001"),
    } as unknown as NextRequest,
    { params: Promise.resolve({ locale: "fr", adminPrefix: "x" }) },
  );

describe("PDF d'une facture reçue, réglage éteint", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_PRIMES_SUR_FACTURE_ENABLED", "false"));

  it.each([
    ["conforme", 200],
    ["retiree", 200],
    ["a_controler", 404],
    ["refusee", 404],
  ])("%s : %i", async (statut, code) => {
    lue.mockResolvedValue({ cleR2: "k", statut });
    expect((await demander()).status).toBe(code);
  });
});
