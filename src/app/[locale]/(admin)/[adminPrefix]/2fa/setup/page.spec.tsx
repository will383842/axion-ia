import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "u1" } })),
  authActivation: vi.fn(async () => null),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/admin-auth/actions", () => ({
  setup2FAStartAction: vi.fn(async () => ({ ok: false, error: "x" })),
  signOutAction: vi.fn(),
}));
vi.mock("./_v2/Setup2FAV2", () => ({ Setup2FAV2: () => null }));

import Page from "./page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ adminPrefix: "c" }) }));

afterEach(() => vi.unstubAllEnvs());

describe("écran d'activation : déconnexion", () => {
  it("obligation allumée : le bouton est toujours là", async () => {
    vi.stubEnv("ADMIN_2FA_OBLIGATOIRE", "true");
    expect(await rendre()).toContain("Se déconnecter");
  });

  it("obligation éteinte : pas de bouton", async () => {
    expect(await rendre()).not.toContain("Se déconnecter");
  });
});
