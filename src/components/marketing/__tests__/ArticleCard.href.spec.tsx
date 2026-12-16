/**
 * Une carte d'article reçoit parfois un href déjà préfixé (`/fr/blog/x`), y compris
 * depuis des données enregistrées. Le `Link` next-intl préfixe lui-même : la carte
 * doit donc normaliser, sinon `/fr/fr/blog/x`.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: unknown }) => (
    <a href={`/fr${href}`} {...rest}>
      {children as never}
    </a>
  ),
}));

import { ArticleCard } from "../ArticleCard";

const rendu = (href: string) =>
  renderToStaticMarkup(<ArticleCard href={href} title="T" excerpt="E" />);

describe("ArticleCard href", () => {
  it("ne double pas le préfixe de langue", () => {
    expect(rendu("/fr/blog/mon-article")).toContain('href="/fr/blog/mon-article"');
    expect(rendu("/fr/blog/mon-article")).not.toContain("/fr/fr/");
  });
  it("laisse un href sans préfixe intact", () => {
    expect(rendu("/blog/mon-article")).toContain('href="/fr/blog/mon-article"');
  });
});
