/**
 * Les pages de travail `/fr/design` et `/fr/components` répondent 404 en production
 * et restent visibles hors production.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

// next-intl importe `next/navigation` sans extension, introuvable sous Vitest : hors sujet ici.
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import ComponentsPage, * as composants from "../components/page";
import DesignPage, * as design from "../design/page";

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["/fr/design", DesignPage, design],
  ["/fr/components", ComponentsPage, composants],
] as const)("page de travail %s", (_chemin, Page, module) => {
  it("répond 404 en production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => Page()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it.each(["development", "test"])("reste visible en « %s »", (env) => {
    vi.stubEnv("NODE_ENV", env);
    expect(Page()).toBeTruthy();
  });

  it("est rendue à chaque requête : le 404 n'est jamais figé en 200 au build", () => {
    expect(module.dynamic).toBe("force-dynamic");
  });
});
