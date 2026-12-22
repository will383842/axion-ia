// Garde du défaut « aucune carte en ligne » (accueil, /fr/equipe, /fr/journee-ia) : une lecture SANS base ou en
// échec n'est jamais une réponse. Elle n'entre pas dans le cache, et la page qui l'a rendue est refaite très vite.
// Le faux `unstable_cache` ci-dessous range vraiment les résultats (par clé) et note la durée demandée.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  membres: [] as unknown[],
  points: [] as unknown[],
  provisoires: [] as unknown[],
  echecBase: false,
  echecProvisoires: false,
  lecturesBase: 0,
  rangees: new Map<string, unknown>(),
  durees: [] as { cle: string; revalidate: number | false | undefined }[],
}));

vi.mock("next/cache", () => ({
  unstable_cache:
    (fn: () => Promise<unknown>, cle: string[], options?: { revalidate?: number | false }) =>
    async () => {
      const k = cle.join("|");
      etat.durees.push({ cle: k, revalidate: options?.revalidate });
      if (etat.rangees.has(k)) return etat.rangees.get(k);
      const valeur = await fn(); // une exception ne range rien, comme le vrai
      etat.rangees.set(k, valeur);
      return valeur;
    },
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("../collaborateurs", () => ({
  listPublishedMembers: async () => {
    etat.lecturesBase += 1;
    if (etat.echecBase) throw new Error("base indisponible");
    return etat.membres;
  },
  listMapPoints: async () => etat.points,
  lireNouveauxArrivants: async () => new Set<string>(),
}));
vi.mock("../provisoire-lecture", () => ({
  listPointsProvisoires: async () => {
    if (etat.echecProvisoires) throw new Error("base indisponible");
    return etat.provisoires;
  },
}));
vi.mock("../types-collaborateur", () => ({ lireTypesCollaborateur: async () => [] }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { nouvelArrivant: "equipe.nouvel_arrivant", logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: async () => false,
}));

import {
  REVALIDATE_APRES_ECHEC_S,
  REVALIDATE_CARTE_S,
  REVALIDATE_SANS_BASE_S,
  lireCarteCollaborateurs,
  lireEquipeAccueil,
  lireEquipeAccueilAvecEtat,
} from "../carte-source";

const membre = (slug: string) => ({
  slug,
  category: "apporteur",
  firstName: slug.charAt(0).toUpperCase() + slug.slice(1),
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle aide les TPE.",
  bioMd: null,
  skills: [],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: null,
  citySlug: null,
  afficherVille: true,
  departmentCode: null,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: true,
  photoKind: "avatar",
  photoUrl256: null,
  photoUrl1024: null,
  photoAlt: null,
  photoConsentAt: null,
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
});
const point = (slug: string) => ({
  slug,
  firstName: slug.charAt(0).toUpperCase() + slug.slice(1),
  category: "apporteur",
  citySlug: null,
  afficherVille: true,
  locationLabel: "Lyon (69)",
  departmentCode: "69",
  latitude: 45.7,
  longitude: 4.8,
});

const BASE_REELLE = "postgresql://u:p@db.interne:5432/axion";
const clesRangees = () => [...etat.rangees.keys()];
const dureeDe = (debut: string) => etat.durees.filter((d) => d.cle.startsWith(debut));

beforeEach(() => {
  etat.membres = [membre("alice")];
  etat.points = [point("alice")];
  etat.provisoires = [];
  etat.echecBase = false;
  etat.echecProvisoires = false;
  etat.lecturesBase = 0;
  etat.rangees.clear();
  etat.durees.length = 0;
  vi.stubEnv("DATABASE_URL", BASE_REELLE);
});
afterEach(() => vi.unstubAllEnvs());

describe("construction sans base (stub.invalid)", () => {
  beforeEach(() => vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub"));

  it("l'accueil apprend que la base est absente, et rien n'est rangé sous la clé de l'équipe", async () => {
    const lecture = await lireEquipeAccueilAvecEtat();
    expect(lecture).toEqual({ etat: "base-absente", fiches: [] });
    expect(clesRangees().some((k) => k.startsWith("equipe-accueil"))).toBe(false);
    expect(etat.lecturesBase).toBe(0);
  });

  it("la page rendue sans base est refaite au bout d'une seconde, pas d'une heure", async () => {
    await lireEquipeAccueil();
    await lireCarteCollaborateurs();
    const signal = dureeDe("carte-lecture-incomplete|base-absente");
    expect(signal.length).toBe(2);
    expect(signal.every((d) => d.revalidate === REVALIDATE_SANS_BASE_S)).toBe(true);
    expect(REVALIDATE_SANS_BASE_S).toBeLessThanOrEqual(5);
    expect(clesRangees().some((k) => k.startsWith("carte-collaborateurs"))).toBe(false);
  });
});

describe("base en panne au moment du rendu", () => {
  it("la liste vide d'une panne n'est pas mise en cache : la lecture suivante retrouve les fiches", async () => {
    etat.echecBase = true;
    expect(await lireEquipeAccueilAvecEtat()).toEqual({ etat: "echec", fiches: [] });
    expect(clesRangees().some((k) => k.startsWith("equipe-accueil"))).toBe(false);
    expect(dureeDe("carte-lecture-incomplete|echec")[0]?.revalidate).toBe(REVALIDATE_APRES_ECHEC_S);
    etat.echecBase = false;
    const apres = await lireEquipeAccueilAvecEtat();
    expect(apres.etat).toBe("ok");
    expect(apres.fiches.map((f) => f.slug)).toEqual(["alice"]);
  });

  it("pages provisoires illisibles : les fiches publiées s'affichent, mais ce résultat partiel n'est pas rangé", async () => {
    etat.echecProvisoires = true;
    const partielle = await lireEquipeAccueilAvecEtat();
    expect(partielle.etat).toBe("echec");
    expect(partielle.fiches.map((f) => f.slug)).toEqual(["alice"]);
    expect(clesRangees().some((k) => k.startsWith("equipe-accueil"))).toBe(false);
    etat.echecProvisoires = false;
    etat.provisoires = [{ ...point("lea-lyon"), firstName: "Léa" }];
    const complete = await lireEquipeAccueilAvecEtat();
    expect(complete.fiches.map((f) => f.slug).sort()).toEqual(["alice", "lea-lyon"]);
  });
});

describe("base lue", () => {
  it("zéro fiche est une réponse : état « ok », rangée une heure, la base n'est pas relue", async () => {
    etat.membres = [];
    etat.points = [];
    expect(await lireEquipeAccueilAvecEtat()).toEqual({ etat: "ok", fiches: [] });
    expect(clesRangees().some((k) => k.startsWith("equipe-accueil"))).toBe(true);
    expect(dureeDe("equipe-accueil")[0]?.revalidate).toBe(REVALIDATE_CARTE_S);
    const lectures = etat.lecturesBase;
    await lireEquipeAccueilAvecEtat();
    expect(etat.lecturesBase).toBe(lectures);
    expect(dureeDe("carte-lecture-incomplete")).toEqual([]);
  });

  it("des fiches : l'accueil et la carte rangent chacun leur lecture, sous leur clé", async () => {
    expect((await lireEquipeAccueil()).map((f) => f.slug)).toEqual(["alice"]);
    await lireCarteCollaborateurs();
    expect(clesRangees().sort()).toEqual(["carte-collaborateurs|v3", "equipe-accueil|v5"]);
  });
});
