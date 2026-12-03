/**
 * blog_from_rss : budget de sortie assez large pour un article JSON avec 6 à 8 questions de FAQ,
 * élargi via Claude (la réflexion compte dans max_tokens).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { routerGenerate } = vi.hoisted(() => ({ routerGenerate: vi.fn() }));

vi.mock("../../providers/provider-router", () => ({ generate: routerGenerate }));
vi.mock("../../kb-client", () => ({ retrieve: vi.fn(async () => []) }));

import { MAX_TOKENS_RSS_CLAUDE } from "../../providers/blog-claude-budgets";
import { blogFromRssGenerator } from "../blog-from-rss";
import type { GeneratorBaseInput } from "../types";

const input = {
  jobId: "job-test",
  contentType: "blog_from_rss",
  targetSearchIntent: "informational",
  targetAudienceSize: "PME",
  primaryKeyword: "automatisation comptable",
} as unknown as GeneratorBaseInput;

const illisible = { output: "pas du json", costUsd: 0, tokensInput: 1, tokensOutput: 1 };

beforeEach(() => {
  delete process.env["CONTENT_GEN_BLOG_CLAUDE"];
  routerGenerate.mockReset();
  routerGenerate.mockResolvedValue(illisible);
});
afterEach(() => {
  delete process.env["CONTENT_GEN_BLOG_CLAUDE"];
});

describe("blog_from_rss : budget de sortie", () => {
  it("sans Claude : 4096 jetons", async () => {
    await blogFromRssGenerator.generate(input).catch(() => undefined);
    expect(routerGenerate).toHaveBeenCalled();
    for (const [req] of routerGenerate.mock.calls) expect(req.maxTokens).toBe(4096);
  });

  it("via Claude : MAX_TOKENS_RSS_CLAUDE", async () => {
    process.env["CONTENT_GEN_BLOG_CLAUDE"] = "true";
    await blogFromRssGenerator.generate(input).catch(() => undefined);
    expect(routerGenerate).toHaveBeenCalled();
    for (const [req] of routerGenerate.mock.calls) {
      expect(req.maxTokens).toBe(MAX_TOKENS_RSS_CLAUDE);
    }
  });
});
