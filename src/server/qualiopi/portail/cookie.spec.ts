/** Le cookie du portail vit ce qu'il reste à la session (REFONTE-524). */
import { afterEach, describe, expect, it, vi } from "vitest";

const set = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));

import { setPortailCookie } from "./cookie";

afterEach(() => vi.useRealTimers());

describe("setPortailCookie", () => {
  it("maxAge = secondes restantes, jamais négatif, cookie HttpOnly", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-01T00:00:00Z") });

    await setPortailCookie("s.a", new Date("2027-01-02T00:00:00Z"));
    await setPortailCookie("s.b", new Date("2026-12-31T00:00:00Z"));

    expect(set.mock.calls[0]?.[2]).toMatchObject({ maxAge: 86_400, httpOnly: true, secure: true });
    expect(set.mock.calls[1]?.[2]).toMatchObject({ maxAge: 0 });
  });
});
