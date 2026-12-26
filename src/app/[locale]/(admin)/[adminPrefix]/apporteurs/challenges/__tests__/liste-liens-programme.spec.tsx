/** Liste des challenges : les liens vers « État du programme » et « Réglages » (§ 3). */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin" }));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  listerChallenges: async () => [],
}));

import ChallengesPage from "../page";

const rendre = async () =>
  renderToStaticMarkup(
    await ChallengesPage({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    }),
  );

beforeEach(() => {
  h.role = "admin";
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("liens vers l'état du programme et les réglages", () => {
  it("montrés à qui ouvre la rubrique", async () => {
    const html = await rendre();
    expect(html).toContain('href="/fr/x/apporteurs/challenges/etat"');
    expect(html).toContain('href="/fr/x/apporteurs/challenges/reglages"');
  });

  it("absents pour le lecteur et le rédacteur, qui voient pourtant la liste", async () => {
    for (const role of ["reader", "editor"]) {
      h.role = role;
      const html = await rendre();
      expect(html).toContain("Challenges des apporteurs");
      expect(html).not.toMatch(/challenges\/(etat|reglages)/);
    }
  });

  it("absents tant que les niveaux sont éteints : les pages sont introuvables", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    expect(await rendre()).not.toMatch(/challenges\/(etat|reglages)/);
  });
});
