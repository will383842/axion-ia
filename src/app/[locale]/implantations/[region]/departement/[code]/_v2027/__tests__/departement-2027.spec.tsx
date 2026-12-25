// Page département v2027 : seule la présentation change. Le h1, la phrase-réponse, les liens internes et le
// JSON-LD reçus de `page.tsx` sont rendus tels quels ; la feuille ne porte aucune couleur en dur.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...(r as object)}>
      {children}
    </a>
  ),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

import { phraseReponseDepartement, titreDepartement } from "@/lib/equipe/zone-departement";

import { CorpsDepartement2027, type PropsCorpsDepartement } from "../Corps";

const CODE = "38";
const PROPS: PropsCorpsDepartement = {
  code: CODE,
  nom: "Isère",
  titre: titreDepartement(CODE),
  phrase: phraseReponseDepartement(CODE, 0),
  region: { slug: "auvergne-rhone-alpes", nameFr: "Auvergne-Rhône-Alpes" },
  liste: [],
  proches: [],
  arrives: [{ slug: "camille", prenom: "Camille", ville: "Voiron" }],
  villes: [{ slug: "voiron", nameFr: "Voiron", region: "auvergne-rhone-alpes" }],
  limitrophes: [{ code: "73", nom: "Savoie", regionSlug: "auvergne-rhone-alpes" }],
  filAriane: [
    { href: "/implantations", label: "Implantations" },
    { href: "/implantations/auvergne-rhone-alpes", label: "Auvergne-Rhône-Alpes" },
    { href: "/implantations/auvergne-rhone-alpes/departement/38", label: "Isère" },
  ],
  jsonLd: [{ "@type": "ItemList", "@id": "https://axion-ia.com/fr/x#liste", numberOfItems: 0 }],
};

const html = renderToStaticMarkup(<CorpsDepartement2027 {...PROPS} />);
const texte = html
  .replace(/<script[\s\S]*?<\/script>/g, " ")
  .replace(/<style[\s\S]*?<\/style>/g, " ")
  .replace(/<[^>]*>/g, " ")
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, " ");

describe("page département v2027", () => {
  it("porte le marqueur de la refonte et la clé de la page", () => {
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="departement"');
  });

  it("un seul h1, mot pour mot celui de l'ancienne page", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
    expect(h1.replace(/<[^>]*>/g, "").replace(/&#x27;/g, "'")).toBe(titreDepartement(CODE));
  });

  it("la phrase-réponse est visible, sous le h1, et dit « partout en France »", () => {
    expect(html).toContain("data-reponse");
    expect(texte).toContain(phraseReponseDepartement(CODE, 0));
    expect(texte).toContain("partout en France");
  });

  it("garde les liens internes : région, département voisin, ville, équipe, fiche arrivée", () => {
    for (const href of [
      "/fr/implantations/auvergne-rhone-alpes",
      "/fr/implantations/auvergne-rhone-alpes/departement/73",
      "/fr/implantations/auvergne-rhone-alpes/voiron",
      "/fr/equipe",
      "/fr/equipe/camille",
    ]) {
      expect(html).toContain(`href="${href}"`);
    }
    expect(html).toContain("data-provisoires");
  });

  it("émet le JSON-LD reçu, et la carte de France commune du site", () => {
    expect(html).toContain("application/ld+json");
    expect(html).toContain("ItemList");
    expect(html).toContain("data-carte-france-unique");
  });

  it("aucun mot interdit, Grenoble jamais mis en avant, aucun prix", () => {
    expect(texte).not.toMatch(
      /Diagnostic IA|garanti|offert|Qualiopi|certifi|Aucun gain|Grenoble|€|Axion-IA(?!\.com)/i,
    );
  });

  it("la feuille de la page ne porte ni hex ni rgb, et tout est sous .p27", () => {
    const css = readFileSync(resolve("public/refonte/pages/departement.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    const ouvrantes = css
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.endsWith("{") && !/^(@|from|to|\d+%)/.test(l));
    expect(ouvrantes.length).toBeGreaterThan(50);
    expect(ouvrantes.filter((l) => !l.startsWith(".p27"))).toEqual([]);
  });
});
