/** Liste des challenges : la console dit quand le passage du matin a réussi (lot A9). Dates inventées. */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ dernier: null as Date | null, panne: false }));

vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  listerChallenges: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/surveillance-passages", () => ({
  lireDernierPassage: async () => {
    if (h.panne) throw new Error("redis muet");
    return h.dernier;
  },
}));

import ChallengesPage from "../page";

const rendre = async () =>
  renderToStaticMarkup(
    await ChallengesPage({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    }),
  ).replace(/&#x27;/g, "'");

beforeEach(() => {
  h.dernier = null;
  h.panne = false;
  vi.useFakeTimers({ now: new Date("2031-05-10T12:00:00Z") });
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("état du passage du matin", () => {
  it("aujourd'hui", async () => {
    h.dernier = new Date("2031-05-10T07:00:00Z");
    expect(await rendre()).toContain("Dernier passage du matin : aujourd'hui");
  });
  it("il y a trois jours", async () => {
    h.dernier = new Date("2031-05-07T07:00:00Z");
    expect(await rendre()).toContain("Dernier passage du matin : il y a 3 jours");
  });
  it("Redis illisible : « inconnu »", async () => {
    h.panne = true;
    expect(await rendre()).toContain("Dernier passage du matin : inconnu");
  });
});
