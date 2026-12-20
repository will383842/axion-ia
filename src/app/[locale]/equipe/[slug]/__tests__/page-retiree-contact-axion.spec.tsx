import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import EquipePageRetiree, { metadata } from "../not-found";

describe("404 d'une page de l'équipe retirée", () => {
  const html = renderToStaticMarkup(<EquipePageRetiree />);

  it("message simple et bouton vers le formulaire d'Axion-IA.com", () => {
    expect(html).toContain(
      "Cette page n&#x27;est plus en ligne. Écrivez directement à Axion-IA.com",
    );
    expect(html).toContain('href="/contact?depuis=equipe"');
  });

  it("aucun nom, aucune raison du départ", () => {
    expect(html).not.toMatch(/résili|retrait|bloqu|démission|apporteur|commission/i);
  });

  it("noindex, nofollow conservé", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
