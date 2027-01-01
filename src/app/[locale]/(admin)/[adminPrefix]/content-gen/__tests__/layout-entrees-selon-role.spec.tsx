/** Entrée « + Nouvelle campagne » du générateur : montrée seulement aux rôles qui peuvent lancer. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());

vi.mock("@/auth", () => ({ auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenConfig: { findMany: async () => [] } } }));
vi.mock("@/server/content-gen/alertes-budget-lecture", () => ({
  lireBannieresBudget: async () => [],
}));

import ContentGenLayout from "../layout";

async function rendre(role: string | null): Promise<string> {
  auth.mockResolvedValue(role === null ? null : { user: { role } });
  return renderToStaticMarkup(
    await ContentGenLayout({
      children: <p>page</p>,
      params: Promise.resolve({ locale: "fr", adminPrefix: "pfx" }),
    }),
  );
}

const LIEN = "/fr/pfx/contenus/campagnes?nouvelle=1#nouvelle";

describe("entrées du générateur selon le rôle", () => {
  it.each(["super_admin", "admin", "editor"])("%s voit « Nouvelle campagne »", async (role) => {
    expect(await rendre(role)).toContain(LIEN);
  });

  it.each(["reader", "secretaire", "responsable_qualite", "formateur", null])(
    "%s ne la voit pas, la page reste lisible",
    async (role) => {
      const html = await rendre(role);
      expect(html).not.toContain(LIEN);
      expect(html).toContain("<p>page</p>");
    },
  );
});
