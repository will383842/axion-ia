/**
 * Fil d'Ariane — les clés React ne ressemblent pas à des adresses.
 *
 * Une clé sort telle quelle dans la charge RSC de la page servie : une clé
 * `<href>-<rang>` est prise par les moteurs pour une adresse, qui n'existe pas.
 * Les clés ne figurent pas dans le HTML statique : on les lit donc aussi dans
 * l'arbre d'éléments rendu par le composant.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Breadcrumbs } from "@/components/nav/Breadcrumbs";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fr",
  getTranslations: async () => (cle: string) => cle,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const MAILLONS = [
  { href: "/sites-web-augmentes", label: "Sites web" },
  { href: "/sites-web-augmentes/par-ville", label: "Par ville" },
  { href: "/sites-web-augmentes/par-ville/saint-germain-en-laye", label: "Saint-Germain" },
];

function cles(noeud: ReactNode): string[] {
  if (Array.isArray(noeud)) return noeud.flatMap(cles);
  if (!isValidElement<{ children?: ReactNode }>(noeud)) return [];
  return [...(noeud.key === null ? [] : [noeud.key]), ...cles(noeud.props.children)];
}

describe.each(["v1", "v2"] as const)("fil d'Ariane %s : clés sans chemin", (variante) => {
  it("ne rend aucune chaîne « <href>-<chiffre> »", async () => {
    const arbre = await Breadcrumbs({ items: MAILLONS, variante });
    const html = renderToStaticMarkup(arbre);

    for (const { href } of MAILLONS) {
      expect(html).not.toMatch(new RegExp(`${href}-\\d`));
    }
    // « Accueil » + les 3 maillons.
    expect(cles(arbre)).toHaveLength(4);
    for (const cle of cles(arbre)) expect(cle).not.toContain("/");
  });
});

describe("fil d'Ariane : source", () => {
  it("ne fabrique aucune clé à partir de item.href", () => {
    const source = readFileSync(join(process.cwd(), "src/components/nav/Breadcrumbs.tsx"), "utf8");
    expect(source).not.toMatch(/key=\{[^}\n]*item\.href/);
  });
});
