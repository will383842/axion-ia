// @vitest-environment node
/**
 * Budget jamais bloquant : SEULS les plafonds du jour et du mois font attendre un article.
 * Le code `cost_cap_reached` ne suffit pas : il sert aussi au plafond par contenu, à la
 * configuration absente et au plafond à 0, qui ne doivent pas être reportés sans fin.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  solder: vi.fn(async (..._a: unknown[]) => undefined),
  ligne: null as Record<string, unknown> | null,
  touches: 0,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    providerConfig: {
      findUnique: async () => h.ligne,
      update: async () => undefined,
      count: async () => 1,
    },
    contentGenConfig: { findUnique: async () => null, upsert: async () => undefined },
    contentGenJob: { count: async () => 0 },
    $executeRaw: async () => h.touches,
  },
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("../../providers/blog-claude-ledger", async (orig) => ({
  ...(await orig<object>()),
  solderReservation: (...a: unknown[]) => h.solder(...a),
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: async () => true }));
vi.mock("../../lib/config-reader", () => ({
  readProviderConfig: async () => ({
    model: "gpt-4o",
    enabled: h.ligne?.["enabled"] === true,
    monthlyCapUsd: 10,
    fromDb: true,
  }),
  invalidateProviderConfigCache: () => undefined,
}));

import { assertCostCapAvailable, reserveCostCap } from "../../lib/cost-tracker";
import { assertPlafondsClaude } from "../../providers/blog-claude";
import { BlogClaudeRefusError } from "../../providers/blog-claude-ledger";
import { openaiProvider } from "../../providers/openai";
import { anthropicProvider } from "../../providers/anthropic";
import { perplexityProvider } from "../../providers/perplexity";
import { ProviderError } from "../../providers/IProvider";
import { PlafondMensuelError } from "../../providers/plafond-mensuel-error";
import { ErreurEquipeTransitoire } from "../../equipe/orchestration";
import { motifReportBudget } from "../motif-report-budget";

const MARQUEUR = { disabled_by_cost_cap: { at: "2026-12-20T00:00:00Z" } };
function ligne(p: Partial<Record<string, unknown>> = {}) {
  return { enabled: true, monthlyCapUsd: 10, currentMonthSpentUsd: 1, extraConfig: {}, ...p };
}
const leve = (p: Promise<unknown>) =>
  p.then(
    () => null,
    (e: unknown) => e,
  );

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  h.ligne = ligne();
  h.touches = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("plafond mensuel d'un fournisseur", () => {
  it("dépense au-dessus du plafond : reporté au mois", async () => {
    h.ligne = ligne({ currentMonthSpentUsd: 10 });
    const e = await leve(assertCostCapAvailable("openai", 0.1));
    expect(e).toBeInstanceOf(PlafondMensuelError);
    expect(e).toBeInstanceOf(ProviderError);
    expect(motifReportBudget(e)).toBe("plafond_mois");
  });

  it("réservation atomique refusée : reporté au mois", async () => {
    const e = await leve(reserveCostCap("openai", 0.1));
    expect(motifReportBudget(e)).toBe("plafond_mois");
  });

  it("fournisseur coupé par ce plafond : reporté au mois", async () => {
    h.ligne = ligne({ enabled: false, extraConfig: MARQUEUR });
    expect(motifReportBudget(await leve(assertCostCapAvailable("openai", 0.1)))).toBe(
      "plafond_mois",
    );
  });

  it("OpenAI coupé par ce plafond : le refus d'openai.ts est reconnu aussi", async () => {
    h.ligne = ligne({ enabled: false, extraConfig: MARQUEUR });
    const e = await leve(openaiProvider.generate({ role: "text" } as never));
    expect(motifReportBudget(e)).toBe("plafond_mois");
  });
});

describe("Anthropic et Perplexity coupés par leur plafond", () => {
  beforeEach(() => {
    h.ligne = ligne({ enabled: false, extraConfig: MARQUEUR });
  });

  it("Perplexity : reporté au mois", async () => {
    const e = await leve(perplexityProvider.generate({ role: "data" } as never));
    expect(motifReportBudget(e)).toBe("plafond_mois");
  });

  it("Anthropic : reporté au mois, et la réservation posée est rendue", async () => {
    const e = await leve(
      anthropicProvider.generate({ role: "text", reservationId: "r1" } as never),
    );
    expect(motifReportBudget(e)).toBe("plafond_mois");
    expect(h.solder).toHaveBeenCalledWith("r1", 0, { input: 0, output: 0 });
  });
});

describe("pas de report sans fin", () => {
  it("coupure manuelle", async () => {
    h.ligne = ligne({ enabled: false });
    for (const p of [
      assertCostCapAvailable("openai", 0.1),
      openaiProvider.generate({ role: "text" } as never),
    ]) {
      const e = await leve(p);
      expect(e).toMatchObject({ code: "auth_failed" });
      expect(motifReportBudget(e)).toBeNull();
    }
  });

  it("plafond à 0", async () => {
    h.ligne = ligne({ monthlyCapUsd: 0 });
    const e = await leve(assertCostCapAvailable("openai", 0.1));
    expect(e).toMatchObject({ code: "cost_cap_reached" });
    expect(motifReportBudget(e)).toBeNull();
  });

  it("configuration absente en production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    h.ligne = null;
    const e = await leve(assertCostCapAvailable("openai", 0.1));
    expect(e).toMatchObject({ code: "cost_cap_reached" });
    expect(motifReportBudget(e)).toBeNull();
  });

  it("plafond par contenu et autres erreurs", () => {
    expect(
      motifReportBudget(new ProviderError("job", "cost_cap_reached", "openai", false)),
    ).toBeNull();
    for (const code of ["plafond_appel", "config_invalide", "suspendu"] as const) {
      expect(motifReportBudget(new BlogClaudeRefusError("x", code))).toBeNull();
    }
    expect(motifReportBudget(new Error("Cost cap reached"))).toBeNull();
    expect(motifReportBudget(undefined)).toBeNull();
  });
});

describe("refus du chemin Claude", () => {
  it.each([
    ["plafond_jour", "plafond_jour"],
    ["plafond_mois", "plafond_mois"],
    ["reserve_qualiopi", "plafond_mois"],
  ] as const)("%s → %s", (code, motif) => {
    expect(motifReportBudget(new BlogClaudeRefusError("x", code))).toBe(motif);
  });

  it("emballé par l'équipe éditoriale : reconnu aussi", () => {
    const e = new ErreurEquipeTransitoire(new BlogClaudeRefusError("x", "plafond_mois"));
    expect(motifReportBudget(e)).toBe("plafond_mois");
  });

  it("Anthropic coupé par le plafond mensuel : plafond_mois ; coupé à la main : config", async () => {
    vi.stubEnv("CONTENT_GEN_BLOG_CLAUDE", "true");
    const req = { role: "text", contentType: "blog_article", systemPrompt: "", userPrompt: "" };
    h.ligne = ligne({ enabled: false, extraConfig: MARQUEUR });
    expect(await leve(assertPlafondsClaude(req as never, "ecriture"))).toMatchObject({
      code: "plafond_mois",
    });
    h.ligne = ligne({ enabled: false });
    expect(await leve(assertPlafondsClaude(req as never, "ecriture"))).toMatchObject({
      code: "config_invalide",
    });
  });
});
