/**
 * Encarts partenaires sur les pages de détail 2027 hors blog : connaissances, glossaire, cas concrets, comparatifs.
 * Une seule carte de fin, un Systeme.io au plus (zéro sur les comparatifs), une seule feuille, JSON-LD et texte
 * identiques avec et sans encarts, coupure `PARRAINAGE_BLOC=off`.
 * GARDE : débrancher la carte de fin d'un type (ou d'un des cinq gabarits de cas) fait rougir son essai.
 */
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { COMPARISONS } from "@/content/comparaisons";
import { ALL_GLOSSARY_TERMS_EXTENDED } from "@/content/glossary-extension";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import { enrichiParId } from "@/lib/cas-concrets/chargeur-enrichis";
import { gabaritDuGain } from "@/lib/cas-concrets/gabarits";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";
import { couperPourSysteme } from "@/lib/partenaires/placement";
import type { CasConcret } from "@/lib/cas-concrets/types";
import { PageCas } from "../../../src/app/[locale]/cas-concrets/_v2027/PageCas";
import { hauteurApresSysteme } from "../../../src/app/[locale]/cas-concrets/_v2027/blocs";
import { CorpsFiche2027 as Comparatif } from "../../../src/app/[locale]/comparaisons/[slug]/_v2027/Corps";
import { CorpsFiche2027 as Glossaire } from "../../../src/app/[locale]/glossaire/[slug]/_v2027/Corps";
import { CorpsConnaissance2027 } from "../../../src/app/[locale]/connaissances/[slug]/_v2027/CorpsFiche";

import { feuillesDe } from "../refonte/outils/eteint-allume";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={String(href)}>{children}</a>
  ),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/knowledge/public-fetch", () => ({ fetchPublicKbBySlug: async () => null }));
vi.mock("@/lib/knowledge/readers", () => ({ getServiceForEntrySlug: async () => "audit" }));
vi.mock("@/lib/knowledge/related-entries", () => ({ findRelatedKbEntries: async () => [] }));
vi.mock("@/server/content-gen/links/related-articles", () => ({
  findRelatedArticles: async () => [],
  segmentForArticleType: (t: string) => t,
}));

const NOW = new Date("2026-12-20T12:00:00Z");
const PARTENAIRES = "/refonte/pages/partenaires.css";
const LISIBLE = "/refonte/pages/partenaires-lisible.css";
const REL = "sponsored nofollow noopener";

const n = (h: string, motif: RegExp): number => (h.match(motif) ?? []).length;
const jsonLd = (h: string): string[] =>
  [...h.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
/** Les mots de la page, encarts et feuilles retirés : rien de la page ne doit manquer. */
const mots = (h: string): string =>
  h
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ")
    .replace(/<aside class="(?:pa-fin|sy-enc)"[\s\S]*?<\/aside>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const paragraphe = (k: number) =>
  `<p>${Array.from({ length: 260 }, (_, i) => `mot${(i + k) % 97}`).join(" ")}</p>`;
const CORPS_LONG =
  paragraphe(0) +
  Array.from({ length: 4 }, (_, k) => `<h2>Section ${k + 1}</h2>${paragraphe(k + 1)}`).join("");
const CORPS_COURT = "<p>Un texte court.</p><h2>Titre</h2><p>Une phrase.</p>";

const fiche = (body: string) => ({
  slug: "une-fiche",
  title: "Une fiche de connaissance",
  excerpt: "Le résumé de la fiche.",
  body,
  type: "guide",
  publishedAt: NOW,
  updatedAt: NOW,
  readingTime: 4,
  wordCount: 900,
  metaTitle: null,
  metaDescription: null,
});
const connaissance = async (body: string, excerpt?: string): Promise<ReactElement> =>
  CorpsConnaissance2027({
    entry: { ...fiche(body), ...(excerpt === undefined ? {} : { excerpt }) } as never,
    maintenant: NOW,
  });

const parId = new Map(tousLesCas().map((c) => [c.id, c]));
const VAGUE = VAGUES.flatMap((v) => [...v.cas]).map((id) => parId.get(id)!);
/** Un cas par gabarit : les cinq compositions posent chacune leurs encarts. */
const UN_PAR_GABARIT = [
  ...new Map(VAGUE.map((c) => [gabaritDuGain(c.gain_principal), c])).values(),
];
const pageCas = (cas: CasConcret): ReactElement => (
  <PageCas
    cas={cas}
    dates={{ publication: "2027-01-05", modification: "2027-01-05" }}
    proches={[]}
    enrichi={enrichiParId(cas.id)}
  />
);

/** Règles communes aux quatre types. `systeme` : nombre attendu d'encarts Systeme.io. */
async function verifier(rendre: () => Promise<ReactElement>, systeme: number): Promise<string> {
  const h = renderToStaticMarkup(await rendre());
  expect(n(h, /class="pa-fin"/g)).toBe(1);
  expect(n(h, /class="sy-enc"/g)).toBe(systeme);
  expect(n(h, /class="pa-encart"/g)).toBe(0);
  expect(n(h, /id="offres-parrainage"/g)).toBe(1);
  expect(feuillesDe(h).filter((f) => f === PARTENAIRES)).toHaveLength(1);
  // La retouche des tailles de texte suit la feuille des encarts, une fois elle aussi.
  expect(feuillesDe(h).filter((f) => f === LISIBLE)).toHaveLength(1);
  expect(feuillesDe(h).indexOf(LISIBLE)).toBeGreaterThan(feuillesDe(h).indexOf(PARTENAIRES));
  expect(h.indexOf(`data-feuille="${PARTENAIRES}"`)).toBeLessThan(h.indexOf('class="pa-pub"'));

  const sponsorises = [...h.matchAll(/<a [^>]*href="[^"]*(?:finom|boursobank|systeme\.io)[^>]*>/g)]
    .map((m) => m[0])
    .filter((a) => /class="(?:pa|sy)-btn/.test(a));
  expect(sponsorises).toHaveLength(2 + systeme);
  for (const a of sponsorises) expect(a).toContain(`rel="${REL}"`);
  for (const a of h.match(/<aside class="(?:pa-fin|sy-enc)"[^>]*>/g) ?? [])
    expect(a).toContain("data-nosnippet");
  expect(n(h, /Publicité ·/g)).toBeGreaterThanOrEqual(1 + systeme);

  vi.stubEnv("PARRAINAGE_BLOC", "off");
  const off = renderToStaticMarkup(await rendre());
  vi.unstubAllEnvs();
  expect(off.replace(/<style\b[\s\S]*?<\/style>/g, "")).not.toMatch(
    /pa-fin|sy-enc|pa-pub|pa-bande|offres-parrainage|Systeme\.io/,
  );
  expect(feuillesDe(off)).not.toContain(PARTENAIRES);
  // Les encarts n'entrent ni dans les données structurées, ni à la place d'un mot de la page.
  expect(jsonLd(h)).toEqual(jsonLd(off));
  expect(jsonLd(h).join("")).not.toMatch(/Finom|BoursoBank|Systeme\.io/);
  expect(mots(h)).toBe(mots(off));
  return h;
}

afterEach(() => vi.unstubAllEnvs());

describe("connaissances", () => {
  it("fiche longue : Systeme.io entre deux sections, puis la carte de fin après le texte", async () => {
    const h = await verifier(() => connaissance(CORPS_LONG), 1);
    expect(h.indexOf('class="sy-enc"')).toBeGreaterThan(h.indexOf("Section 1"));
    expect(h.indexOf('class="sy-enc"')).toBeLessThan(h.indexOf('class="pa-fin"'));
    expect(h.indexOf('class="pa-fin"')).toBeGreaterThan(h.indexOf("Section 4"));
    expect(h.indexOf('class="pa-fin"')).toBeLessThan(h.indexOf('class="ac-ia'));
    const aside = /<aside class="ac-aside"[\s\S]*$/.exec(h)?.[0] ?? "";
    expect(aside).not.toMatch(/pa-fin|sy-enc/);
  });

  it("fiche courte : carte de fin seule", async () => {
    await verifier(() => connaissance(CORPS_COURT), 0);
  });

  it("fiche vide : aucun encart", async () => {
    for (const corps of ["", "<p></p>", "<p> </p>"]) {
      const h = renderToStaticMarkup(await connaissance(corps, ""));
      expect(h, corps).not.toMatch(/class="pa-fin"|class="sy-enc"/);
    }
  });

  it("la coupe ne perd rien et laisse au moins une section avant", () => {
    const coupe = couperPourSysteme(CORPS_LONG)!;
    expect(coupe.join("")).toBe(CORPS_LONG);
    expect(coupe[0]).toContain("<h2>");
    expect(coupe[1].startsWith("<h2>")).toBe(true);
    expect(couperPourSysteme(CORPS_COURT)).toBeNull();
  });
});

describe("glossaire", () => {
  it.each(ALL_GLOSSARY_TERMS_EXTENDED.slice(0, 3).map((t) => t.slug))(
    "%s : carte de fin seule, avant les liens de fin",
    async (slug) => {
      const h = await verifier(async () => <Glossaire slug={slug} maintenant={NOW} />, 0);
      expect(h.indexOf('class="pa-fin"')).toBeLessThan(h.indexOf('id="suite"'));
    },
  );
});

describe("cas concrets", () => {
  it("les cinq gabarits sont couverts", () => {
    expect(UN_PAR_GABARIT).toHaveLength(5);
  });

  it("page courte : pas de Systeme.io", () => {
    const court = {
      ...UN_PAR_GABARIT[0]!,
      moyen: "Court.",
      etapes: ["Une étape."],
      validation_humaine: "Une personne valide.",
      questions: [],
    };
    expect(hauteurApresSysteme(court)).toBeLessThan(900);
  });

  it.each(UN_PAR_GABARIT.map((c) => [gabaritDuGain(c.gain_principal), c] as const))(
    "gabarit %s : Systeme.io avant le moyen, carte de fin avant les cas proches, sans montant",
    async (_gabarit, cas) => {
      const h = await verifier(async () => pageCas(cas), 1);
      expect(h.indexOf('class="sy-enc"')).toBeGreaterThan(h.indexOf('id="situation"'));
      expect(h.indexOf('class="sy-enc"')).toBeLessThan(h.indexOf('id="moyen"'));
      expect(h.indexOf('class="pa-fin"')).toBeGreaterThan(h.indexOf('id="moyen"'));
      expect(h.indexOf('class="pa-fin"')).toBeLessThan(h.indexOf('id="cas-proches"'));
      const carte = /<aside class="pa-fin"[\s\S]*?<\/aside>/.exec(h)![0];
      expect(carte).not.toMatch(/€|\boffert/i);
    },
  );
});

describe("comparatifs", () => {
  it.each(COMPARISONS.map((c) => c.slug))(
    "%s : carte de fin sans montant, jamais Systeme.io",
    async (slug) => {
      const h = await verifier(async () => <Comparatif slug={slug} maintenant={NOW} />, 0);
      expect(h.indexOf('class="pa-fin"')).toBeGreaterThan(h.indexOf('id="faq"'));
      expect(h.indexOf('class="pa-fin"')).toBeLessThan(h.indexOf('id="autres"'));
      expect(/<aside class="pa-fin"[\s\S]*?<\/aside>/.exec(h)![0]).not.toMatch(/€|\boffert/i);
    },
  );
});
