import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIT_DETAIL_CONFIGS } from "@/content/audit-detail-configs";
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { FORMATION_DUREE_FACTS } from "@/content/formations/catalog-v2-facts";
import { IMPLEMENTATIONS } from "@/content/implementation";

/**
 * SEO méta V3 + V5a (texte retenu : seo-meta/F-V3.md et F-V5a.md, §1).
 * Bornes : <title> ≤ 60 caractères (marque comprise), méta-description ≤ 160.
 * Les pages dont le texte est écrit dans le fichier de page sont listées en dur ici ;
 * celles dont le texte vit dans un contenu importable sont lues à la source.
 */
const MAX_TITLE = 60;
const MAX_DESC = 160;
const MOTS_INTERDITS = [
  "Grenoble",
  "freelance",
  "générée par IA",
  "Aucun gain garanti",
  "appel de cadrage",
  "son équipe",
];

const PAGES_ECRITES_EN_DUR: ReadonlyArray<{ page: string; title: string; description?: string }> = [
  {
    page: "/fr/carrieres",
    title: "Emploi start-up IA : nos offres ouvertes · Axion-IA",
    description:
      "Axion-IA, start-up française de l’IA en entreprise, recrute. Voyez les postes ouverts et postulez sur le site, ou envoyez une candidature spontanée.",
  },
  {
    page: "/fr/audit/cible",
    title: "Audit IA d’un service : un plan chiffré en main · Axion-IA",
  },
  {
    page: "/fr/audit/strategique-pme",
    title: "Audit stratégique IA PME : décidez sur chiffres · Axion-IA",
  },
  {
    page: "/fr/audit/strategique-eti",
    title: "Audit stratégique multi-sites : plan et règles · Axion-IA",
  },
  {
    page: "/fr/implementation/par-fonction",
    title: "Automatisation IA : RH, ventes, service client · Axion-IA",
    description:
      "Service client, ventes, marketing, administratif, RH, pilotage. Voici ce que l’IA peut faire à votre place, fonction par fonction. Sur devis écrit.",
  },
  {
    page: "/fr/formations/metiers",
    title: "Formation IA par métier, sur vos vraies tâches · Axion-IA",
  },
  {
    page: "/fr/formations/secteurs",
    title: "Formation IA par secteur : santé, BTP, commerce · Axion-IA",
  },
];

function verifier(page: string, champ: string, texte: string, max: number) {
  expect(texte.length, `${page} ${champ} (${texte.length})`).toBeLessThanOrEqual(max);
  for (const mot of MOTS_INTERDITS) {
    expect(texte, `${page} ${champ} contient « ${mot} »`).not.toContain(mot);
  }
}

describe("SEO méta V3 / V5a : longueurs des pages touchées", () => {
  it.each(PAGES_ECRITES_EN_DUR)("$page : textes écrits dans la page", (p) => {
    verifier(p.page, "title", p.title, MAX_TITLE);
    if (p.description) verifier(p.page, "description", p.description, MAX_DESC);
  });

  it("audits : méta-descriptions propres (≤ 160) et premiers paragraphes", () => {
    for (const tier of ["audit-cible", "audit-strategique-pme", "audit-strategique-eti"] as const) {
      const c = AUDIT_DETAIL_CONFIGS[tier];
      expect(c.metaDescriptionFr, tier).toBeTruthy();
      verifier(tier, "description", c.metaDescriptionFr ?? "", MAX_DESC);
      verifier(tier, "paragraphe", c.reponseDirecteFr ?? "", 400);
      expect(c.h1Fr, tier).toBeTruthy();
    }
  });

  it("mise en place : titre ≤ 60 et description ≤ 160 sur les 9 pages", () => {
    const concernees = IMPLEMENTATIONS;
    let n = 0;
    for (const i of concernees) {
      const m = i.fr.metaSeo;
      // Les pages sans `metaSeo` propre gardent le gabarit historique : hors périmètre.
      if (m.title.includes("Implémentation IA")) continue;
      n += 1;
      verifier(i.slug, "title", m.title, MAX_TITLE);
      verifier(i.slug, "description", m.description, MAX_DESC);
    }
    expect(n).toBe(9);
  });

  it("17 fiches de formation métier et secteur : titre ≤ 60, description 140 à 160", () => {
    const fiches = FORMATIONS_V2.filter(
      (f) => f.categorie === "metier" || f.categorie === "secteur",
    );
    expect(fiches.length).toBe(17);
    for (const f of fiches) {
      verifier(f.slugFr, "title", f.metaTitleFr, MAX_TITLE);
      verifier(f.slugFr, "description", f.metaDescriptionFr, MAX_DESC);
      expect(f.metaDescriptionFr.length, f.slugFr).toBeGreaterThanOrEqual(140);
      expect(f.h1Fr, f.slugFr).not.toContain("· Axion-IA");
    }
  });

  it("17 fiches : la durée écrite dans le titre et la description est celle du champ `duree`", () => {
    const fiches = FORMATIONS_V2.filter(
      (f) => f.categorie === "metier" || f.categorie === "secteur",
    );
    for (const f of fiches) {
      const jours = FORMATION_DUREE_FACTS[f.duree].jours;
      const duree = `${jours} jour${jours > 1 ? "s" : ""}`;
      expect(f.metaDescriptionFr, `${f.slugFr} : durée de la description`).toContain(duree);
      if (/\b\d+ jours?\b/.test(f.metaTitleFr)) {
        expect(f.metaTitleFr, `${f.slugFr} : durée du titre`).toContain(duree);
      }
    }
  });

  it("galerie : la migration de la fiche citation tient dans les bornes", () => {
    const sql = readFileSync(
      path.resolve(
        process.cwd(),
        "prisma/migrations/20261205130000_seo_meta_v3_galerie_citation/migration.sql",
      ),
      "utf8",
    );
    const lire = (col: string) => new RegExp(`${col} = '([^']*)'`).exec(sql)?.[1] ?? "";
    verifier("galerie", "meta_title", lire("meta_title"), MAX_TITLE);
    verifier("galerie", "meta_description", lire("meta_description"), MAX_DESC);
    expect(lire("caption").length).toBeLessThanOrEqual(500);
  });
});
