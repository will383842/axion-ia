/** Lot 4-F1 : réglage éteint, une facture acceptée ou retirée reste lisible, les autres non. */
import { createHash } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const { lue, trace } = vi.hoisted(() => ({ lue: vi.fn(), trace: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a", role: "admin" } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurFactureRecue: { findUnique: lue },
    activityLog: { create: trace, findMany: async () => av.marques },
  },
}));
const av = vi.hoisted(() => ({ marques: [] as Array<{ targetId: string; action: string }> }));
vi.mock("@/server/careers/clamav", () => ({
  analyserOctets: async () => ({ issue: "indisponible", raison: "délai" }),
}));
vi.mock("@/lib/r2-storage", () => ({ getObjectBufferR2: async () => Buffer.from("x") }));
vi.mock("@/features/apporteurs-reseau/pieces-chiffrement", () => ({
  lireContenuPiece: (o: Buffer) => {
    if (h.abime) throw new Error("chiffrement");
    return o;
  },
}));
const h = vi.hoisted(() => ({ abime: false }));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { GET } from "./route";

const SHA = createHash("sha256").update("x").digest("hex");

const demander = () =>
  GET(
    {
      nextUrl: new URL("https://x.invalid/?id=00000000-0000-4000-8000-000000000001"),
    } as unknown as NextRequest,
    { params: Promise.resolve({ locale: "fr", adminPrefix: "x" }) },
  );

describe("PDF d'une facture reçue, réglage éteint", () => {
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_PRIMES_SUR_FACTURE_ENABLED", "false");
    h.abime = false;
    av.marques = [];
    trace.mockReset().mockResolvedValue({});
    lue.mockResolvedValue({ cleR2: "k", statut: "conforme", sha256: SHA, apporteurId: "a1" });
  });

  it("laisse une trace d'ouverture ; un journal en panne n'empêche pas de lire", async () => {
    expect((await demander()).status).toBe(200);
    expect(trace.mock.calls[0]![0].data).toMatchObject({
      action: "prime.facture_ouverte",
      targetId: "00000000-0000-4000-8000-000000000001",
    });
    trace.mockRejectedValue(new Error("base"));
    expect((await demander()).status).toBe(200);
  });

  it("fichier illisible, ou différent de celui contrôlé : jamais servi, aucune trace", async () => {
    h.abime = true;
    expect((await demander()).status).toBe(502);
    h.abime = false;
    lue.mockResolvedValue({ cleR2: "k", statut: "conforme", sha256: "autre", apporteurId: "a1" });
    expect((await demander()).status).toBe(502);
    expect(trace).not.toHaveBeenCalled();
  });

  it("facture « à contrôler », antivirus muet : 503, rien n'est servi ni tracé", async () => {
    av.marques = [
      {
        targetId: "00000000-0000-4000-8000-000000000001",
        action: "securite.fichier.a_controler",
      },
    ];
    expect((await demander()).status).toBe(503);
    expect(trace).not.toHaveBeenCalled();
  });

  it.each([
    ["conforme", 200],
    ["retiree", 200],
    ["a_controler", 404],
    ["refusee", 404],
  ])("%s : %i", async (statut, code) => {
    lue.mockResolvedValue({ cleR2: "k", statut, sha256: SHA, apporteurId: "a1" });
    expect((await demander()).status).toBe(code);
  });
});
