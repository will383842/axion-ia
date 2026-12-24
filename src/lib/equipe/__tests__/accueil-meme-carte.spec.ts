/**
 * Carte de France absente de l'accueil en ligne (22/12/2026) alors que la Journée IA l'affichait.
 *
 * L'accueil avait sa propre lecture et son propre cache, et l'image est construite sans base (« stub.invalid »,
 * ADR 0026) : la page naissait sans carte, avec une durée de vie d'une heure. Ici, un faux cache qui GARDE ses
 * valeurs et la règle de Next « la plus courte des durées lues l'emporte » rejouent la construction puis la visite.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE_FACTICE = "postgresql://stub:stub@stub.invalid:5432/stub";
const BASE_REELLE = "postgresql://axion:axion@db.interne:5432/axion";

const etat = vi.hoisted(() => ({
  cache: new Map<string, unknown>(),
  /** Durée de vie de la page en cours de rendu, et étiquettes qu'elle porte. */
  duree: Infinity,
  etiquettes: new Set<string>(),
  echec: false,
  membres: [] as unknown[],
  points: [] as unknown[],
}));

vi.mock("next/cache", () => ({
  unstable_cache:
    (
      fn: () => Promise<unknown>,
      cle: string[],
      options: { revalidate?: number; tags?: string[] } = {},
    ) =>
    async () => {
      etat.duree = Math.min(etat.duree, options.revalidate ?? Infinity);
      for (const t of options.tags ?? []) etat.etiquettes.add(t);
      const k = cle.join("|");
      if (!etat.cache.has(k)) etat.cache.set(k, await fn());
      return etat.cache.get(k);
    },
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("../collaborateurs", () => {
  const lire = (cle: "membres" | "points") => async () => {
    if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return [];
    if (etat.echec) throw new Error("base injoignable");
    return etat[cle];
  };
  return {
    listPublishedMembers: lire("membres"),
    listMapPoints: lire("points"),
    lireNouveauxArrivants: async () => new Set<string>(),
  };
});
vi.mock("../provisoire-lecture", () => ({ listPointsProvisoires: async () => [] }));
vi.mock("../types-collaborateur", () => ({ lireTypesCollaborateur: async () => [] }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {},
  interrupteurEquipeActif: async () => false,
}));

import { ETIQUETTE_CARTE_COLLABORATEURS } from "../carte-etiquette";
import { lireCarteCollaborateurs, lireEquipeAccueil } from "../carte-source";

const point = (slug: string, departmentCode: string) => ({
  slug,
  firstName: slug.charAt(0).toUpperCase() + slug.slice(1),
  category: "apporteur",
  citySlug: null,
  afficherVille: false,
  locationLabel: null,
  departmentCode,
  latitude: null,
  longitude: null,
});

const nouvellePage = () => {
  etat.duree = Infinity;
  etat.etiquettes = new Set();
};
const journeeIa = async () => (await lireCarteCollaborateurs()).fiches;
const slugs = (fiches: ReadonlyArray<{ slug: string }>) => fiches.map((f) => f.slug);

describe("accueil : la même carte que la Journée IA", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", BASE_REELLE);
    etat.cache.clear();
    etat.echec = false;
    etat.membres = [];
    etat.points = [point("alice", "69"), point("bruno", "13")];
    nouvellePage();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("mêmes personnes, et une seule entrée de cache pour les deux pages", async () => {
    expect(slugs(await journeeIa())).toEqual(["alice", "bruno"]);
    expect(await lireEquipeAccueil()).toEqual(await journeeIa());
    expect([...etat.cache.keys()]).toEqual(["carte-collaborateurs|v3"]);
  });

  it.each([
    ["accueil", lireEquipeAccueil],
    ["Journée IA", journeeIa],
  ])(
    "%s construit sans base : page à refaire en une minute, puis la carte est là",
    async (_nom, lire) => {
      vi.stubEnv("DATABASE_URL", BASE_FACTICE);
      expect(await lire()).toEqual([]);
      expect(etat.duree).toBeLessThanOrEqual(60);
      // La mise en ligne expire cette étiquette : la page construite sans base doit la porter.
      expect(etat.etiquettes).toContain(ETIQUETTE_CARTE_COLLABORATEURS);

      // Même cache, vraie base : le vide de la construction ne doit pas ressortir.
      vi.stubEnv("DATABASE_URL", BASE_REELLE);
      nouvellePage();
      expect(slugs(await lire())).toEqual(["alice", "bruno"]);
      expect(etat.duree).toBe(3600);
    },
  );

  it("base injoignable : page à refaire en une minute, et rien de vide en cache", async () => {
    etat.echec = true;
    expect(await lireEquipeAccueil()).toEqual([]);
    expect(etat.duree).toBeLessThanOrEqual(60);
    etat.echec = false;
    expect(slugs(await lireEquipeAccueil())).toEqual(["alice", "bruno"]);
  });

  it("base présente mais sans fiche : vraie réponse, gardée une heure", async () => {
    etat.points = [];
    expect(await lireEquipeAccueil()).toEqual([]);
    expect(etat.duree).toBe(3600);
  });
});
