// @vitest-environment node
/**
 * P-ia-2 — une seule politique IA : robots.txt, ai.txt et ai-policy.json disent la même chose
 * (robots d'IA autorisés, entraînement compris ; seuls les scrapers parasites refusés).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

import robots from "@/app/robots";
import { GET as aiPolicy } from "@/app/.well-known/ai-policy.json/route";
import { GET as aiTxt } from "@/app/ai.txt/route";
import { AGENTS_IA_AUTORISES, BOTS_BLOQUES } from "@/lib/seo/robots-agents";

interface Politique {
  training: { allowed: boolean; bots_allowed: string[] };
  search_indexing: {
    bots_explicitly_allowed: string[];
    bots_explicitly_disallowed: string[];
  };
}

const politique = (await aiPolicy().json()) as Politique;
const texte = await aiTxt().text();

const regles = [robots().rules].flat();
const bloques = regles
  .filter((r) => [r.disallow ?? []].flat().includes("/"))
  .flatMap((r) => [r.userAgent ?? []].flat());

const agentsAiTxt = (directive: string): string[] =>
  texte
    .split(/^User-Agent: /m)
    .slice(1)
    .filter((bloc) => bloc.includes(directive))
    .map((bloc) => bloc.split("\n")[0]!.trim())
    .filter((agent) => agent !== "*");

describe("politique IA : trois fichiers, une seule réponse", () => {
  it("entraînement autorisé aux mêmes robots dans ai.txt et ai-policy.json", () => {
    expect(politique.training.allowed).toBe(true);
    expect([...politique.training.bots_allowed].sort()).toEqual(
      agentsAiTxt("ai-training: allow").sort(),
    );
    expect([...politique.training.bots_allowed].sort()).toEqual([...AGENTS_IA_AUTORISES].sort());
  });

  it("aucun robot annoncé autorisé n'est bloqué par robots.txt", () => {
    for (const agent of [
      ...politique.training.bots_allowed,
      ...politique.search_indexing.bots_explicitly_allowed,
    ]) {
      expect(bloques, agent).not.toContain(agent);
    }
  });

  it("les refus sont les mêmes dans les trois fichiers", () => {
    const attendus = [...BOTS_BLOQUES].sort();
    expect([...bloques].sort()).toEqual(attendus);
    expect([...politique.search_indexing.bots_explicitly_disallowed].sort()).toEqual(attendus);
    expect(agentsAiTxt("ai-training: disallow").sort()).toEqual(attendus);
  });
});
