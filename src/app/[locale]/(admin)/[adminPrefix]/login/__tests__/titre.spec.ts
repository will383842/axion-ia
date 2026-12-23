/** L'onglet de la page de connexion dit « Connexion », sur le bon préfixe seulement. */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({ auth: vi.fn(async () => null) }));
vi.mock("../LoginForm", () => ({ LoginForm: () => null }));

import { generateMetadata } from "../page";

const titre = async (adminPrefix: string) =>
  (await generateMetadata({ params: Promise.resolve({ adminPrefix }) })).title;

describe("titre de la page de connexion de la console", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("bon préfixe : « Connexion »", async () => {
    vi.stubEnv("ADMIN_URL_PREFIX", "console-secrete");
    expect(await titre("console-secrete")).toBe("Connexion");
  });

  it("mauvais préfixe : aucun titre posé (la 404 garde celui du layout)", async () => {
    vi.stubEnv("ADMIN_URL_PREFIX", "console-secrete");
    expect(await titre("autre")).toBeUndefined();
  });
});
