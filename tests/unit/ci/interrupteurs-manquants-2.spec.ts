// G2-6 : interrupteurs lus par le code (main ou branche relue) et posables par les workflows.
// Liste établie en lisant le code, avec la cible qui découle de l'application qui les lit.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const drapeau = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const r37 = readFileSync("docs/runbooks/R37-pilotage-seo-interrupteurs.md", "utf8");

const PAR_CIBLE = {
  worker: [
    "SEO_VEILLE_GOOGLE_ENABLED",
    "SEO_EMAILS_GSC_ENABLED",
    "ACTUALITES_PART_PROPRE_ENABLED",
    "BING_RELEVE_ELARGI_ENABLED",
    "CLOUDFLARE_DERIVE_ENABLED",
    "PSI_BUREAU_ENABLED",
    "SEO_VERIFICATEUR_ENABLED",
    "SEO_REGISTRE_RECETTES_ENABLED",
    "SEO_GSC_QUOTA_ENABLED",
    "INDEXATION_STAGNANT_ALERT_ENABLED",
  ],
  site: [
    "SEO_ECRAN_IMAGES_ENABLED",
    "SEO_FICHE_EQUIPE4_ENABLED",
    "SEO_VALIDER_CORRECTION_ENABLED",
    "SEO_PLANS_DECOUPAGE_ENABLED",
    "OG_ARTICLE_CARTE_ENABLED",
    "SEO_ARTICLES_VILLE_ENABLED",
    "SEO_CORRECTEUR_ENABLED",
    "SITEMAP_LASTMOD_REEL_ENABLED",
  ],
  "les-deux": [
    "IDENTITE_SANS_DATE_CREATION_ENABLED",
    "SUJETS_MOTCLE_PAR_TYPE_ENABLED",
    "SUJETS_MOTS_CLES_PROBLEMES_ENABLED",
    "SUJETS_VILLES_ORGANISATIONS_ENABLED",
    "BING_QUOTA_GARDE_ENABLED",
    "SOURCES_TRAFIC_ENABLED",
    "ROBOTS_NOINDEX_LISIBLE_ENABLED",
    "SEO_CORRECTIONS_AUTO_ENABLED",
    "SEO_PLANS_CORRECTION_AUTO_ENABLED",
    "SEO_DEPLOIEMENTS_RELEVE_ENABLED",
    "GSC_SITEMAP_SUBMIT_ENABLED",
    "VIDEOS_SITE_ENABLED",
    "GOOGLE_INDEXING_API_ENABLED",
    "SEO_GOOGLE_COMPTE_SERVICE_ENABLED",
  ],
} as const;

const CAS = Object.entries(PAR_CIBLE).flatMap(([cible, cles]) =>
  cles.map((cle) => [cle, cible] as [string, string]),
);
const listeLire = /cles='(\[[^']*\])'/.exec(lire)?.[1] ?? "[]";
const cleLues = JSON.parse(listeLire) as string[];

describe("G2-6 : interrupteurs manquants, lot 2", () => {
  it.each(CAS)("%s : posable une fois, lisible une fois, au tableau R37 (%s)", (cle, cible) => {
    expect(drapeau.match(new RegExp(`^\\s+- "${cle}"$`, "gm"))?.length).toBe(1);
    expect(cleLues.filter((c) => c === cle)).toHaveLength(1);
    expect(r37).toMatch(new RegExp(`^\\|\\s*\`${cle}\`\\s*\\|\\s*\\**${cible}\\**\\s*\\|`, "m"));
  });
});
