// Une clé de TEST publique ne doit jamais tout accepter sur le site en production.
import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstile } from "../turnstile";

const CLES = ["1x", "2x", "3x"].map((p) => `${p}${"0".repeat(31)}AA`);

describe("clés de test Cloudflare", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(CLES)("en production (hors CI), %s n'accepte rien, avec ou sans jeton", async (cle) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("TURNSTILE_SECRET_KEY", cle);
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production");
    vi.stubEnv("CI", "");
    expect(await verifyTurnstile("jeton")).toBe(false);
    expect(await verifyTurnstile("")).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("en développement et en intégration continue, inchangé", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", CLES[0]!);
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "development");
    vi.stubEnv("CI", "");
    expect(await verifyTurnstile("")).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production");
    vi.stubEnv("CI", "true");
    expect(await verifyTurnstile("")).toBe(true);
  });
});
