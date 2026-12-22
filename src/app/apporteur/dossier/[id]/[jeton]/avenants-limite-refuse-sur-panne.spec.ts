/**
 * @vitest-environment node
 *
 * Les trois actions d'acceptation d'avenant refusent (message générique) quand le limiteur est en panne.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => h.checkRateLimit(...a),
}));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "203.0.113.9",
  getClientUserAgent: async () => null,
}));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: () => {
    throw new Error("NEXT_REDIRECT");
  },
}));
vi.mock("@/features/apporteurs-reseau/avenant/acceptation", () => ({
  deciderAvenant: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/regles", async (orig) => ({
  ...(await orig<object>()),
  deciderAvenantPage: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/acceptation", () => ({
  deciderAvenantPage: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/acceptation-appel", () => ({
  LIBELLE_REFUS_AVENANT_APPEL: {},
  deciderAvenantAppel: vi.fn(),
}));

const fd = () => {
  const f = new FormData();
  f.set("id", "123e4567-e89b-42d3-a456-426614174000");
  f.set("jeton", "a".repeat(43));
  return f;
};

beforeEach(() => h.checkRateLimit.mockReset().mockResolvedValue({ allowed: false }));

describe.each([
  ["avenant", "./avenant/actions", "accepterAvenantAction"],
  ["avenant-page", "./avenant-page/actions", "accepterAvenantPageAction"],
  ["avenant-appel", "./avenant-appel/actions", "accepterAvenantAppelAction"],
])("%s", (_nom, chemin, action) => {
  it("limite de débit : surPanne « refuser »", async () => {
    const mod = (await import(chemin)) as Record<string, (f: FormData) => Promise<unknown>>;
    await mod[action]!(fd()).catch(() => undefined);
    expect(h.checkRateLimit).toHaveBeenCalledTimes(1);
    expect(h.checkRateLimit.mock.calls[0]![1].surPanne).toBe("refuser");
  });
});
