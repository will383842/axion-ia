/**
 * Une fiche d'audience « client » reste listée dans « Mes ressources », mais SANS lien :
 * sa page publique répond 404. Les fiches publiques gardent le leur.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ nouvelle: vi.fn(), findMany: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { email: "a@exemple-fictif.fr" } }) }));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: m.nouvelle }));
vi.mock("@/lib/prisma", () => ({ prisma: { knowledgeEntry: { findMany: m.findMany } } }));
vi.mock("@/features/admin-auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/components/layout/Section", () => ({
  Section: ({ children }: { children?: React.ReactNode }) => <section>{children}</section>,
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));

import MesRessourcesPage from "../page";

const fiche = (id: string, audience: string) => ({
  id,
  type: "help_article",
  audience,
  publishedAt: new Date("2026-01-01T00:00:00Z"),
  translations: [{ slug: `fiche-${id}`, title: `Titre ${id}`, excerpt: `Extrait ${id}` }],
});

const rendre = async () =>
  renderToStaticMarkup(await MesRessourcesPage({ params: Promise.resolve({ locale: "fr" }) }));

describe("« Mes ressources » : fiche client", () => {
  beforeEach(() => {
    m.findMany.mockResolvedValue([fiche("ouverte", "public"), fiche("reservee", "client")]);
  });

  it.each([
    ["habillage actuel", false],
    ["habillage 2027", true],
  ])("%s : listée avec titre et extrait, sans lien", async (_nom, nouvelle) => {
    m.nouvelle.mockResolvedValue(nouvelle);
    const html = await rendre();
    expect(html).toContain("Titre reservee");
    expect(html).toContain("Extrait reservee");
    expect(html).not.toMatch(/href="[^"]*fiche-reservee"/);
    expect(html).toMatch(/href="[^"]*fiche-ouverte"/);
  });
});
