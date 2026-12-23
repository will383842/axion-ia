/**
 * SEC-1c — `csp.ts` lit le préfixe de console par le lecteur unique : en production sans
 * variable, l'ancienne valeur de repli publique n'est plus reconnue comme console (la route
 * de lecture d'e-mails compare son segment à `prefixeAdminAttendu()`).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { isStrictCspPath, prefixeAdminAttendu } from "../csp";

afterEach(() => vi.unstubAllEnvs());

describe("csp.ts : préfixe de console sans repli en production", () => {
  it("production sans variable : `prefixeAdminAttendu()` vaut null", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_URL_PREFIX", "");
    expect(prefixeAdminAttendu()).toBeNull();
    expect(isStrictCspPath("/fr/admin-dev-x7k2n9/emails")).toBe(false);
  });

  it("production avec variable : la valeur posée est lue", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ADMIN_URL_PREFIX", "console-essai");
    expect(prefixeAdminAttendu()).toBe("console-essai");
    expect(isStrictCspPath("/fr/console-essai/emails")).toBe(true);
  });

  it("hors production sans variable : repli de développement", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ADMIN_URL_PREFIX", "");
    expect(prefixeAdminAttendu()).toBe("admin-dev-x7k2n9");
    expect(isStrictCspPath("/fr/admin-dev-x7k2n9/emails")).toBe(true);
  });
});
