// @vitest-environment node
/** P-ia-faits-dates : `foundingDate` sort du JSON-LD quand l'interrupteur est allumé. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildOrganizationJsonLd } from "@/lib/seo";

afterEach(() => vi.unstubAllEnvs());

describe("foundingDate de l'organisation", () => {
  it("éteint : présent", () => {
    expect(buildOrganizationJsonLd({ locale: "fr" })).toHaveProperty("foundingDate", "2026");
  });

  it("allumé : absent", () => {
    vi.stubEnv("IDENTITE_SANS_DATE_CREATION_ENABLED", "true");
    expect(buildOrganizationJsonLd({ locale: "fr" })).not.toHaveProperty("foundingDate");
  });
});
