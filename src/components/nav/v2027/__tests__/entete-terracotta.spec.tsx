/**
 * L'en-tête RESTE ORANGE (décision de Williams, 2026-11-11 : « que le header reste orange, et surtout pas blanc »),
 * confirmée par la maquette v5 validée le 09/12/2026. Ce fichier verrouille, sur le HTML RENDU et sur la feuille
 * `nav-v5.css` qui le met en page :
 *
 *   1. la barre est `terracotta` (fond, filet `terracotta-deep`), et sa sentinelle `data-tone="terracotta"` dit vrai ;
 *   2. les entrées posées sur la barre sont en ivoire (`mocha-fg` : 5,24:1), jamais en texte sombre ;
 *   3. « Réserver un appel » est une pilule ivoire à texte `terracotta-deep` (jamais orange sur orange) ;
 *   4. les panneaux et le menu téléphone, eux, sont CLAIRS ; le focus est visible, le mouvement réduit respecté ;
 *   5. aucun hex dans la feuille : tout passe par les jetons de la charte.
 *
 * Les rapports de contraste sont mesurés par `scripts/check-contrast.ts`.
 */
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

type Href = string | { pathname: string; query?: Record<string, string> };

function versUrl(href: Href): string {
  if (typeof href === "string")
    return href.startsWith("/") ? `/fr${href === "/" ? "" : href}` : href;
  const q = href.query ? `?${new URLSearchParams(href.query).toString()}` : "";
  return `/fr${href.pathname === "/" ? "" : href.pathname}${q}`;
}

vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => "fr"),
  getTranslations: vi.fn(async () => (k: string) => k),
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  Link: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: Href;
    children: ReactNode;
    prefetch?: boolean;
    [k: string]: unknown;
  }) => (
    <a href={versUrl(href)} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    width,
    height,
  }: {
    src: string;
    alt: string;
    width: number;
    height: number;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} />
  ),
}));
vi.mock("../MobileNav", () => ({
  MobileNav: ({ children, pied }: { children: ReactNode; pied: ReactNode }) => (
    <div data-tiroir="">
      {children}
      {pied}
    </div>
  ),
}));

import { HeaderV2027 as Header } from "../HeaderV2027";

let doc: Document;
/** La feuille, compactée (la mise en forme de Prettier ne doit pas faire rougir une garde de contenu). */
const css = readFileSync("src/components/nav/v2027/nav-2027.css", "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/\s*([{};,])\s*/g, "$1")
  .replace(/:\s+/g, ":")
  .replace(/;\}/g, "}");

beforeAll(async () => {
  const html = renderToStaticMarkup(await Header());
  doc = new DOMParser().parseFromString(html, "text/html");
});

/** Le bloc d'une règle de la feuille compactée : `.nv-hd` → son contenu (hors requêtes média). */
function regle(selecteur: string): string {
  const m = new RegExp(`(?:^|\\})${selecteur.replace(/[.]/g, "\\.")}\\{([^}]*)\\}`).exec(css);
  return m?.[1] ?? "";
}

describe("la barre de l'en-tête est orange", () => {
  it("🔴 fond `terracotta`, filet `terracotta-deep`, jamais ivoire ni blanc", () => {
    const barre = regle(".nv-hd");
    expect(barre).toContain("background:var(--color-terracotta)");
    expect(barre).toContain("border-bottom:1px solid var(--color-terracotta-deep)");
    expect(barre).not.toMatch(/background:var\(--color-(?:bg|paper|sand)\)/);
    expect(barre).toContain("position:sticky");
  });

  it("la sentinelle `data-tone` dit la couleur réelle, et la barre porte la classe de la feuille", () => {
    const header = doc.querySelector("header");
    expect(header?.getAttribute("data-tone")).toBe("terracotta");
    expect(header?.getAttribute("class")).toBe("nv-hd");
    expect(header?.getAttribute("data-chrome")).toBe("entete-public");
  });

  it("🔴 les entrées de la barre sont en ivoire (`mocha-fg`), le survol en `terracotta-deep`", () => {
    expect(regle(".nv-hd")).toContain("--hd-fg:var(--color-mocha-fg)");
    expect(regle(".nv-hd")).toContain("--hd-hover:var(--color-terracotta-deep)");
    expect(regle(".nv-ni")).toContain("color:var(--hd-fg)");
    // La page courante est dite par `aria-current` ET par un soulignement (jamais la couleur seule).
    expect(css).toContain(".nv-ni[aria-current]::after");
    expect(doc.querySelectorAll("header nav > a.nv-ni, header nav button.nv-ni")).toHaveLength(5);
  });

  it("🔴 « Réserver un appel » : pilule ivoire à texte `terracotta-deep`, jamais orange sur orange", () => {
    const cta = regle(".nv-cta");
    expect(cta).toContain("background:var(--color-mocha-fg)");
    expect(cta).toContain("color:var(--color-terracotta-deep)");
    expect(cta).toContain("999px"); // pilule
    const btn = doc.querySelector("[data-cta='header-primary']");
    expect(btn?.getAttribute("class")).toContain("nv-cta");
    expect(btn?.getAttribute("href")).toBe("/fr/appel");
  });

  it("le focus est visible : anneau ivoire sur la barre, anneau sombre dans les panneaux", () => {
    expect(css).toMatch(/\.nv-hd :focus-visible\{outline:var\(--focus-ring-on-dark\)/);
    expect(css).toMatch(/\.nv-hd \.nv-panel :focus-visible\{outline:var\(--focus-ring\)/);
    expect(css).toMatch(/\.nv-drawer :focus-visible\{outline:var\(--focus-ring\)/);
  });

  it("le mouvement réduit coupe les transitions et les animations", () => {
    expect(css).toContain("@media (prefers-reduced-motion:reduce)");
    expect(css).toMatch(
      /prefers-reduced-motion:no-preference\)\{\.nv-dd\.nv-on \.nv-panel\{animation/,
    );
  });
});

describe("panneaux et menu téléphone : fond clair", () => {
  it("le panneau est blanc (`paper`), bordé, à ombre chaude", () => {
    const p = regle(".nv-panel");
    expect(p).toContain("background:var(--color-paper)");
    expect(p).toContain("var(--shadow-card)");
  });

  it("le menu téléphone est ivoire (`bg`), sa barre du haut reste orange", () => {
    expect(regle(".nv-drawer")).toContain("background:var(--color-bg)");
    expect(regle(".nv-d-top")).toContain("background:var(--color-terracotta)");
  });

  it("le bouton « Réserver un appel » du menu est fixe en bas du menu, dans le pied (zone de sécurité iPhone)", () => {
    expect(regle(".nv-d-foot")).toContain("env(safe-area-inset-bottom)");
    expect(regle(".nv-d-cta")).toContain("background:var(--color-terracotta)");
    expect(regle(".nv-d-cta")).toContain("min-height:56px");
  });
});

describe("feuille de la charte : aucun hex, aucun bleu", () => {
  it("🔴 aucune couleur hexadécimale en dur (garde `check-anti-hex`) — hors le tracé du trait à la main (URL encodée)", () => {
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
  });

  it("aucun jeton bleu (`--color-primary`, `info`) dans la feuille", () => {
    expect(css).not.toMatch(/--color-(?:primary|info)\b/);
  });
});

describe("le bouton « Menu » (posé sur la barre) est en ivoire", () => {
  it("bordure et texte `--hd-fg`, 44 px au moins", () => {
    const b = regle(".nv-m-menu");
    expect(b).toContain("border:1.5px solid var(--hd-fg)");
    expect(b).toContain("color:var(--hd-fg)");
    expect(b).toContain("min-height:44px");
  });
});
