/**
 * Finitions des pages de cas : la pagination courte du hub (sans page de cas orpheline), la marque insécable et le
 * pictogramme de la rentabilité.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));

import { HubCasConcrets, type DonneesHub } from "@/app/[locale]/cas-concrets/_v2027/Hub";
import { PageCas } from "@/app/[locale]/cas-concrets/_v2027/PageCas";
import { enrichiParId } from "@/lib/cas-concrets/chargeur-enrichis";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import { adresseListe, ordonnerSansVoisins, paginer } from "@/lib/cas-concrets/liste";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";

const hub = (page: number, pages: number) =>
  renderToStaticMarkup(
    <HubCasConcrets
      {...({
        vue: { filtres: {}, page, noms: [] },
        cartes: [],
        total: pages * 12,
        pages,
        groupes: [],
        parGain: {
          marges: 0,
          charges_de_personnel: 0,
          chiffre_d_affaires: 0,
          productivite: 0,
          rentabilite: 0,
        },
        dateModification: "2027-01-05",
      } satisfies DonneesHub)}
    />,
  );

const pagination = (html: string) => /<nav class="ch-pages"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";

/** Les numéros affichés, dans l'ordre ; « … » pour un saut. */
const numeros = (html: string) =>
  [...pagination(html).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) =>
    m[1]!
      .replace(/<span class="ch-sr">[^<]*<\/span>/g, "")
      .replace(/<[^>]+>/g, "")
      .trim(),
  );

describe("pagination du hub", () => {
  it("une seule page : aucune pagination", () => {
    expect(pagination(hub(1, 1))).toBe("");
  });

  it.each([
    [1, 3, ["1", "2", "3"]],
    [1, 4, ["1", "2", "3", "4"]],
    [3, 5, ["1", "2", "3", "4", "5"]],
    [1, 44, ["1", "2", "…", "23", "…", "44"]],
    [3, 44, ["1", "2", "3", "4", "…", "24", "…", "44"]],
    [4, 44, ["1", "2", "3", "4", "5", "…", "25", "…", "44"]],
    [22, 44, ["1", "…", "11", "…", "21", "22", "23", "…", "34", "…", "44"]],
    [43, 44, ["1", "…", "22", "…", "42", "43", "44"]],
    [44, 44, ["1", "…", "22", "…", "43", "44"]],
  ])("page %i sur %i", (page, pages, attendu) => {
    expect(numeros(hub(page, pages))).toEqual(attendu);
  });

  it("le saut est caché aux lecteurs d'écran ; précédente et suivante gardent rel", () => {
    const nav = pagination(hub(22, 44));
    expect(nav.match(/<li class="ch-saut" aria-hidden="true">…<\/li>/g)).toHaveLength(4);
    expect(nav).toMatch(/href="\/fr\/cas-concrets\/liste\/page-21"[^>]* rel="prev"/);
    expect(nav).toMatch(/href="\/fr\/cas-concrets\/liste\/page-23"[^>]* rel="next"/);
    expect(pagination(hub(1, 44))).not.toContain('rel="prev"');
    expect(pagination(hub(44, 44))).not.toContain('rel="next"');
  });

  it("44 pages : aucune n'est à plus de 8 clics de la première", () => {
    const adresses = new Map(
      Array.from({ length: 44 }, (_, i) => [`/fr${adresseListe({}, i + 1)}`, i + 1]),
    );
    const clics = new Map([[1, 0]]);
    const file = [1];
    while (file.length > 0) {
      const page = file.shift()!;
      for (const [, href] of pagination(hub(page, 44)).matchAll(/href="([^"]+)"/g)) {
        const p = adresses.get(href!);
        expect(p, href).toBeDefined();
        if (!clics.has(p!)) {
          clics.set(p!, clics.get(page)! + 1);
          file.push(p!);
        }
      }
    }
    expect(clics.size).toBe(44);
    expect(Math.max(...clics.values())).toBeLessThanOrEqual(8);
  });

  it("aucune page de cas orpheline : de lien en lien depuis le hub, toutes les pages de liste", () => {
    const cas = VAGUES.flatMap((v) => [...v.cas]).map((id) =>
      tousLesCas().find((c) => c.id === id)!,
    );
    const rang = ordonnerSansVoisins(cas);
    const pages = paginer(rang, 1)!.pages;
    const adresses = new Map(
      Array.from({ length: pages }, (_, i) => [`/fr${adresseListe({}, i + 1)}`, i + 1]),
    );
    const vues = new Set([1]);
    const file = [1];
    while (file.length > 0) {
      for (const [, href] of pagination(hub(file.shift()!, pages)).matchAll(/href="([^"]+)"/g)) {
        const p = adresses.get(href!);
        expect(p, href).toBeDefined();
        if (!vues.has(p!)) {
          vues.add(p!);
          file.push(p!);
        }
      }
    }
    expect(vues.size).toBe(pages);
    const lies = new Set(
      [...vues].flatMap((p) => paginer(rang, p)!.elements.flatMap((c) => (c ? [c.id] : []))),
    );
    expect(lies.size).toBe(cas.length);
  });
});

describe("page de cas : finitions d'affichage", () => {
  const cas = tousLesCas().find((c) => c.gain_principal === "rentabilite" && enrichiParId(c.id))!;
  const html = renderToStaticMarkup(
    <PageCas
      cas={cas}
      dates={{ publication: "2027-01-05", modification: "2027-01-05" }}
      proches={[]}
      enrichi={enrichiParId(cas.id)}
    />,
  );

  it("« Axion-IA.com » est insécable à l'écran, sans caractère ajouté au texte ni au JSON-LD", () => {
    expect(html).toContain('<span class="cc-marque">d&#x27;Axion-IA.com</span>');
    // Aucun trait d'union insécable, liant ni espace sans chasse nulle part.
    expect(html).not.toMatch(/[‑⁠​]/);
    const jsonLd = [...html.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)]
      .map((m) => m[1])
      .join("");
    expect(jsonLd).not.toContain("cc-marque");
  });

  it("téléphone : la mention du gabarit Marges a sa propre ligne, au-dessus du dessin", () => {
    const css = readFileSync("public/refonte/pages/cas-concret.css", "utf8");
    expect(css).toMatch(
      /\.p27\.cc--compte \.cc-hero \.cc-exemple,[^{}]*\{\s*grid-row: 5;\s*align-self: start;/,
    );
    expect(css).toMatch(/\.p27\.cc--compte \.cc-hero \.cc-visuel,[^{}]*\{\s*grid-row: 6;/);
  });

  it("le pictogramme de la rentabilité est un euro", () => {
    expect(html).toContain('d="M18 6a7.5 7.5 0 1 0 0 12M4 10h10M4 14h10"');
    expect(html).not.toContain("M12 3v18");
  });
});
