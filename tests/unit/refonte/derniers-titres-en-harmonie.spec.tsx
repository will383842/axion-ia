/**
 * Derniers titres au style de l'accueil (REFONTE-410) : chaque titre de la page « Rejoindre l'équipe » garde son
 * accent en italique, et les titres droits du blog restent en police sans.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { PageRejoindre } from "@/components/recrutement/rejoindre/PageRejoindre";
import { composerPresenceRegions } from "@/lib/equipe/presence-par-region";

describe("page Rejoindre : titres", () => {
  const doc = new DOMParser().parseFromString(
    renderToStaticMarkup(<PageRejoindre presence={composerPresenceRegions([])} />),
    "text/html",
  );

  it("le H1 et chaque H2 portent les classes du socle et un accent en italique", () => {
    const titres = [...doc.querySelectorAll("h1, h2")];
    expect(titres).toHaveLength(9);
    for (const t of titres) {
      expect(t.className, t.textContent!).toContain("p27-h");
      expect(t.querySelectorAll("em.p27-acc"), t.textContent!).toHaveLength(1);
      expect(t.closest(".p27"), t.textContent!).not.toBeNull();
    }
  });
});

describe("blog : titres droits en police sans", () => {
  const DROITS =
    /\.(bl-ut|bl-ct|bl-ext|br-une b)(?![\w-])|\.bl-(rub|loin) b(?![\w-])|\.bl-(ess|prose) h[23](?![\w-])/;

  it.each(["blog", "blog-rubrique", "blog-facettes"])("%s.css", (nom) => {
    const css = readFileSync(`public/refonte/pages/${nom}.css`, "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    const fautes = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, sel, corps]) => DROITS.test(sel!) && corps!.includes("var(--font-serif"))
      .map(([, sel]) => sel!.trim());
    expect(fautes).toEqual([]);
  });
});
