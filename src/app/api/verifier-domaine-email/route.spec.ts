// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const m = vi.hoisted(() => ({ mx: vi.fn(), rl: vi.fn() }));
vi.mock("@/server/guide-ia/mx", () => ({
  domaineRecoitDesEmails: (...a: unknown[]) => m.mx(...a),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: (...a: unknown[]) => m.rl(...a) }));

import { GET } from "./route";

const appel = (d: string | null) =>
  GET(
    new NextRequest(
      `https://axion-ia.com/api/verifier-domaine-email${d === null ? "" : `?d=${encodeURIComponent(d)}`}`,
    ),
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.rl.mockResolvedValue({ allowed: true });
});

describe("/api/verifier-domaine-email", () => {
  it("rend « non » quand le DNS prouve l'absence", async () => {
    m.mx.mockResolvedValue("non");
    expect(await (await appel("Domaine-Inexistant.fr")).json()).toEqual({ verdict: "non" });
    expect(m.mx).toHaveBeenCalledWith("x@domaine-inexistant.fr");
  });
  it("rend « inconnu » sur domaine illisible, sans interroger le DNS", async () => {
    expect(await (await appel("pas un domaine")).json()).toEqual({ verdict: "inconnu" });
    expect(await (await appel(null)).json()).toEqual({ verdict: "inconnu" });
    expect(m.mx).not.toHaveBeenCalled();
  });
  it("ne ferme jamais la porte : limite de débit ou panne = « inconnu »", async () => {
    m.rl.mockResolvedValue({ allowed: false });
    expect(await (await appel("exemple.fr")).json()).toEqual({ verdict: "inconnu" });
    m.rl.mockResolvedValue({ allowed: true });
    m.mx.mockRejectedValue(new Error("dns"));
    expect(await (await appel("exemple.fr")).json()).toEqual({ verdict: "inconnu" });
  });
});
