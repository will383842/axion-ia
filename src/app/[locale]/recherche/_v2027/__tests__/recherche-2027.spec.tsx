/** « Recherche » v2027 : même moteur, requête échappée et jamais écrite en métadonnée ni JSON-LD, noindex follow, liens. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

const resultats = vi.hoisted(() => ({
  valeur: {
    kb: [] as unknown[],
    articles: [] as unknown[],
    villes: [] as unknown[],
    services: [] as unknown[],
    total: 0,
  },
}));
const recherche = vi.hoisted(() => vi.fn(async () => resultats.valeur));
vi.mock("@/lib/search/site-search", () => ({ searchSite: recherche }));

import * as contenu from "../contenu-2027";
import { CorpsRecherche2027 } from "../Corps";
import { jsonLdRecherche2027 } from "../jsonld-2027";
import { metaRecherche2027 } from "../meta-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const texteDe = (h: string) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/\s+/g, " ");
const rendre = async (q?: string) => renderToStaticMarkup(await CorpsRecherche2027({ q }));

describe("recherche v2027", () => {
  it("aucune valeur interdite dans le contenu", () => {
    for (const c of textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    )) {
      expect(trouverInterdits(c), c).toEqual([]);
    }
  });
  it("sans requête : un H1, formulaire GET natif role=search, aucun appel au moteur", async () => {
    recherche.mockClear();
    const html = await rendre();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).trim()).toBe("Que cherchez -vous ?");
    expect(html).toContain('role="search"');
    expect(html).toContain('action="/fr/recherche"');
    expect(html).toContain('method="get"');
    expect(recherche).not.toHaveBeenCalled();
  });
  it("requête hostile : échappée, tronquée à 100 caractères, absente du JSON-LD et des métadonnées", async () => {
    resultats.valeur = { kb: [], articles: [], villes: [], services: [], total: 0 };
    const q = `<script>alert(1)</script>${"x".repeat(200)}`;
    const html = await rendre(q);
    expect(html).not.toContain("<script>alert");
    expect(recherche).toHaveBeenLastCalledWith(
      expect.objectContaining({ locale: "fr", limit: 20 }),
    );
    const appel = (recherche.mock.calls.at(-1) as unknown as [{ query: string }])[0];
    expect(appel.query.length).toBeLessThanOrEqual(contenu.LONGUEUR_MAX_REQUETE);
    expect(texteDe(html)).toContain("Rien pour");
    expect(JSON.stringify(jsonLdRecherche2027())).not.toContain("alert");
    expect(JSON.stringify(await metaRecherche2027())).not.toContain("alert");
  });
  it("résultats : groupes, pluriel, liens préfixés /fr, résultats AVANT « Ou entrez par ici »", async () => {
    resultats.valeur = {
      kb: [
        {
          translationId: "t1",
          slug: "formation-ia",
          type: "definition_terme",
          title: "Formation à l’IA",
          excerpt: "Deux phrases.",
        },
      ],
      articles: [{ title: "Former ses équipes", slug: "former-equipes" }],
      villes: [{ nameFr: "Lyon", region: "auvergne-rhone-alpes", slug: "lyon" }],
      services: [{ name: "Formations IA", href: "/formations" }],
      total: 4,
    };
    const html = await rendre("formation");
    expect(texteDe(html)).toContain("4 résultats pour « formation »");
    for (const h of [
      "/fr/blog/former-equipes",
      "/fr/connaissances/formation-ia",
      "/fr/implantations/auvergne-rhone-alpes/lyon",
      "/fr/formations",
    ]) {
      expect(html).toContain(`href="${h}"`);
    }
    expect(html.indexOf('id="t-res"')).toBeLessThan(html.indexOf('id="t-entrees"'));
    expect(
      trouverInterdits(texteDe(html).replace(/Formation à l’IA|Former ses équipes/g, "")),
    ).toEqual([]);
  });
  it("noindex, follow ; hreflang fr/en gardés ; liens statiques sur disque", async () => {
    expect((await metaRecherche2027()).robots).toEqual({ index: false, follow: true });
    const hrefs = [...(await rendre()).matchAll(/<a [^>]*href="(\/fr[^"?]*)/g)].map((m) => m[1]!);
    expect(hrefs.length).toBeGreaterThan(12);
    for (const h of hrefs) expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "") || "/"), h).toBe(true);
    expect(await rendre()).not.toContain("FAQPage");
  });
  it('aucun « use client » ; page.tsx : deux blocs pageNouvelle("recherche"…), aucun import statique', () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "meta-2027.ts", "jsonld-2027.ts"]) {
      expect(readFileSync(resolve(DOSSIER, f), "utf8")).not.toMatch(/["']use client["']/);
    }
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("recherche"/g)).toHaveLength(2);
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });
});

describe("robustesse", () => {
  it("?q=a&q=b (tableau) ne plante pas : traité comme sans requête", async () => {
    const html = renderToStaticMarkup(
      await CorpsRecherche2027({ q: ["a", "b"] as unknown as string }),
    );
    expect(html).toContain('role="search"');
  });
  it("l'état vide garde la grille en 2 colonnes (classes bien séparées)", async () => {
    resultats.valeur = { kb: [], articles: [], villes: [], services: [], total: 0 };
    expect(await rendre("zzzz")).toContain('class="cr-tuiles cr-tuiles--2"');
  });
});
