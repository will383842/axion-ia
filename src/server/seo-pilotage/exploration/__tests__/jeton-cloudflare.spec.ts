// Le jeton de LECTURE Cloudflare (Analytics) est dédié : jamais de repli sur le jeton de PURGE.
import { describe, expect, it } from "vitest";

import { collecterExplorationCloudflare } from "../cloudflare";
import { collecterDossiersCloudflare } from "../dossiers-cloudflare";
import { jetonAnalytiqueCloudflare } from "../jeton-cloudflare";
import { collecterRobotsCloudflare } from "../../geo/robots-cloudflare";

describe("jetonAnalytiqueCloudflare", () => {
  it("lit CLOUDFLARE_ANALYTICS_TOKEN", () => {
    expect(jetonAnalytiqueCloudflare({ CLOUDFLARE_ANALYTICS_TOKEN: "jeton-factice" })).toBe(
      "jeton-factice",
    );
  });

  it("🔴 sans repli : le jeton de purge seul ne donne rien", () => {
    expect(jetonAnalytiqueCloudflare({ CLOUDFLARE_API_TOKEN: "jeton-purge-factice" })).toBeNull();
    expect(jetonAnalytiqueCloudflare({})).toBeNull();
    expect(jetonAnalytiqueCloudflare({ CLOUDFLARE_ANALYTICS_TOKEN: "" })).toBeNull();
  });
});

describe("les trois lecteurs Cloudflare ignorent le jeton de purge", () => {
  const env = { CLOUDFLARE_API_TOKEN: "jeton-purge-factice", CLOUDFLARE_ZONE_ID: "zone-test" };
  const fetchFn = (async () => {
    throw new Error("aucun appel attendu");
  }) as unknown as typeof fetch;

  it("exploration", async () => {
    const r = await collecterExplorationCloudflare({ env, fetchFn });
    expect(r.statut).toBe("indisponible");
  });
  it("dossiers", async () => {
    const r = await collecterDossiersCloudflare({ env, fetchFn });
    expect(r.statut).toBe("indisponible");
  });
  it("robots", async () => {
    const r = await collecterRobotsCloudflare({ env, fetchFn });
    expect(r.statut).toBe("indisponible");
  });
});

describe("message quand le jeton de lecture manque", () => {
  it("dit « jeton lecture absent »", async () => {
    const r = await collecterExplorationCloudflare({
      env: { CLOUDFLARE_API_TOKEN: "jeton-purge-factice", CLOUDFLARE_ZONE_ID: "zone-test" },
    });
    expect(r).toMatchObject({
      statut: "indisponible",
      raison: expect.stringContaining("jeton lecture absent"),
    });
  });
});
