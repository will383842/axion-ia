/** « Lien invalide » 2027 : les deux informations de la page actuelle sont conservées. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: vi.fn(async () => true) }));
vi.mock("@/i18n/navigation", () => ({
  Link: (p: { children: unknown }) => p.children,
}));
vi.mock("next/link", () => ({ default: (p: { children: unknown }) => p.children }));

import AccesInvalidePage from "./page";

describe("acces-invalide, clé allumée", () => {
  it("dit que le lien est valable 90 jours et renvoie vers l'organisme de formation", async () => {
    const html = renderToStaticMarkup((await AccesInvalidePage()) as never);
    expect(html).toContain("90 jours");
    expect(html).toContain("organisme de formation");
  });
});
