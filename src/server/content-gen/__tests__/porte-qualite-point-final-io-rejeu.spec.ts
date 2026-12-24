/**
 * AUD-L6-SUITES-DOUBLON — le rejeu du contrôle de doublon est livré ÉTEINT
 * (`CONTENU_REJEU_DOUBLON_V1`) : éteint, la dépendance n'est pas branchée.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ appliquer: vi.fn(async () => ({ action: "inerte" })) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/content-gen/config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("@/server/content-gen/porte-qualite-contexte-reel-io", () => ({
  enrichirContexteReel: vi.fn(),
}));
vi.mock("@/server/content-gen/porte-qualite", () => ({ appliquerPointFinal: h.appliquer }));

import { appliquerPointFinalPorte } from "../porte-qualite-point-final-io";
import { rejouerDoublonSujet } from "../quality/rattrapage-doublon-io";

async function depsBranchees(reglage: string | undefined) {
  vi.stubEnv("CONTENT_PORTE_QUALITE", "true");
  vi.stubEnv("CONTENU_REJEU_DOUBLON_V1", reglage);
  h.appliquer.mockClear();
  await appliquerPointFinalPorte("j1", "blog_article", {});
  return (h.appliquer.mock.calls[0] as unknown as [unknown, Record<string, unknown>])[1];
}

afterEach(() => vi.unstubAllEnvs());

describe("point final : branchement du rejeu et de l'alerte « sens en panne »", () => {
  it("réglage éteint : le rejeu n'est pas branché", async () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      expect((await depsBranchees(v))["rejouerDoublon"]).toBeUndefined();
    }
  });
  it("réglage allumé : rejeu et alertes branchés", async () => {
    const d = await depsBranchees("true");
    expect(d["rejouerDoublon"]).toBe(rejouerDoublonSujet);
    expect(d["alerterDoublonEnPanne"]).toBeTypeOf("function");
    expect(d["alerterComparaisonSensEnPanne"]).toBeTypeOf("function");
  });
});
