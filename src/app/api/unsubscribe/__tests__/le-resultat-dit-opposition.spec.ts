// La page de résultat ne peut plus lire le cookie (consommé) : l'adresse dit « opposition ».

import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/newsletter/actions", () => ({ unsubscribeNewsletterAction: vi.fn() }));
vi.mock("@/server/email/opposition", () => ({
  estJetonOpposition: () => true,
  enregistrerOpposition: async () => ({ ok: true, email: "x@y.fr", dejaOpposee: false }),
}));

import { POST } from "../route";

describe("POST /api/unsubscribe, opposition réussie", () => {
  it("redirige avec objet=opposition, sans jeton ni adresse", async () => {
    const res = await POST(
      new NextRequest("https://axion-ia.com/api/unsubscribe?token=op2.k1.aaaaaa", {
        method: "POST",
      }),
    );
    const location = res.headers.get("location") ?? "";
    expect(location).toMatch(/\?status=ok&already=0&objet=opposition$/);
    expect(location).not.toContain("x@y.fr");
  });
});
