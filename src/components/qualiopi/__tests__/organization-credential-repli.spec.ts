/**
 * F148 (D7) — le `hasCredential` du badge de fin d'article vit désormais dans le nœud
 * `#organization` du layout : mêmes conditions que le badge (certification obtenue).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/qualiopi/config/public-identity", () => ({
  getQualiopiPublicIdentity: vi.fn(async () => null),
}));
vi.mock("@/server/qualiopi/legal/legal-mentions", () => ({
  formatMentionMarqueQualiopi: vi.fn(() => ""),
}));

import { getQualiopiCredentialForJsonLd } from "../organization-credential";

describe("repli du hasCredential du layout", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("certification non obtenue : aucun credential", async () => {
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "false");
    expect(await getQualiopiCredentialForJsonLd()).toBeNull();
  });

  it("certification obtenue sans identité publique complète : mention générique sans numéro", async () => {
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "true");
    const c = await getQualiopiCredentialForJsonLd();
    expect(c?.number).toBe("");
    expect(c?.description).toContain("Actions de formation");
  });
});
