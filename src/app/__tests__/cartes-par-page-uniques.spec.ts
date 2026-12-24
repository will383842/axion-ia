// @vitest-environment node
/**
 * Une page, une carte de partage : aucune page du plan de site statique (`pages.xml`) ne retombe sur
 * la carte « marque » de l'accueil (repli), et deux pages de premier niveau ne portent jamais le même
 * titre de carte (charte § 10 : « même page, même image ; pages voisines, images différentes »).
 *
 * Constat du 22/12/2026 : `/fr/a-propos`, `/fr/devenir-commercial-ia` et `/fr/contact` servaient la
 * carte de l'accueil, faute d'entrée dans `carte-par-chemin.ts`.
 */
import { describe, expect, it } from "vitest";

import { CAS_USAGE } from "@/app/[locale]/ce-que-l-ia-fait/_v2027/donnees";
import { PAGES_POUR } from "@/app/[locale]/pour/[public]/_v2027/contenu-2027";
import sitemap, { EXCLUDED_FROM_INDEX } from "@/app/sitemap";
import { CLIENT_SECTORS } from "@/content/sectors";
import { routing } from "@/i18n/routing";
import { SCHEMAS } from "@/lib/images/regles";
import { carteDuChemin, REGLES_PAR_CHEMIN, titreDeCarte } from "@/lib/seo/carte-par-chemin";

const segments = (chemin: string): string[] => chemin.split("/").filter(Boolean);

/** Chemins français du plan de site statique : clés de `routing.pathnames` hors exclusions et gabarits. */
function cheminsDuPlanStatique(): string[] {
  const exclus = new Set<string>(EXCLUDED_FROM_INDEX as readonly string[]);
  const chemins: string[] = [];
  for (const [cle, def] of Object.entries(routing.pathnames)) {
    if (exclus.has(cle) || /\[[^\]]+\]/.test(cle)) continue;
    const fr = typeof def === "string" ? def : ((def as Record<string, string>).fr ?? cle);
    if (!/\[[^\]]+\]/.test(fr)) chemins.push(fr);
  }
  return chemins;
}

/**
 * Pages du plan de site absentes de `routing.pathnames` : le hub `/secteurs` et ses piliers (lus du
 * sous-plan `secteurs` de `sitemap.ts`), les pages `/pour/<public>` et `/ce-que-l-ia-fait/<cas>`
 * (lues de leurs données, qu'elles soient allumées ou non).
 */
async function cheminsHorsRouting(): Promise<string[]> {
  const secteurs = await sitemap({ id: Promise.resolve("secteurs") });
  const duPlan = secteurs
    .map((e) => new URL(e.url).pathname.replace(/^\/(fr|en)(?=\/|$)/, ""))
    .filter((c, i, tous) => c !== "" && tous.indexOf(c) === i);
  return [
    ...duPlan,
    ...CLIENT_SECTORS.map((s) => `/secteurs/${s.slug}`),
    ...PAGES_POUR.map((p) => `/pour/${p.slug}`),
    "/ce-que-l-ia-fait",
    ...CAS_USAGE.map((c) => `/ce-que-l-ia-fait/${c.slug}`),
  ];
}

const PLAN_ROUTING = cheminsDuPlanStatique();
const PLAN_HORS_ROUTING = await cheminsHorsRouting();
/** Premier et second niveau du plan de site (sans doublon) : c'est ce que la règle « une page, une carte » couvre. */
const PLAN = [...new Set([...PLAN_ROUTING, ...PLAN_HORS_ROUTING])].filter(
  (c) => segments(c).length <= 2,
);
const PREMIER_NIVEAU = PLAN.filter((c) => segments(c).length === 1);

describe("cartes de partage : une carte propre par page du plan de site statique", () => {
  it("le plan statique contient bien des pages (le test ne tourne pas à vide)", () => {
    expect(PLAN.length).toBeGreaterThan(40);
    expect(PREMIER_NIVEAU.length).toBeGreaterThan(30);
  });

  it("le plan couvre le hub /secteurs, ses piliers et les pages /pour/…", () => {
    expect(PLAN).toContain("/secteurs");
    expect(PLAN.filter((c) => c.startsWith("/secteurs/"))).toHaveLength(CLIENT_SECTORS.length);
    expect(PLAN.filter((c) => c.startsWith("/pour/"))).toHaveLength(PAGES_POUR.length);
  });

  it("aucune page du plan ne tombe sur le repli « marque » neutre", () => {
    const sansCarte = PLAN.filter((c) => c !== "/" && !carteDuChemin(segments(c)).reconnu);
    expect(sansCarte).toEqual([]);
  });

  it("aucune page autre que l'accueil ne reprend la carte de l'accueil", () => {
    const accueil = titreDeCarte(carteDuChemin([]));
    expect(accueil).not.toBe("");
    const doublons = PLAN.filter(
      (c) => c !== "/" && titreDeCarte(carteDuChemin(segments(c))) === accueil,
    );
    expect(doublons).toEqual([]);
  });

  it("deux pages du plan (premier et second niveau) n'ont jamais le même titre de carte", () => {
    const parTitre = new Map<string, string[]>();
    for (const chemin of PLAN) {
      const titre = titreDeCarte(carteDuChemin(segments(chemin)));
      expect(titre, `${chemin} : titre de carte vide`).not.toBe("");
      parTitre.set(titre, [...(parTitre.get(titre) ?? []), chemin]);
    }
    const partages = [...parTitre.entries()].filter(([, chemins]) => chemins.length > 1);
    expect(partages).toEqual([]);
  });

  it("toute carte de la table passe les règles de contenu de la charte (8 mots, mots interdits)", () => {
    for (const regle of REGLES_PAR_CHEMIN) {
      const c = carteDuChemin(segments(regle.prefixes[0]!));
      const lu = SCHEMAS[c.role].safeParse(c.donnees);
      expect(lu.success, `${regle.prefixes[0]} : ${JSON.stringify(c.donnees)}`).toBe(true);
    }
  });

  it("aucun titre de la table ne dit « Axion-IA » sans « .com »", () => {
    const titres = REGLES_PAR_CHEMIN.map((r) => r.titre ?? "").join("\n");
    expect(titres).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("les trois pages constatées le 22/12 ont chacune leur carte", () => {
    const accueil = titreDeCarte(carteDuChemin([]));
    for (const chemin of ["/a-propos", "/devenir-commercial-ia", "/contact"]) {
      const c = carteDuChemin(segments(chemin));
      expect(c.reconnu, chemin).toBe(true);
      expect(titreDeCarte(c), chemin).not.toBe(accueil);
    }
  });

  it("aucune règle ne vise une page qui n'existe pas (/automatisation)", () => {
    expect(REGLES_PAR_CHEMIN.flatMap((r) => r.prefixes)).not.toContain("/automatisation");
  });

  it("aucun titre de la table ne porte de point d'exclamation, de chiffre ni la formule interdite", () => {
    for (const r of REGLES_PAR_CHEMIN) {
      expect(r.titre ?? "", r.prefixes[0]).not.toMatch(/[!\d]|prépare, vous validez/i);
    }
  });

  it("les pages à rôle sans motif (équipe, carrières) ne déclarent pas de motif sans effet", () => {
    for (const r of REGLES_PAR_CHEMIN) {
      if (r.role === "hub-equipe" || r.role === "rejoindre") {
        expect(r.motif, r.prefixes[0]).toBeUndefined();
      }
    }
  });

  it("/carrieres a un sous-titre de recrutement, /devenir-commercial-ia garde celui du rôle", () => {
    const carrieres = carteDuChemin(["carrieres"]).donnees as { sousTitre?: string };
    expect(carrieres.sousTitre).toBe("Rejoignez l'équipe Axion-IA.com.");
    const commercial = carteDuChemin(["devenir-commercial-ia"]).donnees as { sousTitre?: string };
    expect(commercial.sousTitre).toBeUndefined();
  });
});
