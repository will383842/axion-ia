// « Données structurées » : même public que l'écran « Visibilité » (un lecteur est refusé).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const gardePage = vi.fn();
const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn(async () => null) }));
vi.mock("@/server/auth/garde-page", () => ({ gardePage: (...a: unknown[]) => gardePage(...a) }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenConfig: { findUnique } } }));

import Page from "../donnees-structurees/page";

const props = { params: Promise.resolve({ locale: "fr", adminPrefix: "admin" }) };

describe("page Données structurées : accès", () => {
  beforeEach(() => {
    gardePage.mockReset();
    findUnique.mockClear();
  });

  it("un lecteur est refusé, sans aucune lecture", async () => {
    gardePage.mockResolvedValue({ autorise: true, role: "reader", peutEcrire: false });
    const html = renderToStaticMarkup(await Page(props));
    expect(html).toContain("réservé aux administrateurs et aux éditeurs");
    expect(findUnique).not.toHaveBeenCalled();
  });

  it.each(["super_admin", "admin", "editor"])("%s ouvre l'écran", async (role) => {
    gardePage.mockResolvedValue({ autorise: true, role, peutEcrire: true });
    const html = renderToStaticMarkup(await Page(props));
    expect(html).toContain("Données structurées");
    expect(findUnique).toHaveBeenCalledOnce();
  });
});
