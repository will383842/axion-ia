/**
 * Lots L23 et L24 (audit GEO V2) : pages région et ville. Aucune formule « vrais dossiers », la source
 * officielle près des chiffres, auteur et date de mise à jour visibles, et des données propres à chaque
 * région d'outre-mer.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));
vi.mock("@/components/ville/VilleCommunesProches", () => ({
  VilleCommunesProches: () => <div />,
}));
// Bloc asynchrone (lecture en base, éteint par défaut), testé chez lui.
vi.mock("@/components/equipe/CollaborateursProches", () => ({
  CollaborateursProches: () => null,
}));

import { CorpsRegion2027 } from "@/app/[locale]/implantations/_v2027/CorpsRegion";
import { CorpsVille2027 } from "@/app/[locale]/implantations/_v2027/CorpsVille";
import { DATE_MAJ_ISO } from "@/app/[locale]/implantations/_v2027/contenu-2027";
import { REGIONS } from "@/content/regions";
import { DONNEES_OUTRE_MER } from "@/content/regions-outre-mer";
import { sourcePopulationRegion, sourcePopulationVille } from "@/content/sources-locales";
import { VILLES_CORE } from "@/content/villes/core";
import {
  DATE_MAJ_IMPLANTATIONS,
  REGIONS_OUTRE_MER,
  descriptionRegion,
  enBrefVille,
  faqRegion,
  faqVille,
  paragrapheHeroRegion,
  paragrapheHeroVille,
  paragrapheRegion,
} from "@/content/villes/journee-ia-locale";

const VRAIS = /\bvrai(?:e)?s? (?:dossiers?|tâches?|fichiers?|documents?|cas|pièces?|données)/i;
const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "’")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
const region = (slug: string) => renderToStaticMarkup(<CorpsRegion2027 slug={slug} />);
const brest = VILLES_CORE.find((v) => v.slug === "brest")!;

/** Populations de référence 2023 (INSEE) ; Mayotte : recensement, au 1er janvier 2026. */
const POPULATIONS: Record<string, number> = {
  "ile-de-france": 12463067,
  "auvergne-rhone-alpes": 8205557,
  "provence-alpes-cote-d-azur": 5218960,
  occitanie: 6124653,
  "nouvelle-aquitaine": 6150451,
  "hauts-de-france": 5992194,
  "grand-est": 5563378,
  "pays-de-la-loire": 3907156,
  bretagne: 3449370,
  normandie: 3345842,
  "bourgogne-franche-comte": 2802670,
  "centre-val-de-loire": 2587031,
  corse: 355486,
  guadeloupe: 384160,
  martinique: 360630,
  guyane: 293996,
  "la-reunion": 889679,
  mayotte: 323153,
};

describe("L23 : « vrais dossiers » a disparu", () => {
  it("aucun texte de région ni de ville", () => {
    const textes: string[] = [];
    for (const r of REGIONS) {
      textes.push(paragrapheHeroRegion(r), descriptionRegion(r));
      textes.push(paragrapheRegion(r, { communes: 1, departements: 1, principales: [] }));
      textes.push(...faqRegion(r).map((f) => f.answer));
    }
    for (const v of VILLES_CORE) {
      const r = REGIONS.find((x) => x.slug === v.region)!;
      textes.push(paragrapheHeroVille(v), ...enBrefVille(v, r, []), ...faqVille(v).map((f) => f.a));
    }
    expect(textes.filter((t) => VRAIS.test(t)).slice(0, 3)).toEqual([]);
  });
});

describe("L23 : source près des chiffres, auteur et date", () => {
  it("les populations des régions sont celles de la source citée", () => {
    for (const r of REGIONS) expect(r.population, r.slug).toBe(POPULATIONS[r.slug]);
  });

  it("chaque région et chaque ville ont une adresse INSEE", () => {
    for (const r of REGIONS)
      expect(sourcePopulationRegion(r.slug).url).toMatch(/^https:\/\/www\.insee\.fr\/fr\//);
    expect(sourcePopulationVille(brest.inseeCode).url).toBe(
      `https://www.insee.fr/fr/statistiques/2011101?geo=COM-${brest.inseeCode}`,
    );
  });

  it("la date de mise à jour est la même partout", () => {
    expect(DATE_MAJ_IMPLANTATIONS).toBe("2026-12-27");
    expect(DATE_MAJ_ISO).toBe(DATE_MAJ_IMPLANTATIONS);
  });

  it.each([
    ["région", () => region("bretagne"), sourcePopulationRegion("bretagne").url],
    [
      "ville",
      () => renderToStaticMarkup(<CorpsVille2027 ville={brest as never} />),
      sourcePopulationVille(brest.inseeCode).url,
    ],
  ])("page %s : lien source, auteur, date, jamais « relu »", (_n, rendre, url) => {
    const html = rendre();
    expect(html).toContain(`href="${url.replace(/&/g, "&amp;")}"`);
    const t = texte(html);
    expect(t).toContain("Williams Jullin");
    expect(t).toMatch(/Mis à jour le 27 décembre 2026/);
    // Aucune relecture humaine n'est affirmée.
    expect(t).not.toMatch(/révision|\brelue?s?\b/i);
  });

  it("les pages en ligne portent les mêmes blocs", () => {
    for (const f of ["[region]/page.tsx", "[region]/[ville]/page.tsx"]) {
      const src = readFileSync(
        path.join(process.cwd(), "src/app/[locale]/implantations", f),
        "utf8",
      );
      expect(src, f).toContain("<SourceChiffre");
      expect(src, f).toContain("<SignaturePageLocale");
    }
  });
});

describe("L24 : cinq régions d'outre-mer, chacune avec ses données", () => {
  const faits = [...REGIONS_OUTRE_MER].flatMap((s) => DONNEES_OUTRE_MER[s]!.faits);

  it("trois faits au moins par région, sourcés, aucun partagé", () => {
    for (const s of REGIONS_OUTRE_MER) {
      expect(DONNEES_OUTRE_MER[s]!.faits.length, s).toBeGreaterThanOrEqual(3);
    }
    for (const f of faits) {
      expect(f.url).toMatch(
        /^https:\/\/(?:www\.insee\.fr|blog\.insee\.fr|www\.iedom\.fr|www\.ctguyane\.fr)\//,
      );
    }
    expect(new Set(faits.map((f) => f.texte)).size).toBe(faits.length);
  });

  it("affichés avec leur lien, sans présence locale ni « vrais dossiers »", () => {
    for (const s of REGIONS_OUTRE_MER) {
      const html = region(s);
      for (const f of DONNEES_OUTRE_MER[s]!.faits) {
        expect(texte(html), s).toContain(f.texte.replace(/[\u00a0\u202f]/g, " "));
        expect(html, s).toContain(`href="${f.url.replace(/&/g, "&amp;")}"`);
      }
      expect(texte(html)).not.toMatch(/notre (?:bureau|agence)|nos locaux|implantés? (?:à|en)/i);
      expect(texte(html)).not.toMatch(VRAIS);
    }
  });
});

describe("page ville 2027 : lien vers la page formation de la ville", () => {
  const rendre = (slug: string) =>
    renderToStaticMarkup(
      <CorpsVille2027 ville={VILLES_CORE.find((v) => v.slug === slug)! as never} />,
    );
  const compter = (html: string, href: string) => html.split(`href="${href}"`).length - 1;

  it("Lyon : un lien, formation en premier, liens nationaux gardés", () => {
    const html = rendre("lyon");
    expect(compter(html, "/fr/formations/par-ville/lyon")).toBe(1);
    expect(texte(html)).toContain("Formation IA en entreprise à Lyon");
    expect(html.indexOf("/fr/formations/par-ville/lyon")).toBeLessThan(
      html.indexOf("/fr/audit/par-ville/lyon"),
    );
    expect(html).toContain('href="/fr/journee-ia"');
  });

  it("ville sans page de référence (Poitiers) : aucun lien vers une page service × ville", () => {
    expect(rendre("poitiers")).not.toContain("/par-ville/");
  });
});

describe("secteurs d'une ville sans source", () => {
  it("ne sont jamais annoncés comme un classement de la commune", () => {
    const r = REGIONS.find((x) => x.slug === brest.region)!;
    const sans = enBrefVille(brest, r, ["banque", "commerce"], false).join(" ");
    expect(sans).not.toMatch(/secteurs les plus présents/i);
    expect(sans).toMatch(/par exemple banque et commerce/);
    const avec = enBrefVille(brest, r, ["banque", "commerce"], true).join(" ");
    expect(avec).toMatch(/Les secteurs les plus présents y sont banque et commerce/);
  });
});
