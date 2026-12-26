/** Les deux écrans de refus du portail portent un titre de niveau 1 (accessibilité). */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: vi.fn(async () => false) }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));

import AccesInvalidePage from "../acces-invalide/page";
import EnqueteLienNonReconnu from "../enquete/[token]/not-found";

it.each([
  ["accès invalide", AccesInvalidePage, "Lien invalide ou expiré"],
  ["enquête, lien non reconnu", EnqueteLienNonReconnu, "Ce lien n&#x27;est plus valide"],
] as const)("%s : un seul h1, à l'aspect inchangé", async (_nom, Page, titre) => {
  const html = renderToStaticMarkup(await Page());
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  expect(html).toContain(`<h1 class="text-sm font-semibold text-amber-800">${titre}</h1>`);
});
