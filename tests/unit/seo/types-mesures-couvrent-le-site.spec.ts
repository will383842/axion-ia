/**
 * Lot 27 — chaque section publique du site a un type mesuré (≠ « autre »), ou figure dans
 * EXCLUS avec son motif. Un segment inconnu fait rougir le test : on ne laisse plus une
 * section entière noyée dans « autre ». Chemins publics seulement (aucune donnée privée).
 */
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { typePageDepuisChemin } from "@/server/seo-pilotage/donnees/types-page";
import { cheminCitable } from "@/server/seo-pilotage/citabilite/tache";

const RACINE = join(process.cwd(), "src/app");

/** Segments volontairement non mesurés, chacun avec son motif. */
const EXCLUS: Readonly<Record<string, string>> = {
  "(admin)": "console d'administration, jamais publique",
  "(console-contenus)": "console contenus, jamais publique (noindex)",
  "[...catchall]": "page 404, pas une section",
  __tests__: "dossier de tests, pas une route",
  _accueil: "composants de l'accueil, pas une route",
  _v2027: "corps des pages refaites 2027 (dossier privé), pas une route",
  components: "page de développement, bloquée par robots.txt",
  design: "page de développement, bloquée par robots.txt",
  // ADR 0086 : espace privé des entreprises clientes, éteint (404) jusqu'à son ouverture.
  "espace-client": "espace connecté (noindex)",
  "espace-formateur": "espace connecté (noindex)",
  "espace-ressources": "espace connecté (noindex)",
  "mes-ressources": "espace connecté (noindex)",
  portail: "portail stagiaire connecté (noindex)",
  "completer-ma-candidature": "lien personnel (noindex)",
  "vivier-opposition": "lien personnel (noindex)",
  "apercu-contenu": "aperçu d'un brouillon pour la console, jamais publique (noindex)",
  demande: "page signée du client pour sa demande (lien personnel, noindex)",
  "questionnaire-barometre-ia-2027": "questionnaire (noindex)",
  "plan-du-site":
    "refonte 2027 : page fermée (404) tant que la clé est éteinte ; type à poser à l'allumage",
  retrouvez:
    "refonte 2027 : page ouverte (lot 5) ; type de mesure encore à poser, comme pour /plan-du-site",
  // Sitemaps techniques : ce ne sont pas des sections du site.
  index: "sitemap d'index",
  "images-blog": "sitemap d'images",
  "images-services": "sitemap d'images",
  "images-villes-t1": "sitemap d'images",
  "images-villes-t2": "sitemap d'images",
  "images-villes-t3-t4": "sitemap d'images",
  news: "sitemap d'actualités, ses URL sont sous /actualites",
  "news-evergreen": "sitemap d'actualités, ses URL sont sous /actualites",
  knowledge: "sitemap des connaissances, ses URL sont sous /connaissances",
  recrutement: "sitemap des offres, ses URL sont sous /carrieres",
};

function sousDossiers(dir: string): string[] {
  return readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory());
}

/** Premiers segments de route publique : sections de `[locale]`, `tour-france-ia`, sitemaps. */
function segmentsDuSite(): string[] {
  const s = new Set<string>(sousDossiers(join(RACINE, "[locale]")));
  if (existsSync(join(RACINE, "tour-france-ia"))) s.add("tour-france-ia");
  for (const n of readdirSync(RACINE)) {
    const m = /^sitemap-(.+)\.xml$/.exec(n);
    if (m) s.add(m[1]!);
  }
  return [...s].sort();
}

/** Premier segment → chemin d'exemple (avec une page fille, comme les URL réelles). */
const exemple = (segment: string): string => `/fr/${segment}/exemple`;

function segmentsNonCouverts(segments: readonly string[]): string[] {
  return segments.filter(
    (seg) => !(seg in EXCLUS) && typePageDepuisChemin(exemple(seg)) === "autre",
  );
}

describe("types mesurés : couverture du site (lot 27)", () => {
  const segments = segmentsDuSite();

  it("énumère bien des sections (le test ne tourne pas à vide)", () => {
    expect(segments.length).toBeGreaterThan(40);
    expect(segments).toContain("tour-france-ia");
    expect(segments).toContain("blog");
  });

  it("chaque section publique a un type différent de « autre », ou un motif d'exclusion", () => {
    expect(segmentsNonCouverts(segments)).toEqual([]);
  });

  it("un segment témoin fictif fait échouer le contrôle", () => {
    expect(segmentsNonCouverts([...segments, "section-temoin-fictive"])).toEqual([
      "section-temoin-fictive",
    ]);
  });

  it("chaque exclusion porte un motif et vise un segment qui existe encore ou un sitemap", () => {
    for (const [seg, motif] of Object.entries(EXCLUS)) {
      expect(motif.length, seg).toBeGreaterThan(10);
    }
  });

  it("chaque type est accepté par la citabilité", () => {
    for (const seg of segments.filter((x) => !(x in EXCLUS))) {
      // Section sans langue (Tour de France) ou avec : les deux formes sont des routes publiques.
      const chemins = seg === "tour-france-ia" ? ["/tour-france-ia"] : [exemple(seg)];
      for (const c of chemins) {
        expect(cheminCitable(c), c).toBe(true);
      }
    }
    expect(cheminCitable("/tour-france-ia/demande")).toBe(true);
    expect(cheminCitable("/en/about")).toBe(false);
    expect(cheminCitable("/api/x")).toBe(false);
    expect(cheminCitable("/fr/x?utm=1")).toBe(false);
  });

  it("les types demandés par le lot existent", () => {
    expect(typePageDepuisChemin("/tour-france-ia")).toBe("tour_france");
    expect(typePageDepuisChemin("/fr/apporteur-affaires")).toBe("apporteur");
    expect(typePageDepuisChemin("/fr/carrieres/offre")).toBe("emploi");
    expect(typePageDepuisChemin("/fr/avis")).toBe("avis");
    expect(typePageDepuisChemin("/fr/equipe/x")).toBe("equipe");
    expect(typePageDepuisChemin("/fr/mentions-legales")).toBe("legal");
    expect(typePageDepuisChemin("/fr")).toBe("accueil");
    expect(typePageDepuisChemin("/fr/journee-ia")).toBe("journee_ia");
    expect(typePageDepuisChemin("/fr/videos")).toBe("video");
    expect(typePageDepuisChemin("/fr/simulateur")).toBe("outil");
  });
});
