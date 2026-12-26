// Console V10 : les liens « Chez les apporteurs » et « Interdits » ne sont montrés qu'à qui la page
// les servira.

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin" }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: h.role } }) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useSelectedLayoutSegments: () => [],
  usePathname: () => "/fr/secret/apporteurs",
}));

import Layout from "../layout";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(
    await Layout({ children: null, params: Promise.resolve({ adminPrefix: "secret" }) }),
  );

const CHEZ = "/fr/secret/apporteurs/chez-les-apporteurs";
const INTERDITS = "/fr/secret/apporteurs/interdits";

describe("layout apporteurs : les deux écrans de la console V10", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true"));
  afterEach(() => vi.unstubAllEnvs());

  it("administrateur : les deux liens", async () => {
    h.role = "admin";
    const html = await rendre();
    expect(html).toContain(CHEZ);
    expect(html).toContain(INTERDITS);
  });

  it.each(["editor", "reader", "secretaire", "responsable_qualite"])(
    "%s : aucun des deux",
    async (role) => {
      h.role = role;
      const html = await rendre();
      expect(html).not.toContain(CHEZ);
      expect(html).not.toContain(INTERDITS);
    },
  );

  it("interrupteur éteint : aucun des deux, même pour un administrateur", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "false");
    h.role = "admin";
    const html = await rendre();
    expect(html).not.toContain(CHEZ);
    expect(html).not.toContain(INTERDITS);
  });
});
