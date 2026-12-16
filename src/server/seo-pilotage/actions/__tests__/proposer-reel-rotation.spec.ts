/**
 * Intégration : le générateur de propositions passe par le VRAI `appelerMessagesApi` (rotation des
 * clés), `fetch` simulé. Clé 1 refusée pour crédit (400), clé 2 en 200 : un texte est produit,
 * deux `x-api-key` différentes sont envoyées et l'alerte de la clé 1 est posée.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/content-gen/providers/anthropic-credit-alert", () => ({
  alerterCleAnthropic: vi.fn(async () => undefined),
  alerterBlogClaude: vi.fn(async () => true),
}));

import { __simulerNouveauProcessusCles } from "@/server/content-gen/providers/anthropic";
import { alerterCleAnthropic } from "@/server/content-gen/providers/anthropic-credit-alert";
import { creerProduireTexte } from "../proposer-reel";
import type { OpportuniteEntree } from "../proposer";

const CLE_A = "fausse-cle-test-aaaa";
const CLE_B = "fausse-cle-test-bbbb";
const O: OpportuniteEntree = {
  id: "op1",
  cible: "/fr/blog/mon-article",
  typePage: "article",
  action: "titre_meta",
  articleId: "art-1",
  champ: "metaDescription",
  raison: "CTR sous la courbe attendue.",
};
const ENV = ["ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY_2", "ANTHROPIC_API_KEY_3"];

const http = (status: number, corps: unknown): Response =>
  new Response(JSON.stringify(corps), { status });
const credit = () =>
  http(400, {
    type: "error",
    error: { type: "invalid_request_error", message: "Your credit balance is too low" },
  });
const OK = {
  content: [{ type: "text", text: "Une description plus claire." }],
  usage: { input_tokens: 300, output_tokens: 40 },
};

beforeEach(() => {
  for (const n of ENV) delete process.env[n];
  __simulerNouveauProcessusCles();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("propositions : rotation réelle des clés", () => {
  it("clé 1 en 400 crédit, clé 2 en 200 : texte produit, deux clés distinctes, alerte de la clé 1", async () => {
    process.env["ANTHROPIC_API_KEY"] = CLE_A;
    process.env["ANTHROPIC_API_KEY_2"] = CLE_B;
    const fetchMock = vi.fn().mockResolvedValueOnce(credit()).mockResolvedValueOnce(http(200, OK));
    vi.stubGlobal("fetch", fetchMock);
    const reserver = vi
      .fn()
      .mockResolvedValue({ model: "claude-sonnet-5-5", reservation: { id: "r1" } });
    const solder = vi.fn().mockResolvedValue(undefined);
    const produire = creerProduireTexte({
      porteur: { jobId: "job-1", contentType: "blog_article" },
      reserver,
      solder,
      journal: vi.fn(),
      alerter: vi.fn().mockResolvedValue(true),
      env: { ANTHROPIC_API_KEY: CLE_A, ANTHROPIC_API_KEY_2: CLE_B },
    });
    const r = await produire(O, "Description actuelle.");
    expect(r?.texte).toBe("Une description plus claire.");
    const cles = fetchMock.mock.calls.map(
      (c) => ((c[1] as RequestInit).headers as Record<string, string>)["x-api-key"],
    );
    expect(cles).toEqual([CLE_A, CLE_B]);
    expect(alerterCleAnthropic).toHaveBeenCalledWith(1, "epuisee");
    expect(solder).toHaveBeenCalledTimes(1);
  });
});
