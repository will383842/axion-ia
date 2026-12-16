/**
 * Tests — `ai-policy.json` concorde avec `ai.txt` et `robots.txt` (P-IA-2).
 *
 * Décision : tout usage IA est autorisé (lecture, citation, entraînement) ; seuls les scrapers
 * parasites sont refusés. Les trois fichiers dérivent de `src/lib/seo/robots-agents.ts`.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

import { GET } from "./route";
import { GET as getAiTxt } from "../../ai.txt/route";
import robots from "../../robots";

const POLITIQUE = JSON.parse(await GET().text()) as {
  training: { allowed: boolean; bots_disallowed: string[] };
  search_indexing: {
    allowed: boolean;
    bots_explicitly_allowed: string[];
    bots_explicitly_disallowed: string[];
  };
  rag: { allowed: boolean };
  citation: { allowed: boolean };
};
const AI_TXT = await (await getAiTxt()).text();

type Regle = { userAgent?: string | string[]; disallow?: string | string[] };
const REGLES = robots().rules as Regle[];
const agentsRobots = (r: Regle) => (Array.isArray(r.userAgent) ? r.userAgent : [r.userAgent ?? ""]);

/** Les directives d'un bloc `User-Agent: <agent>` de ai.txt. */
function blocAiTxt(agent: string): string {
  const p = AI_TXT.split(/^User-Agent: /m).find((x) => x.split("\n")[0]?.trim() === agent);
  return p ?? "";
}

describe("ai-policy.json — même politique que ai.txt et robots.txt", () => {
  it("autorise l'entraînement, la citation, le RAG et l'indexation", () => {
    expect(POLITIQUE.training.allowed).toBe(true);
    expect(POLITIQUE.training.bots_disallowed).toEqual([]);
    expect(POLITIQUE.citation.allowed).toBe(true);
    expect(POLITIQUE.rag.allowed).toBe(true);
    expect(POLITIQUE.search_indexing.allowed).toBe(true);
  });

  it("chaque robot autorisé l'est aussi dans ai.txt, et n'a aucune règle propre dans robots.txt", () => {
    expect(POLITIQUE.search_indexing.bots_explicitly_allowed.length).toBeGreaterThan(0);
    for (const agent of POLITIQUE.search_indexing.bots_explicitly_allowed) {
      expect(blocAiTxt(agent), agent).toMatch(/ai-training: allow/);
      expect(blocAiTxt(agent), agent).not.toMatch(/disallow/);
      const propre = REGLES.find((r) => agentsRobots(r).includes(agent));
      expect(propre, `${agent} dans robots.txt`).toBeUndefined();
    }
  });

  it("chaque robot refusé l'est aussi dans ai.txt et dans robots.txt", () => {
    expect(POLITIQUE.search_indexing.bots_explicitly_disallowed.length).toBeGreaterThan(0);
    for (const agent of POLITIQUE.search_indexing.bots_explicitly_disallowed) {
      expect(blocAiTxt(agent), agent).toMatch(/ai-training: disallow/);
      const regle = REGLES.find((r) => agentsRobots(r).includes(agent));
      expect(regle, `${agent} dans robots.txt`).toBeDefined();
    }
  });

  it("n'annonce plus d'entraînement interdit", async () => {
    const texte = await GET().text();
    expect(texte).not.toMatch(/NOT allowed|without a written agreement/i);
  });
});
