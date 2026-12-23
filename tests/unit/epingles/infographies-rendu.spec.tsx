import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { IDENTITE_LEGALE } from "../../../src/lib/identite-legale-ssot";
import { preparerInfographie } from "../../../src/server/epingles/affichage";
import { ligneMaison, ligneTiers, ligneWilliams } from "./fixtures-affichage";

const lire = vi.fn();
vi.mock("@/server/epingles/lecture-page", () => ({
  lireInfographiesDeLaPage: (...a: unknown[]) => lire(...a),
}));

async function rendre(props: { chemin: string; locale?: string }): Promise<string> {
  const { InfographiesDeLaPage } =
    await import("../../../src/components/epingles/InfographiesDeLaPage");
  const el = await InfographiesDeLaPage(props);
  return renderToStaticMarkup(el as never);
}

const CHEMIN = "/fr/secteurs/btp_immobilier";
const maison = () => preparerInfographie(ligneMaison())!;
const tiers = () => preparerInfographie(ligneTiers({ visuelId: "vis_tiers" }))!;
const williams = () => preparerInfographie(ligneWilliams({ visuelId: "vis_will" }))!;

beforeEach(() => lire.mockReset());

describe("InfographiesDeLaPage : rien si vide", () => {
  it("aucune image : AUCUN octet (pas même le titre) — la page est strictement inchangée", async () => {
    lire.mockResolvedValue([]);
    expect(await rendre({ chemin: CHEMIN })).toBe("");
  });

  it("page non française : aucun octet, sans même lire la base", async () => {
    lire.mockResolvedValue([maison()]);
    expect(await rendre({ chemin: CHEMIN, locale: "en" })).toBe("");
    expect(lire).not.toHaveBeenCalled();
  });
});

describe("InfographiesDeLaPage : structure conforme (plan § 3.1 et § 4.4)", () => {
  let html = "";
  beforeEach(async () => {
    lire.mockResolvedValue([maison()]);
    html = await rendre({ chemin: CHEMIN });
  });

  it("section titrée « Infographies » reliée par aria-labelledby", () => {
    expect(html).toMatch(/<section[^>]*aria-labelledby="infographies-titre"/);
    expect(html).toMatch(/<h2[^>]*id="infographies-titre"[^>]*>Infographies<\/h2>/);
  });

  it("figure marquée `data-epingle`, image du banc d'images, différée, au ratio réservé", () => {
    expect(html).toContain('data-epingle="vis_0b8e1c2d"');
    const img = /<img[^>]*>/.exec(html)![0];
    expect(img).toContain("/image-bank/");
    expect(img).toContain('loading="lazy"');
    expect(img).toContain('decoding="async"');
    expect(img).toContain('width="1000"');
    expect(img).toContain('height="1500"');
    expect(img).toMatch(/style="[^"]*height:auto/);
    expect(img).toContain('sizes="(max-width: 768px) 100vw, 480px"');
    expect(img).toMatch(/alt="Infographie verticale/);
    expect(img.toLowerCase()).not.toMatch(/fetchpriority|priority/);
  });

  it("srcSet aux largeurs réelles (640w, 960w), jamais 1000w ni 1200w", () => {
    const img = /<img[^>]*>/.exec(html)![0];
    expect(img).toMatch(/srcSet="[^"]*640w[^"]*960w"/i);
    expect(img).not.toMatch(/1000w|1200w/);
  });

  it("légende et crédit « maison » : raison sociale du SSOT, licence CC BY 4.0 cliquable", () => {
    const cap = /<figcaption[\s\S]*?<\/figcaption>/.exec(html)![0];
    expect(cap).toContain("Chiffrer un chantier sans y passer la soirée");
    expect(cap).toContain(IDENTITE_LEGALE.legalName);
    expect(cap).toContain("CC BY 4.0");
    expect(cap).toContain('href="https://creativecommons.org/licenses/by/4.0/"');
  });

  it("le texte de l'infographie est en HTML sous la figure", () => {
    expect(html).toMatch(/<\/figure>[\s\S]*Métré[\s\S]*Chiffrage[\s\S]*Devis envoyé/);
  });

  it("un JSON-LD ImageObject complet par image, avec son @context", () => {
    const blocs = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(blocs).toHaveLength(1);
    const o = JSON.parse(blocs[0]![1]!);
    expect(o["@context"]).toBe("https://schema.org");
    expect(o["@type"]).toBe("ImageObject");
    expect(o["@id"]).toMatch(/#infographie-vis_0b8e1c2d$/);
  });

  it("sans texte d'infographie : pas de bloc de texte vide", async () => {
    lire.mockResolvedValue([preparerInfographie(ligneMaison({ texteInfographie: null }))!]);
    expect(await rendre({ chemin: CHEMIN })).not.toContain("texte-infographie");
  });
});

describe("InfographiesDeLaPage : crédit selon la source", () => {
  it("fond de tiers : photographe et Unsplash en LIENS, mise en page de la société, jamais CC BY", async () => {
    lire.mockResolvedValue([tiers()]);
    const html = await rendre({ chemin: CHEMIN });
    const cap = /<figcaption[\s\S]*?<\/figcaption>/.exec(html)![0];
    expect(cap).toMatch(
      /Photo\s*:\s*<a[^>]*href="https:\/\/unsplash\.com\/@camilledurand"[^>]*>Camille Durand<\/a>/,
    );
    expect(cap).toMatch(/<a[^>]*href="https:\/\/unsplash\.com\/photos\/abc123"[^>]*>Unsplash<\/a>/);
    expect(cap).toContain("mise en page");
    expect(cap).toContain(IDENTITE_LEGALE.legalName);
    expect(html).not.toContain("CC BY");
    expect(html).not.toContain("creativecommons.org");
  });

  it("photo de Williams : tous droits réservés, pas de CC BY, `about` dans le JSON-LD", async () => {
    lire.mockResolvedValue([williams()]);
    const html = await rendre({ chemin: "/fr/a-propos" });
    const cap = /<figcaption[\s\S]*?<\/figcaption>/.exec(html)![0];
    expect(cap).toContain("tous droits réservés");
    expect(html).not.toContain("CC BY");
    expect(html).not.toContain("creativecommons.org");
    expect(html).toContain('"about":{"@id"');
  });

  it("les liens externes portent rel noopener noreferrer", async () => {
    lire.mockResolvedValue([tiers()]);
    const html = await rendre({ chemin: CHEMIN });
    for (const a of html.matchAll(/<a [^>]*href="https:\/\/(?:unsplash|creativecommons)[^>]*>/g))
      expect(a[0]).toContain('rel="noopener noreferrer"');
  });
});

describe("InfographiesDeLaPage : plusieurs images", () => {
  it("une figure et un JSON-LD par image, dans l'ordre reçu, marqueur `#index` au-delà de la première", async () => {
    const a = maison();
    const b = preparerInfographie(ligneMaison({ index: 1 }))!;
    lire.mockResolvedValue([a, b]);
    const html = await rendre({ chemin: CHEMIN });
    expect([...html.matchAll(/<figure /g)]).toHaveLength(2);
    expect([...html.matchAll(/application\/ld\+json/g)]).toHaveLength(2);
    expect(html).toContain('data-epingle="vis_0b8e1c2d#1"');
  });

  it("le texte venu de la base est échappé (pas de HTML injecté)", async () => {
    lire.mockResolvedValue([
      preparerInfographie(ligneMaison({ texteInfographie: "<script>alert(1)</script>\n\nSuite" }))!,
    ]);
    const html = await rendre({ chemin: CHEMIN });
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("&lt;script&gt;");
  });
});
