import { beforeAll, describe, expect, it } from "vitest";
import { BOTS_BLOQUES } from "@/lib/seo/robots-agents";
import { GET } from "@/app/.well-known/ai-policy.json/route";

describe("ai-policy.json : robots d'IA autorisés", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- corps JSON de la route
  let p: any;
  beforeAll(async () => {
    p = await GET().json();
  });
  it("entraînement autorisé, GPTBot / ClaudeBot / Google-Extended jamais interdits", () => {
    expect(p.training.allowed).toBe(true);
    expect(p.training.bots_disallowed).toBeUndefined();
    for (const b of ["GPTBot", "ClaudeBot", "Google-Extended"]) {
      expect(p.training.bots_allowed).toContain(b);
      expect(p.search_indexing.bots_explicitly_disallowed).not.toContain(b);
    }
  });
  it("les seuls interdits sont BOTS_BLOQUES", () => {
    expect(p.search_indexing.bots_explicitly_disallowed).toEqual([...BOTS_BLOQUES]);
  });
});
