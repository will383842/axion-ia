/**
 * La Journée IA, ville par ville (audit SEO/GEO du 2026-11-11).
 *
 * Verrouille, sur TOUTES les villes et TOUTES les régions :
 *   - title ≤ 60 caractères TEL QUE SERVI (marque comprise), description ≤ 155 ;
 *   - unicité des titles et des descriptions ;
 *   - aucun code INSEE, aucun prix en dur (le prix vient de `JOURNEE_IA_TIER`) ;
 *   - la garantie reprise mot pour mot ;
 *   - aucun mot interdit dans les textes visibles ;
 *   - des emplacements `depuis=` que la page `/appel` accepte.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { VILLES_CORE } from "@/content/villes/core";
import { REGIONS } from "@/content/regions";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { CONDITION_GARANTIE, GARANTIE_PHRASE, RAPPORT_COMPLET } from "@/content/journee-ia-commun";
import { lireDepuis } from "@/server/calendly/choix-rendez-vous";
import {
  DESCRIPTION_MAX,
  NOMS_HOMONYMES,
  TITRE_HUB,
  TITRE_MAX,
  aVille,
  depuisRegion,
  depuisVille,
  descriptionHub,
  descriptionRegion,
  descriptionVille,
  enBrefVille,
  enRegion,
  faqRegion,
  faqVille,
  faitsRegion,
  h1Region,
  paragrapheHeroRegion,
  paragrapheHeroVille,
  h1Ville,
  paragrapheRegion,
  secteursLisibles,
  titreRegion,
  titreVille,
  wikidataVilleUrl,
  WIKIDATA_VILLES,
} from "@/content/villes/journee-ia-locale";
import { aPageDeReference } from "@/content/villes/page-de-reference";
import { SURCHARGES_META } from "@/content/villes/surcharges-meta";

const PRIX = formatTierPrice(JOURNEE_IA_TIER, "fr");

/** Mots interdits dans tout texte public de ces pages (règles de fer du chantier). */
const MOTS_INTERDITS: ReadonlyArray<RegExp> = [
  /conform/i,
  /certifi/i,
  /qualiopi/i,
  /\bCPF\b/,
  /\bOPCO\b/i,
  /financement/i,
  /\bamende/i,
  /\boffert/i,
  /\bETI\b/,
  /TPE\s?\/\s?PME|PME\s?\/\s?TPE/,
  /\bSaaS\b/i,
  /no-?code/i,
  /grenoble/i,
  /adresse postale/i,
  /architectes? (IA )?seniors?/i,
  /freelance/i,
  /grands? (groupes?|comptes?)/i,
];

function sansMotInterdit(texte: string): string[] {
  return MOTS_INTERDITS.filter((m) => m.test(texte)).map(String);
}

const REGION_PAR_SLUG = new Map(REGIONS.map((r) => [r.slug, r] as const));

describe("titles et descriptions des villes", () => {
  const titres = VILLES_CORE.map((v) => titreVille(v));
  const descriptions = VILLES_CORE.map((v) => descriptionVille(v));

  it("title ≤ 60 caractères (tel que servi, marque comprise)", () => {
    const tropLongs = VILLES_CORE.filter((v, i) => titres[i]!.length > TITRE_MAX).map(
      (v) => v.slug,
    );
    expect(tropLongs).toEqual([]);
  });

  it("description ≤ 155 caractères", () => {
    const tropLongues = VILLES_CORE.filter((v, i) => descriptions[i]!.length > DESCRIPTION_MAX).map(
      (v) => v.slug,
    );
    expect(tropLongues).toEqual([]);
  });

  it("titles uniques sur l'ensemble des villes (homonymes départagés)", () => {
    expect(new Set(titres).size).toBe(titres.length);
    expect(NOMS_HOMONYMES.size).toBeGreaterThan(0);
  });

  it("descriptions uniques sur l'ensemble des villes", () => {
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it("le prix vient du palier Journée IA ; ni code INSEE ni jeton résiduel", () => {
    for (const [i, v] of VILLES_CORE.entries()) {
      const d = descriptions[i]!;
      expect(d, v.slug).toContain(PRIX);
      expect(d, v.slug).not.toContain(v.inseeCode);
      expect(titres[i], v.slug).not.toContain(v.inseeCode);
      expect(d, v.slug).not.toMatch(/\{\{/);
    }
  });

  it("Brest : title, description et h1 attendus", () => {
    const brest = VILLES_CORE.find((v) => v.slug === "brest")!;
    expect(titreVille(brest)).toBe("Journée IA à Brest : gains chiffrés · Axion-IA.com");
    expect(descriptionVille(brest)).toMatch(
      /^La Journée IA en entreprise à Brest \(Finistère\) : une journée dans vos locaux, comme partout en France\./,
    );
    expect(h1Ville(brest)).toBe("La Journée IA à Brest : vos gains chiffrés, dans vos locaux");
  });

  it("ville du siège : le siège est dit, jamais « pas de bureau » ; les autres villes ne changent pas", () => {
    const textes = (slug: string) => {
      const v = VILLES_CORE.find((x) => x.slug === slug)!;
      const r = { slug: v.region, nameFr: "Région" };
      return [...enBrefVille(v, r, []), ...faqVille(v).map((f) => f.a)].join(" ");
    };
    const siege = textes("grenoble");
    expect(siege).not.toMatch(/pas de bureau/);
    expect(siege).toContain(
      "Notre siège est à Grenoble : nos équipes viennent dans votre entreprise",
    );
    expect(siege).toContain("Notre siège est à Grenoble, et la journée se déroule dans vos locaux");
    for (const v of VILLES_CORE.filter((x) => x.slug !== "grenoble")) {
      const t = textes(v.slug);
      expect(t, v.slug).toContain("Nous n’avons pas de bureau sur place : la journée");
      expect(t, v.slug).not.toMatch(/Notre siège/);
    }
  });

  it("Grenoble (avec page de référence) : même gabarit que les autres villes", () => {
    const grenoble = VILLES_CORE.find((v) => v.slug === "grenoble")!;
    expect(titreVille(grenoble)).toBe("Journée IA à Grenoble : gains chiffrés · Axion-IA.com");
    expect(descriptionVille(grenoble)).toBe(
      `La Journée IA en entreprise à Grenoble (Isère) : une journée dans vos locaux, comme partout en France. Gains chiffrés en heures et en euros. ${PRIX}.`,
    );
  });

  it("h1 : « Journée IA » avec page de référence, texte d'avant sinon", () => {
    const h1 = (slug: string) => h1Ville(VILLES_CORE.find((v) => v.slug === slug)!);
    expect(h1("lyon")).toBe("La Journée IA à Lyon : vos gains chiffrés, dans vos locaux");
    expect(h1("le-havre")).toBe("La Journée IA au Havre : vos gains chiffrés, dans vos locaux");
    expect(h1("grenoble")).toBe("La Journée IA à Grenoble : vos gains chiffrés, dans vos locaux");
    expect(h1("poitiers")).toBe(
      "Formation IA en entreprise à Poitiers : une journée dans vos locaux",
    );
    expect(h1Ville({ nameFr: "Lyon" })).toBe(
      "Formation IA en entreprise à Lyon : une journée dans vos locaux",
    );
  });

  it("Annecy et Besançon : titre, description et h1 sans « Formation IA »", () => {
    const attendus = {
      annecy: [
        "Journée IA à Annecy et Annecy-le-Vieux · Axion-IA.com",
        "La Journée IA à Annecy : vos gains chiffrés, dans vos locaux",
      ],
      besancon: [
        "Journée IA à Besançon, bureaux et ateliers · Axion-IA.com",
        "La Journée IA à Besançon : dans vos bureaux ou vos ateliers",
      ],
    } as const;
    for (const [slug, [titre, h1]] of Object.entries(attendus)) {
      const v = VILLES_CORE.find((x) => x.slug === slug)!;
      expect(titreVille(v)).toBe(titre);
      expect(h1Ville(v)).toBe(h1);
      expect(descriptionVille(v)).not.toMatch(/formation IA/i);
    }
  });

  it("une ville à page de référence ne vise pas le titre de sa page formation", () => {
    const lyon = VILLES_CORE.find((v) => v.slug === "lyon")!;
    // Titre de la page formation × ville (VilleServicePageTemplate).
    const titreFormation = `Formation IA en entreprise à Lyon (${lyon.departementLabel ?? lyon.departement})`;
    expect(titreVille(lyon)).not.toBe(titreFormation);
    expect(titreVille(lyon)).not.toMatch(/formation IA/i);
  });

  it("Sarcelles (ancien title de 95 caractères) tient sous 60", () => {
    const sarcelles = VILLES_CORE.find((v) => v.slug === "sarcelles")!;
    expect(titreVille(sarcelles).length).toBeLessThanOrEqual(TITRE_MAX);
  });
});

describe("textes visibles d'une ville", () => {
  it("En bref : contexte local factuel, garantie mot pour mot, aucun code INSEE", () => {
    const brest = VILLES_CORE.find((v) => v.slug === "brest")!;
    const region = REGION_PAR_SLUG.get(brest.region)!;
    const paragraphes = enBrefVille(brest, region, ["sciences de la mer"]);
    const tout = paragraphes.join(" ");
    expect(tout).toContain("Finistère (29)");
    expect(tout).toContain("Bretagne");
    expect(tout).toContain("sciences de la mer");
    expect(tout).toContain(RAPPORT_COMPLET);
    expect(tout).toContain(GARANTIE_PHRASE);
    expect(tout).toContain(CONDITION_GARANTIE);
    expect(tout).toContain(PRIX);
    expect(tout).toContain("Nous n’avons pas de bureau à Brest");
    expect(tout).not.toContain(brest.inseeCode);
  });

  it("aucun mot interdit dans les textes générés, pour toutes les villes", () => {
    const fautes: string[] = [];
    for (const v of VILLES_CORE) {
      const region = REGION_PAR_SLUG.get(v.region)!;
      const textes = [
        titreVille(v),
        descriptionVille(v),
        h1Ville(v),
        paragrapheHeroVille(v),
        ...enBrefVille(v, region, []),
        ...faqVille(v).flatMap((f) => [f.q, f.a]),
      ].join(" ");
      // Le nom de la commune est une donnée : on ne le juge pas (une ville peut s'appeler…).
      const sansNom = textes.replaceAll(v.nameFr, "");
      const motifs = sansMotInterdit(sansNom);
      if (motifs.length > 0) fautes.push(`${v.slug}: ${motifs.join(", ")}`);
    }
    expect(fautes).toEqual([]);
  });

  it("FAQ : quatre questions, prix et garantie identiques au texte visible", () => {
    const v = VILLES_CORE.find((x) => x.slug === "brest")!;
    const faq = faqVille(v);
    expect(faq).toHaveLength(4);
    const prix = faq.find((f) => f.q.startsWith("Combien"))!;
    expect(prix.a).toContain(PRIX);
    expect(prix.a).toContain(GARANTIE_PHRASE);
  });

  it("secteurs : sans parenthèse technique, trois au plus, sans doublon", () => {
    expect(
      secteursLisibles([
        "Commerce, transports, hébergement et restauration (sections G+H+I)",
        "Industrie",
        "industrie",
        "Construction",
        "Santé",
      ]),
    ).toEqual(["commerce, transports, hébergement et restauration", "industrie", "construction"]);
  });

  it("prépositions : au Havre, aux Mureaux, à Brest", () => {
    expect(aVille("Le Havre")).toBe("au Havre");
    expect(aVille("Les Mureaux")).toBe("aux Mureaux");
    expect(aVille("Brest")).toBe("à Brest");
  });

  it("emplacements depuis= acceptés par /appel", () => {
    for (const v of VILLES_CORE) {
      for (const e of ["haut", "bas", "faq"] as const) {
        expect(lireDepuis(depuisVille(v.slug, e)), v.slug).not.toBeNull();
      }
    }
    for (const r of REGIONS) {
      expect(lireDepuis(depuisRegion(r.slug, "haut"))).not.toBeNull();
    }
  });

  it("Wikidata : entité Q… vérifiée ou omission, jamais GoToLinkedPage", () => {
    for (const v of VILLES_CORE) {
      const url = wikidataVilleUrl(v.slug);
      if (url !== null)
        expect(url, v.slug).toMatch(/^https:\/\/www\.wikidata\.org\/entity\/Q[1-9]\d*$/);
    }
    for (const [slug, q] of Object.entries(WIKIDATA_VILLES)) {
      expect(
        VILLES_CORE.some((v) => v.slug === slug),
        `${slug} n'est pas un slug de VILLES_CORE`,
      ).toBe(true);
      expect(q, slug).toMatch(/^Q[1-9]\d*$/);
      expect(wikidataVilleUrl(slug)).toBe(`https://www.wikidata.org/entity/${q}`);
    }
    expect(wikidataVilleUrl("ville-inconnue")).toBeNull();
  });

  it("Special:GoToLinkedPage n'apparaît plus dans le code source", () => {
    const racine = path.resolve(__dirname, "../../../..");
    const cibles = [
      "src/content/villes/journee-ia-locale.ts",
      "src/lib/seo/ville-service-jsonld.ts",
      "src/app/[locale]/implantations/[region]/[ville]/page.tsx",
      "src/app/[locale]/implantations/_v2027/jsonld-2027.ts",
    ];
    for (const c of cibles) {
      expect(readFileSync(path.join(racine, c), "utf8"), c).not.toContain("Special:GoToLinkedPage");
    }
  });

  it("garde : aucun LocalBusiness sans adresse dans les pages ville", () => {
    const racine = path.resolve(__dirname, "../../../..");
    for (const c of [
      "src/lib/seo/ville-service-jsonld.ts",
      "src/app/[locale]/implantations/[region]/[ville]/page.tsx",
      "src/app/[locale]/implantations/_v2027/jsonld-2027.ts",
    ]) {
      const src = readFileSync(path.join(racine, c), "utf8").replace(
        /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
        "",
      );
      expect(src, c).not.toMatch(/["']LocalBusiness["']/);
      expect(src, c).not.toContain("buildLocalBusinessJsonLd");
    }
  });

  it("ville sans identifiant vérifié : le nœud City n'a pas de sameAs", () => {
    expect(wikidataVilleUrl("constructor")).toBeNull();
  });
});

describe("régions et hub", () => {
  it("titles ≤ 60 et descriptions ≤ 155, uniques", () => {
    const titres = REGIONS.map(titreRegion);
    const descriptions = REGIONS.map(descriptionRegion);
    for (const t of titres) expect(t.length, t).toBeLessThanOrEqual(TITRE_MAX);
    for (const d of descriptions) expect(d.length, d).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(new Set(titres).size).toBe(REGIONS.length);
    expect(new Set(descriptions).size).toBe(REGIONS.length);
    expect(TITRE_HUB.length).toBeLessThanOrEqual(TITRE_MAX);
    expect(descriptionHub().length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(descriptionHub()).toContain(PRIX);
  });

  it("prépositions de région", () => {
    const r = (slug: string) => REGION_PAR_SLUG.get(slug)!;
    expect(enRegion(r("bretagne"))).toBe("en Bretagne");
    expect(enRegion(r("hauts-de-france"))).toBe("dans les Hauts-de-France");
    expect(enRegion(r("grand-est"))).toBe("dans le Grand Est");
    expect(enRegion(r("la-reunion"))).toBe("à La Réunion");
  });

  it("paragraphe « La Journée IA en {Région} » : faits, honnêteté, mots permis", () => {
    for (const r of REGIONS) {
      const p = paragrapheRegion(r, { communes: 120, departements: 4, principales: ["A", "B"] });
      expect(p).toContain(`Journée IA ${enRegion(r)}`);
      expect(p).toContain("Nous n’avons pas de bureau dans chaque ville");
      const textes = [titreRegion(r), descriptionRegion(r), h1Region(r), paragrapheHeroRegion(r), p]
        .concat(faqRegion(r).flatMap((f) => [f.question, f.answer]))
        .join(" ");
      expect(sansMotInterdit(textes), r.slug).toEqual([]);
    }
  });
});

const mots = (t: string) => t.split(/\s+/).filter(Boolean).length;

describe("V2b : gabarits ville et région (F-V2b §1)", () => {
  it("toutes les villes : titre 50-60, description 142-155, 1re phrase ≤ 120, 1er § 40-60 mots", () => {
    const fautes: string[] = [];
    for (const v of VILLES_CORE) {
      const t = titreVille(v);
      const d = descriptionVille(v);
      const p = paragrapheHeroVille(v);
      const premiere = d.split(/\.\s/)[0]!;
      if (t.length > TITRE_MAX || t.length < 50) fautes.push(`titre ${v.slug} ${t.length}`);
      if (d.length > DESCRIPTION_MAX) fautes.push(`description ${v.slug} ${d.length}`);
      // Minimum mesuré par F-V2b : 142 pour le gabarit, 141 pour la surcharge d'Annecy.
      const minimum = ["poitiers", "annecy", "besancon"].includes(v.slug) ? 141 : 142;
      if (d.length < minimum) fautes.push(`description trop courte ${v.slug} ${d.length}`);
      if (premiere.length > 120) fautes.push(`1re phrase ${v.slug} ${premiere.length}`);
      if (mots(p) < 40 || mots(p) > 60) fautes.push(`1er § ${v.slug} ${mots(p)} mots`);
      // Page de référence = page service × ville : la page ville vise « Journée IA ».
      if (aPageDeReference(v.slug)) {
        if (!/^Journée IA /.test(t)) fautes.push(`titre sans « Journée IA » ${v.slug}`);
        if (!/^La Journée IA /.test(h1Ville(v))) fautes.push(`h1 sans « Journée IA » ${v.slug}`);
        // Une description écrite à la main peut commencer autrement (Besançon).
        if (!SURCHARGES_META[v.slug] && !/^(La )?Journée IA /.test(d)) {
          fautes.push(`description sans « Journée IA » ${v.slug}`);
        }
        if (/formation IA/i.test(d)) fautes.push(`description « formation IA » ${v.slug}`);
      } else if (!/formation IA/i.test(t)) {
        fautes.push(`titre sans « formation IA » ${v.slug}`);
      }
      if (/audit et formation/i.test(`${t} ${d} ${h1Ville(v)} ${p}`)) {
        fautes.push(`« audit et formation » ${v.slug}`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it("toutes les régions : titre, description, H1 et 1er § dans les bornes", () => {
    for (const r of REGIONS) {
      const p = paragrapheHeroRegion(r);
      expect(titreRegion(r).length, r.slug).toBeLessThanOrEqual(TITRE_MAX);
      expect(titreRegion(r), r.slug).toMatch(/^Formation IA /);
      expect(descriptionRegion(r).length, r.slug).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(mots(p), r.slug).toBeGreaterThanOrEqual(40);
      expect(mots(p), r.slug).toBeLessThanOrEqual(60);
      if (faitsRegion(r).communes === 0) {
        // Les 5 régions d'outre-mer portent le texte validé, avec « comment votre entreprise travaille vraiment ».
        expect(p, r.slug).toContain("comment votre entreprise travaille vraiment et repérons");
      }
      expect(`${titreRegion(r)} ${descriptionRegion(r)} ${h1Region(r)} ${p}`).not.toMatch(
        /audit et formation|outre-mer/i,
      );
    }
  });

  it("les surcharges Poitiers, Annecy, Besançon : bornes, prix et délai par la constante", () => {
    for (const slug of ["poitiers", "annecy", "besancon"]) {
      const v = VILLES_CORE.find((x) => x.slug === slug)!;
      const d = descriptionVille(v);
      expect(d.length, slug).toBeGreaterThanOrEqual(140);
      expect(d.length, slug).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(d, slug).toContain(PRIX);
      expect(titreVille(v).length, slug).toBeLessThanOrEqual(TITRE_MAX);
      expect(mots(paragrapheHeroVille(v)), slug).toBeLessThanOrEqual(60);
      expect(h1Ville(v), slug).not.toMatch(/audit et formation/i);
    }
    expect(titreVille(VILLES_CORE.find((x) => x.slug === "annecy")!)).toContain("Annecy-le-Vieux");
  });

  it("aucune phrase ne lit epci.nom (Grenoble ne s'invite pas chez les voisines)", () => {
    const src = readFileSync("src/content/villes/journee-ia-locale.ts", "utf8");
    const surcharges = readFileSync("src/content/villes/surcharges-meta.ts", "utf8");
    expect(src).not.toMatch(/epci/i);
    expect(surcharges.replace(/\/\/.*$/gm, "")).not.toMatch(/epci/i);
    expect(surcharges).not.toMatch(/from "@\/content\/villes"/);
  });
});
