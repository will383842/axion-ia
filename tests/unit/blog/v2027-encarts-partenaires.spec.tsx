/**
 * C51 : encarts partenaires (Systeme.io, parrainage Finom + BoursoBank) dans CorpsArticle2027, un test par gabarit.
 * Règles : Systeme.io jamais sur sélection ni comparatif ; jamais dans la colonne collante (`.a-som`) ;
 * carte de fin et barre mobile toujours là ; PARRAINAGE_BLOC=off retire tout.
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={String(p.src)} alt={String(p.alt)} />
  ),
}));
vi.mock("next/link", () => ({
  default: (p: { href: string; children?: ReactNode }) => <a href={p.href}>{p.children}</a>,
}));
vi.mock("@/components/content-gen/ArticleSources", () => ({ ArticleSources: () => null }));
vi.mock("@/components/content-gen/ArticleTransparencyBlock", () => ({
  ArticleTransparencyBlock: () => null,
}));
vi.mock("@/components/pages-2027/socle/CadrePage2027", () => ({
  CadrePage2027: (p: { children?: ReactNode }) => <div>{p.children}</div>,
}));
vi.mock("@/components/pages-2027/socle/FilAriane", () => ({ FilAriane: () => null }));
vi.mock("@/components/pages-2027/socle/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/pages-2027/socle/Section", () => ({ Section: () => null }));
vi.mock("@/components/pages-2027/socle/Titre", () => ({ Titre: () => <h1>t</h1> }));
vi.mock("../../../src/app/[locale]/blog/_v2027/commun", async (orig) => {
  const m = (await orig()) as Record<string, unknown>;
  return {
    ...m,
    Feuille2027: () => null,
    AppelFinal2027: () => <section data-test="appel-final" />,
  };
});

vi.mock("@/content/partenaires/offres", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/content/partenaires/offres")>();
  return {
    ...o,
    get OFFRES_PARRAINAGE() {
      return o.OFFRES_PARRAINAGE.map((x) =>
        x.id === "boursobank" ? { ...x, lien: "https://exemple.test/bourso" } : x,
      );
    },
  };
});

import {
  CorpsArticle2027,
  type PropsArticle2027,
} from "../../../src/app/[locale]/blog/_v2027/CorpsArticle";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";

const NOW = new Date("2026-12-20T12:00:00Z");
const paragraphe = (k: number) =>
  `<p>${Array.from({ length: 260 }, (_, i) => `mot${(i + k) % 97}`).join(" ")}</p>`;
const HTML =
  paragraphe(0) +
  Array.from(
    { length: 6 },
    (_, k) => `<h2 id="s${k}">Section ${k + 1}</h2>${paragraphe(k + 1)}`,
  ).join("");

const BASE: PropsArticle2027 = {
  titre: "Un titre",
  chapo: "Chapo",
  categorySlug: "blog-audits-ia",
  categorie: "Audit IA",
  publieLe: "2026-12-01",
  majLe: null,
  lecture: "5 min",
  auteur: { nom: "A B", href: "/equipe/a", role: "Fondateur", avatarUrl: "/a.png" },
  html: HTML,
  sommaire: [1, 2, 3, 4].map((i) => ({ anchor: `s${i}`, title: `Section ${i}` })),
  essentiel: null,
  photo: null,
  jsonLd: [],
  fil: [],
  sources: [],
  sourcesVerifiees: null,
  voisins: { prev: null, next: null },
  lies: [],
  markdown: null,
  complements: null,
  fin: null,
  maintenant: NOW,
};

const rendre = (gabarit: GabaritArticle): string =>
  renderToStaticMarkup(<CorpsArticle2027 {...BASE} gabarit={gabarit} />).replace(
    /<style[\s\S]*?<\/style>/g,
    "",
  );
const n = (h: string, motif: RegExp): number => (h.match(motif) ?? []).length;
const SY = /class="sy-enc"/g;
const FINOM = /class="pa-encart"/g;
const FIN = /class="pa-fin"/g;
const BARRE = /class="pa-barre/g;
const LIENS_SPONSO = /rel="sponsored nofollow noopener"/g;

const GABARITS: GabaritArticle[] = [
  "analyse",
  "guide",
  "comparatif",
  "selection",
  "cas",
  "definition",
  "faq",
  "chiffres",
];

afterEach(() => vi.unstubAllEnvs());

describe.each(GABARITS)("encarts partenaires, gabarit %s", (gabarit) => {
  const sansSysteme = gabarit === "selection" || gabarit === "comparatif";

  it("Systeme.io selon la règle, parrainage en duo, carte de fin, pas de barre mobile", () => {
    const h = rendre(gabarit);
    expect(n(h, SY)).toBe(sansSysteme ? 0 : 1);
    expect(n(h, FIN)).toBe(1);
    expect(n(h, BARRE)).toBe(0); // barre mobile retirée de cette PR (axe, pied de page)
    expect(n(h, FINOM) + n(h, FIN)).toBeGreaterThanOrEqual(1);
    expect(h).toContain("Finom");
    expect(h).toContain("BoursoBank");
    // un seul point d'ancrage « offres-parrainage » : l'encart du milieu OU la carte de fin
    expect(n(h, /id="offres-parrainage"/g)).toBe(1);
    expect(n(h, /href="#offres-parrainage"/g)).toBe(0);
  });

  it("jamais dans la colonne collante, et liens sponsorisés balisés", () => {
    const h = rendre(gabarit);
    const som = /<nav class="a-som"[\s\S]*?<\/nav>/.exec(h)?.[0] ?? "";
    expect(som).not.toBe("");
    expect(som).not.toMatch(/sy-enc|pa-encart|pa-fin|pa-barre/);
    // Sélection sans tableau : rien ne suit la liste, la carte de fin porte seule le parrainage.
    expect(n(h, LIENS_SPONSO)).toBeGreaterThanOrEqual(gabarit === "selection" ? 2 : 3);
  });

  it("PARRAINAGE_BLOC=off retire tous les encarts et laisse le corps entier", () => {
    vi.stubEnv("PARRAINAGE_BLOC", "off");
    const h = rendre(gabarit);
    expect(h).not.toMatch(/sy-enc|pa-encart|pa-fin|pa-barre|pa-ferme|Systeme\.io/);
    expect(n(h, /id="corps-article"/g)).toBe(1);
    expect(n(h, /<details class="a-sec[ "]/g)).toBe(6);
  });
});

describe("encarts partenaires, ordre et numérotation", () => {
  it("les six sections restent numérotées 1 à 6, une seule ouverte, avec les encarts intercalés", () => {
    const h = rendre("analyse");
    const nums = [...h.matchAll(/<span class="a-n" aria-hidden="true">(\d+)<\/span>/g)].map((m) =>
      Number(m[1]),
    );
    expect(nums).toEqual([1, 2, 3, 4, 5, 6]);
    expect(n(h, /data-first/g)).toBe(1);
    expect(h.indexOf("sy-enc")).toBeGreaterThan(h.indexOf('id="corps-article"'));
    expect(h.indexOf("pa-fin")).toBeGreaterThan(h.lastIndexOf("</details>") - 1);
  });
});
