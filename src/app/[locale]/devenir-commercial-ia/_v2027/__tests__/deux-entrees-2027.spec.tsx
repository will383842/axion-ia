/**
 * `/devenir-commercial-ia` et `/apporteur-affaires` sont toutes deux ouvertes à Google : leurs corps ne doivent pas se
 * répéter. On compare les suites de 5 mots, hors boutons, mentions, dessins, fil d'Ariane et pied légal.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";

import { CorpsLandingApporteurs2027 } from "../Corps";
import { PageAnnexeApporteurs2027 } from "../PageAnnexe";

/** Boutons, mentions (prudence, « à titre indicatif » des cartes, statut de pied), dessins et habillage. */
const HORS_COMPARAISON =
  "script, style, svg, nav, footer, .p27-btn, .lap-prudence, .lap-ud-mention, .lap-src";

const analyser = (html: string) => new DOMParser().parseFromString(html, "text/html");

function mots(doc: Document): string[] {
  const corps = doc.body.cloneNode(true) as HTMLElement;
  for (const e of corps.querySelectorAll(HORS_COMPARAISON)) e.remove();
  // Une espace entre deux éléments voisins, sinon leurs mots se collent.
  const textes: string[] = [];
  const marcher = (n: Node) => {
    if (n.nodeType === 3) textes.push(n.textContent ?? "");
    else n.childNodes.forEach(marcher);
  };
  marcher(corps);
  return (
    textes
      .join(" ")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

function suites(m: ReadonlyArray<string>): Set<string> {
  return new Set(m.slice(4).map((_, i) => m.slice(i, i + 5).join(" ")));
}

const principale = analyser(renderToStaticMarkup(CorpsLandingApporteurs2027()));
const apporteur = analyser(
  renderToStaticMarkup(
    PageAnnexeApporteurs2027({
      locale: "fr",
      annexe: "facebook",
      Mesure: () => null,
      Coquille: TunnelFacebookShell,
    }),
  ),
);
const h1 = (d: Document) => d.querySelector("h1")!.textContent!.replace(/\s+/g, " ").trim();

describe("les deux pages d'entrée ouvertes à Google", () => {
  it("n'ont pas le même h1", () => {
    expect(h1(apporteur).toLowerCase()).not.toBe(h1(principale).toLowerCase());
    expect(h1(apporteur)).not.toContain(h1(principale));
  });

  it("moins de 20 % de suites de 5 mots en commun, dans les deux sens", () => {
    const a = suites(mots(principale));
    const b = suites(mots(apporteur));
    expect(Math.min(a.size, b.size)).toBeGreaterThan(300);
    const communes = [...a].filter((s) => b.has(s)).length;
    expect(communes / a.size).toBeLessThan(0.2);
    expect(communes / b.size).toBeLessThan(0.2);
  });

  it("aucun intertitre commun", () => {
    const titres = (d: Document) =>
      [...d.querySelectorAll("h1, h2, h3")].map((t) => t.textContent!.replace(/\s+/g, " ").trim());
    const deLaPrincipale = new Set(titres(principale));
    expect(titres(apporteur).filter((t) => deLaPrincipale.has(t))).toEqual([]);
  });

  it("la page des apporteurs dit dès le haut : indépendant, pas un poste de commercial", () => {
    const haut = apporteur.querySelector(".lap-hero-t")!.textContent!.toLowerCase();
    expect(haut).toContain("apporteur d’affaires indépendant");
    expect(haut).toContain("pas un poste de commercial");
  });

  it("la page des apporteurs n'emploie aucune des formules écartées", () => {
    const t = mots(apporteur).join(" ");
    expect(t).not.toMatch(
      /qualiopi|certifi|garanti|conforme|obligatoire|sans effort|booster|revenu promis|chez vous|diagnostic ia|\btpe\b|\bpme\b/,
    );
    const corps = apporteur.body.cloneNode(true) as HTMLElement;
    for (const e of corps.querySelectorAll("style, script")) e.remove();
    expect(corps.textContent).not.toContain("!");
    expect(corps.textContent).not.toMatch(/Axion-IA(?!\.com)/);
  });
});
