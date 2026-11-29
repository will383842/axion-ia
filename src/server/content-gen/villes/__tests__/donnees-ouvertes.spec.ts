import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import {
  ATTENTE_REPRISE_MS,
  INTERVALLE_MIN_MS,
  SECTIONS_NAF,
  collecterCommune,
  collecterToutesCommunes,
  creerLimiteur,
  ilYA12Mois,
  resoudreCodeInsee,
  urlCreations,
  urlCreationsSansFiltre,
  urlEntreprises,
  urlGeo,
  urlSection,
  type Attente,
  type DependancesCollecte,
  type FetchHttp,
  type ReponseHttp,
} from "../../../../../scripts/content-gen/collecte-donnees-ouvertes-villes";
import type { VilleEconomicData } from "@/content/villes/economic-data/types";
import { contenuDepuisEntree } from "../contenu-ville";
import { blocsDepuisDonneesOuvertes, type DonneesOuvertesVille } from "../donnees-ouvertes";
import { evaluerPageVille, type ContenuVille } from "../porte-qualite-ville";
import { lireDonneesOuvertes } from "../verdicts-villes";

const URL_GEO_00000 =
  "https://geo.api.gouv.fr/communes/00000?fields=nom,code,population,epci,departement,region";
const URL_ENTREPRISES_00000 =
  "https://recherche-entreprises.api.gouv.fr/search?code_commune=00000&etat_administratif=A&per_page=1";
const URL_NOM_VILLE_FICTIVE =
  "https://geo.api.gouv.fr/communes?nom=Ville%20fictive&fields=nom,code";

const SOURCES = {
  geo: URL_GEO_00000,
  entreprises: URL_ENTREPRISES_00000,
} as const;

const DONNEES: DonneesOuvertesVille = {
  slug: "ville-fictive",
  codeInsee: "00000",
  collecteLe: "2026-11-29T12:00:00.000Z",
  population: 12345,
  epci: "Communauté fictive",
  departement: "Département fictif",
  region: "Région fictive",
  etablissementsActifs: 1000,
  parSection: [
    { section: "F", libelle: "Construction", etablissements: 300 },
    {
      section: "G",
      libelle: "Commerce, réparation d'automobiles et de motocycles",
      etablissements: 200,
    },
    {
      section: "M",
      libelle: "Activités spécialisées, scientifiques et techniques",
      etablissements: 100,
    },
    { section: "Q", libelle: "Santé humaine et action sociale", etablissements: 50 },
    { section: "J", libelle: "Information et communication", etablissements: 40 },
    { section: "C", libelle: "Fabrication", etablissements: 10 },
  ],
  creations12Mois: 42,
  sources: SOURCES,
};

function texteDesBlocs(blocs: ReturnType<typeof blocsDepuisDonneesOuvertes>): string {
  return blocs.map((bloc) => bloc.texte).join(" ");
}

describe("blocsDepuisDonneesOuvertes", () => {
  it("produit trois blocs sourcés et lisibles", () => {
    const blocs = blocsDepuisDonneesOuvertes(DONNEES);
    expect(blocs.map((bloc) => bloc.id)).toEqual([
      "population-epci",
      "etablissements-actifs",
      "secteurs-par-section",
    ]);
    expect(blocs[0]!.source).toBe(URL_GEO_00000);
    expect(blocs[1]!.source).toBe(URL_ENTREPRISES_00000);
    expect(blocs[2]!.source).toBe(URL_ENTREPRISES_00000);
    for (const bloc of blocs) {
      expect(bloc.texte.length).toBeGreaterThan(0);
      expect(bloc.texte).not.toMatch(/\bundefined\b|\bnull\b|\{\{?/);
      expect(bloc.texte.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(4);
    }
  });

  it("cite explicitement la population, l'EPCI, le département et la région", () => {
    const blocs = blocsDepuisDonneesOuvertes(DONNEES);
    expect(blocs[0]!.texte).toBe(
      "La commune (code INSEE 00000) compte 12345 habitants. " +
        "Elle est membre de l'EPCI Communauté fictive. " +
        "Elle se situe dans le département Département fictif, en région Région fictive.",
    );
    for (const attendu of [
      "00000",
      "12345 habitants",
      "Communauté fictive",
      "Département fictif",
      "Région fictive",
    ]) {
      expect(blocs[0]!.texte).toContain(attendu);
    }
  });

  it("reprend exactement les chiffres des données", () => {
    const texte = texteDesBlocs(blocsDepuisDonneesOuvertes(DONNEES));
    for (const chiffre of ["12345", "1000", "300", "200", "100", "50", "40"]) {
      expect(texte, `chiffre ${chiffre}`).toContain(chiffre);
    }
    expect(texte).toContain("60,0");
  });

  it("rougit si un chiffre est remplacé par un chiffre inventé", () => {
    const autresDonnees: DonneesOuvertesVille = {
      ...DONNEES,
      population: 4321,
      etablissementsActifs: 987,
      parSection: [
        { section: "F", libelle: "Construction", etablissements: 321 },
        { section: "G", libelle: "Commerce", etablissements: 210 },
        { section: "M", libelle: "Activités spécialisées", etablissements: 123 },
      ],
    };
    const texte = texteDesBlocs(blocsDepuisDonneesOuvertes(autresDonnees));
    expect(texte).toContain("4321");
    expect(texte).toContain("987");
    expect(texte).toContain("321");
    expect(texte).toContain("210");
    expect(texte).toContain("123");
    expect(texte).not.toContain("12345");
    expect(texte).not.toContain("1000");
    expect(texte).not.toContain("9999");
  });

  it("ne produit aucun bloc quand les données sont absentes", () => {
    expect(blocsDepuisDonneesOuvertes(undefined)).toEqual([]);
  });

  it("supporte une section manquante sans créer de bloc vide", () => {
    const partiel: DonneesOuvertesVille = {
      ...DONNEES,
      parSection: DONNEES.parSection.slice(0, 2),
    };
    const blocs = blocsDepuisDonneesOuvertes(partiel);
    expect(blocs).toHaveLength(3);
    for (const bloc of blocs) {
      expect(bloc.texte.length).toBeGreaterThan(0);
      expect(bloc.texte).not.toMatch(/\bundefined\b|\bnull\b/);
    }

    const sansSection: DonneesOuvertesVille = { ...DONNEES, parSection: [] };
    expect(blocsDepuisDonneesOuvertes(sansSection).map((bloc) => bloc.id)).toEqual([
      "population-epci",
    ]);
  });

  it("exclut les sections à zéro établissement", () => {
    // Deux sections seulement : sans le filtre `> 0`, la section vide entrerait dans les
    // trois (et les cinq) premières et apparaîtrait donc dans les textes.
    const avecZero: DonneesOuvertesVille = {
      ...DONNEES,
      parSection: [
        { section: "F", libelle: "Construction", etablissements: 300 },
        { section: "A", libelle: "Agriculture, sylviculture et pêche", etablissements: 0 },
      ],
    };
    const blocs = blocsDepuisDonneesOuvertes(avecZero);
    const texte = texteDesBlocs(blocs);
    expect(texte).not.toContain("Agriculture, sylviculture et pêche");
    expect(blocs[1]!.texte).toBe(
      "Sur 1000 établissements actifs recensés, la section la plus représentée est " +
        "Construction (300 établissements), soit 30,0 % du total.",
    );
  });

  it("ne produit pas le bloc d'établissements quand le total est zéro", () => {
    const sansEtablissements: DonneesOuvertesVille = {
      ...DONNEES,
      etablissementsActifs: 0,
    };
    expect(blocsDepuisDonneesOuvertes(sansEtablissements).map((bloc) => bloc.id)).toEqual([
      "population-epci",
      "secteurs-par-section",
    ]);
  });

  it("reste lisible quand l'EPCI, le département ou la région sont vides", () => {
    const sansRattachement: DonneesOuvertesVille = {
      ...DONNEES,
      epci: "",
      departement: "",
      region: "",
    };
    expect(blocsDepuisDonneesOuvertes(sansRattachement)[0]!.texte).toBe(
      "La commune (code INSEE 00000) compte 12345 habitants.",
    );

    const sansDepartement: DonneesOuvertesVille = { ...DONNEES, departement: "" };
    const texteSansDepartement = blocsDepuisDonneesOuvertes(sansDepartement)[0]!.texte;
    expect(texteSansDepartement).not.toContain("département");
    expect(texteSansDepartement).toContain("en région Région fictive.");

    const sansRegion: DonneesOuvertesVille = { ...DONNEES, region: "" };
    const texteSansRegion = blocsDepuisDonneesOuvertes(sansRegion)[0]!.texte;
    expect(texteSansRegion).not.toContain("région");
    expect(texteSansRegion).toContain("dans le département Département fictif.");
  });

  it("emploie les formulations au singulier pour une seule section", () => {
    const uneSection: DonneesOuvertesVille = {
      ...DONNEES,
      parSection: [{ section: "F", libelle: "Construction", etablissements: 300 }],
    };
    const blocs = blocsDepuisDonneesOuvertes(uneSection);
    expect(blocs).toHaveLength(3);
    expect(blocs[1]!.texte).toBe(
      "Sur 1000 établissements actifs recensés, la section la plus représentée est " +
        "Construction (300 établissements), soit 30,0 % du total.",
    );
    expect(blocs[2]!.texte).toBe(
      "La section d'activité la plus représentée est Construction (300 établissements).",
    );
  });

  it("passe la porte de qualité : sources publiques, aucun gabarit", () => {
    const blocs = blocsDepuisDonneesOuvertes(DONNEES);
    const contenu: ContenuVille = {
      slug: DONNEES.slug,
      nom: "Ville fictive",
      blocsFaits: blocs,
      texteVisible: texteDesBlocs(blocs),
      exempleIa:
        "Une entreprise fictive peut utiliser un assistant pour trier ses demandes, " +
        "préparer ses devis et suivre ses relances chaque semaine avec méthode.",
    };
    const verdict = evaluerPageVille(DONNEES.slug, contenu, []);
    expect(verdict.raisons).toEqual([]);
    expect(verdict.publiable).toBe(true);
  });
});

describe("contenuDepuisEntree avec données ouvertes", () => {
  it("n'ajoute rien quand le champ est absent", () => {
    const contenu = contenuDepuisEntree({ slug: "ville-fictive", nameFr: "Ville fictive" });
    expect(contenu.blocsFaits).toEqual([]);
    expect(contenu.texteVisible).toBe("");
  });

  it("ajoute les blocs de données ouvertes après les blocs existants", () => {
    const economicData: VilleEconomicData = {
      topSectorsNaf: [
        {
          naf: "F",
          label: "Construction",
          source: "https://www.insee.fr/fr/statistiques/0000000",
          verifiedOn: "2026-01-01",
        },
      ],
      statsInsee: {
        anneeReference: 2026,
        source: "https://www.insee.fr/fr/statistiques/0000000",
        verifiedOn: "2026-01-01",
      },
      lastReviewedOn: "2026-01-01",
      reviewedBy: "test",
    };
    const contenu = contenuDepuisEntree({
      slug: "ville-fictive",
      nameFr: "Ville fictive",
      economicData,
      donneesOuvertes: DONNEES,
    });
    expect(contenu.blocsFaits.map((bloc) => bloc.id)).toEqual([
      "secteurs-dominants",
      "stats-insee",
      "population-epci",
      "etablissements-actifs",
      "secteurs-par-section",
    ]);
    expect(contenu.texteVisible.length).toBeGreaterThan(0);
  });
});

function reponse(corps: unknown, init: { ok?: boolean; status?: number } = {}): ReponseHttp {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => corps,
  };
}

interface OptionsServeur {
  readonly codeInsee?: string;
  readonly sectionIndisponible?: string;
}

function serveurComplet(options: OptionsServeur = {}): { fetchHttp: FetchHttp; appels: string[] } {
  const code = options.codeInsee ?? "00000";
  const appels: string[] = [];
  const fetchHttp: FetchHttp = async (url) => {
    appels.push(url);
    if (url === urlGeo(code)) {
      return reponse({
        nom: "Ville fictive",
        code,
        population: 12345,
        epci: { nom: "EPCI fictif" },
        departement: { nom: "Département fictif" },
        region: { nom: "Région fictive" },
      });
    }
    if (url.includes("date_creation_min=")) {
      return reponse({ total_results: 42 });
    }
    if (url.includes("section_activite_principale=")) {
      const section = new URL(url).searchParams.get("section_activite_principale") ?? "";
      if (section === options.sectionIndisponible) {
        return reponse({}, { ok: false, status: 500 });
      }
      const effectifs: Record<string, number> = { F: 300, G: 200, M: 100 };
      return reponse({ total_results: effectifs[section] ?? 1 });
    }
    return reponse({ total_results: 1000 });
  };
  return { fetchHttp, appels };
}

function depsAvec(fetchHttp: FetchHttp, attendre: Attente = async () => {}): DependancesCollecte {
  return {
    fetch: fetchHttp,
    attendre,
    limiteur: creerLimiteur(attendre),
    maintenant: () => new Date("2026-11-29T12:00:00.000Z"),
  };
}

function reprises(attendre: {
  readonly mock: { readonly calls: ReadonlyArray<ReadonlyArray<unknown>> };
}): number[] {
  return attendre.mock.calls
    .map((appel) => appel[0])
    .filter((ms): ms is number => typeof ms === "number" && ms !== INTERVALLE_MIN_MS);
}

const COMMUNE = { slug: "ville-fictive", nom: "Ville fictive", codeInsee: "00000" };

describe("collecterCommune", () => {
  it("collecte une commune et signe chaque source par l'URL exacte", async () => {
    const serveur = serveurComplet();
    const donnees = await collecterCommune(COMMUNE, depsAvec(serveur.fetchHttp));
    expect(donnees).toBeDefined();
    expect(donnees).toMatchObject({
      slug: "ville-fictive",
      codeInsee: "00000",
      collecteLe: "2026-11-29T12:00:00.000Z",
      population: 12345,
      epci: "EPCI fictif",
      departement: "Département fictif",
      region: "Région fictive",
      etablissementsActifs: 1000,
      creations12Mois: 42,
    });
    expect(donnees!.parSection).toHaveLength(SECTIONS_NAF.length);
    expect(donnees!.parSection[0]).toEqual({
      section: "F",
      libelle: "Construction",
      etablissements: 300,
    });
    expect(urlGeo("00000")).toBe(URL_GEO_00000);
    expect(urlEntreprises("00000")).toBe(URL_ENTREPRISES_00000);
    expect(donnees!.sources.geo).toBe(URL_GEO_00000);
    expect(donnees!.sources.entreprises).toBe(URL_ENTREPRISES_00000);
  });

  it("résout le code INSEE par nom quand il manque", async () => {
    const serveur = serveurComplet();
    const appels: string[] = [];
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      if (url === URL_NOM_VILLE_FICTIVE) {
        return reponse([{ nom: "Ville fictive", code: "00000" }]);
      }
      return serveur.fetchHttp(url);
    };
    const donnees = await collecterCommune(
      { slug: "ville-fictive", nom: "Ville fictive" },
      depsAvec(fetchHttp),
    );
    expect(appels[0]).toBe(URL_NOM_VILLE_FICTIVE);
    expect(donnees).toBeDefined();
    expect(donnees!.codeInsee).toBe("00000");
  });

  it("ne résout pas un code quand la réponse n'est pas une liste", async () => {
    const fetchHttp: FetchHttp = async () => reponse({ code: "00000" });
    expect(await resoudreCodeInsee("Ville fictive", depsAvec(fetchHttp))).toBeUndefined();
  });

  it("réessaie trois fois une requête en échec puis réussit", async () => {
    const serveur = serveurComplet();
    let echecs = 2;
    const appels: string[] = [];
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      if (url === urlGeo("00000") && echecs > 0) {
        echecs -= 1;
        return reponse({}, { ok: false, status: 500 });
      }
      return serveur.fetchHttp(url);
    };
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp));
    expect(donnees).toBeDefined();
    expect(appels.filter((url) => url === urlGeo("00000"))).toHaveLength(3);
  });

  it("attend entre deux tentatives et jamais après la dernière", async () => {
    const serveur = serveurComplet();
    let echecs = 2;
    const fetchHttp: FetchHttp = async (url) => {
      if (url === urlGeo("00000") && echecs > 0) {
        echecs -= 1;
        return reponse({}, { ok: false, status: 500 });
      }
      return serveur.fetchHttp(url);
    };
    const attendre = vi.fn(async (_ms: number) => {});
    await collecterCommune(COMMUNE, depsAvec(fetchHttp, attendre));
    expect(reprises(attendre)).toEqual([ATTENTE_REPRISE_MS, ATTENTE_REPRISE_MS * 2]);
  });

  it("abandonne une commune après trois tentatives en échec", async () => {
    const appels: string[] = [];
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      return reponse({}, { ok: false, status: 500 });
    };
    const attendre = vi.fn(async (_ms: number) => {});
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp, attendre));
    expect(donnees).toBeUndefined();
    expect(appels).toHaveLength(3);
    expect(reprises(attendre)).toEqual([ATTENTE_REPRISE_MS, ATTENTE_REPRISE_MS * 2]);
  });

  it("réessaie un 429 puis réussit", async () => {
    const serveur = serveurComplet();
    const appels: string[] = [];
    let premiers = 1;
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      if (url === urlGeo("00000") && premiers > 0) {
        premiers -= 1;
        return reponse({}, { ok: false, status: 429 });
      }
      return serveur.fetchHttp(url);
    };
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp));
    expect(donnees).toBeDefined();
    expect(appels.filter((url) => url === urlGeo("00000"))).toHaveLength(2);
  });

  it("abandonne après trois réponses 429", async () => {
    const appels: string[] = [];
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      return reponse({}, { ok: false, status: 429 });
    };
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp));
    expect(donnees).toBeUndefined();
    expect(appels).toHaveLength(3);
  });

  it("ne réessaie pas un 400 définitif", async () => {
    const appels: string[] = [];
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      return reponse({}, { ok: false, status: 400 });
    };
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp));
    expect(donnees).toBeUndefined();
    expect(appels).toHaveLength(1);
  });

  it("espace les requêtes à cinq par seconde", async () => {
    const serveur = serveurComplet();
    const attendre = vi.fn(async (_ms: number) => {});
    const donnees = await collecterCommune(COMMUNE, depsAvec(serveur.fetchHttp, attendre));
    expect(donnees).toBeDefined();
    expect(INTERVALLE_MIN_MS).toBe(200);
    // geo + total + 21 sections + total sans filtre de date + créations sur 12 mois.
    expect(serveur.appels).toHaveLength(1 + 1 + SECTIONS_NAF.length + 2);
    const attentesLimiteur = attendre.mock.calls.filter(([ms]) => ms === 200);
    expect(attentesLimiteur).toHaveLength(serveur.appels.length - 1);
  });

  it("continue quand une section est indisponible", async () => {
    const serveur = serveurComplet({ sectionIndisponible: "U" });
    const donnees = await collecterCommune(COMMUNE, depsAvec(serveur.fetchHttp));
    expect(donnees).toBeDefined();
    expect(donnees!.parSection).toHaveLength(SECTIONS_NAF.length - 1);
    expect(donnees!.parSection.some((section) => section.section === "U")).toBe(false);
  });

  it("n'invente pas les créations quand date_creation_min est refusé (400)", async () => {
    const serveur = serveurComplet();
    const appels: string[] = [];
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      if (url.includes("date_creation_min=")) {
        return reponse({}, { ok: false, status: 400 });
      }
      return serveur.fetchHttp(url);
    };
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp));
    expect(donnees).toBeDefined();
    expect(donnees && "creations12Mois" in donnees).toBe(false);
    expect(appels.filter((url) => url.includes("date_creation_min="))).toHaveLength(1);
  });

  it("réessaie trois fois un 500 sur les créations puis n'invente rien", async () => {
    const serveur = serveurComplet();
    const appels: string[] = [];
    const fetchHttp: FetchHttp = async (url) => {
      appels.push(url);
      if (url.includes("date_creation_min=")) {
        return reponse({}, { ok: false, status: 500 });
      }
      return serveur.fetchHttp(url);
    };
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp));
    expect(donnees).toBeDefined();
    expect(donnees && "creations12Mois" in donnees).toBe(false);
    expect(appels.filter((url) => url.includes("date_creation_min="))).toHaveLength(3);
  });

  it("n'invente pas les créations quand le filtre de date est ignoré (200 identique)", async () => {
    const serveur = serveurComplet();
    const fetchHttp: FetchHttp = async (url) => {
      if (url.includes("date_creation_min=")) {
        return reponse({ total_results: 1000 });
      }
      return serveur.fetchHttp(url);
    };
    const donnees = await collecterCommune(COMMUNE, depsAvec(fetchHttp));
    expect(donnees).toBeDefined();
    expect(donnees && "creations12Mois" in donnees).toBe(false);
  });

  it("produit les créations quand le filtre de date change le total", async () => {
    const serveur = serveurComplet();
    const donnees = await collecterCommune(COMMUNE, depsAvec(serveur.fetchHttp));
    expect(donnees!.creations12Mois).toBe(42);
  });
});

describe("urls et bornes des 12 derniers mois", () => {
  it("recule d'exactement un an", () => {
    expect(ilYA12Mois(new Date("2026-11-29T12:00:00.000Z")).toISOString()).toBe(
      "2025-11-29T12:00:00.000Z",
    );
  });

  it("ramène un 29 février au 28 février de l'année précédente", () => {
    expect(ilYA12Mois(new Date("2028-02-29T00:00:00.000Z")).toISOString()).toBe(
      "2027-02-28T00:00:00.000Z",
    );
  });

  it("change d'année sans dériver", () => {
    expect(ilYA12Mois(new Date("2026-01-15T08:30:00.000Z")).toISOString()).toBe(
      "2025-01-15T08:30:00.000Z",
    );
  });

  it("produit l'URL exacte des créations sur 12 mois", () => {
    expect(urlCreations("00000", ilYA12Mois(new Date("2026-11-29T12:00:00.000Z")))).toBe(
      "https://recherche-entreprises.api.gouv.fr/search?" +
        "code_commune=00000&per_page=1&date_creation_min=2025-11-29",
    );
  });

  it("produit l'URL exacte sans filtre de date", () => {
    expect(urlCreationsSansFiltre("00000")).toBe(
      "https://recherche-entreprises.api.gouv.fr/search?code_commune=00000&per_page=1",
    );
  });

  it("produit l'URL exacte d'une section", () => {
    expect(urlSection("00000", "F")).toBe(
      "https://recherche-entreprises.api.gouv.fr/search?" +
        "code_commune=00000&etat_administratif=A&per_page=1&section_activite_principale=F",
    );
  });
});

describe("collecterToutesCommunes", () => {
  it("ne refait pas une commune déjà écrite (reprise)", async () => {
    const serveur = serveurComplet({ codeInsee: "22222" });
    const ecrites: string[] = [];
    const bilan = await collecterToutesCommunes(
      [
        { slug: "deja-faite", nom: "Déjà faite", codeInsee: "11111" },
        { slug: "a-faire", nom: "À faire", codeInsee: "22222" },
      ],
      depsAvec(serveur.fetchHttp),
      { existe: (slug) => slug === "deja-faite", ecrire: (slug) => ecrites.push(slug) },
    );
    expect(bilan).toEqual({ collectees: 1, ignorees: 1, enEchec: 0 });
    expect(ecrites).toEqual(["a-faire"]);
    expect(serveur.appels.some((url) => url.includes("11111"))).toBe(false);
  });

  it("une commune en erreur n'arrête pas les suivantes", async () => {
    const serveur = serveurComplet({ codeInsee: "22222" });
    const fetchHttp: FetchHttp = async (url) => {
      if (url.includes("/communes/11111?")) {
        return reponse({}, { ok: false, status: 500 });
      }
      return serveur.fetchHttp(url);
    };
    const ecrites: string[] = [];
    const bilan = await collecterToutesCommunes(
      [
        { slug: "en-erreur", nom: "En erreur", codeInsee: "11111" },
        { slug: "a-faire", nom: "À faire", codeInsee: "22222" },
      ],
      depsAvec(fetchHttp),
      { existe: () => false, ecrire: (slug) => ecrites.push(slug) },
    );
    expect(bilan).toEqual({ collectees: 1, ignorees: 0, enEchec: 1 });
    expect(ecrites).toEqual(["a-faire"]);
  });
});

describe("lireDonneesOuvertes", () => {
  const dossier = mkdtempSync(join(tmpdir(), "villes-donnees-ouvertes-"));
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));

  it("renvoie undefined quand le fichier est absent", () => {
    expect(lireDonneesOuvertes("absente", dossier)).toBeUndefined();
  });

  it("renvoie undefined quand le JSON est invalide", () => {
    writeFileSync(join(dossier, "invalide.json"), "{ pas du json", "utf8");
    expect(lireDonneesOuvertes("invalide", dossier)).toBeUndefined();
  });

  it("renvoie undefined quand le JSON est valide mais d'une autre forme", () => {
    writeFileSync(join(dossier, "partiel.json"), JSON.stringify({ slug: "ville-fictive" }), "utf8");
    expect(lireDonneesOuvertes("partiel", dossier)).toBeUndefined();

    writeFileSync(
      join(dossier, "section-invalide.json"),
      JSON.stringify({ ...DONNEES, parSection: [{ section: "F" }] }),
      "utf8",
    );
    expect(lireDonneesOuvertes("section-invalide", dossier)).toBeUndefined();

    writeFileSync(join(dossier, "nombre.json"), JSON.stringify(42), "utf8");
    expect(lireDonneesOuvertes("nombre", dossier)).toBeUndefined();
  });

  it("lit un fichier conforme", () => {
    writeFileSync(join(dossier, "conforme.json"), JSON.stringify(DONNEES), "utf8");
    expect(lireDonneesOuvertes("conforme", dossier)).toEqual(DONNEES);
  });
});
