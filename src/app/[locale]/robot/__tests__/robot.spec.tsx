import { render, screen } from "@testing-library/react";
import { createElement, type AnchorHTMLAttributes } from "react";
import { describe, expect, it, vi } from "vitest";

import { EXCLUDED_FROM_INDEX } from "@/app/sitemap";

import { NOM_COMPLET, REFUS } from "../_v2027/contenu-2027";
import { Robot2027 } from "../_v2027/Robot2027";
import { generateMetadata } from "../page";

// next-intl ne se résout pas sous Vitest : son `Link` est remplacé par une simple ancre.
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    prefetch: _p,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => createElement("a", props),
}));

describe("page du robot de collecte", () => {
  it("donne le nom exact, les deux lignes de refus et l'adresse de contact", () => {
    const { container } = render(<Robot2027 />);
    const codes = [...container.querySelectorAll("pre code")].map((c) => c.textContent);
    expect(codes).toEqual([NOM_COMPLET, REFUS]);
    expect(REFUS).toBe("User-agent: AxionCRM\nDisallow: /");
    expect(screen.getByRole("link", { name: /contact@axion-ia\.com/ })).toHaveAttribute(
      "href",
      "mailto:contact@axion-ia.com",
    );
  });

  it("reste en noindex et hors du plan du site", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale: "fr" }) });
    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(EXCLUDED_FROM_INDEX).toContain("/robot");
  });
});
