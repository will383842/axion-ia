import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PointCarteMembre } from "../collaborateurs";
import type { MembrePublic } from "../depuis-membre";

const lecture = vi.hoisted(() => ({
  membres: [] as unknown[],
  points: [] as unknown[],
  echec: false,
}));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => Promise<unknown>) => fn,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("../collaborateurs", () => ({
  listPublishedMembers: async () => {
    if (lecture.echec) throw new Error("base indisponible");
    return lecture.membres;
  },
  listMapPoints: async () => lecture.points,
  lireNouveauxArrivants: async () => new Set<string>(),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { nouvelArrivant: "equipe.nouvel_arrivant" },
  interrupteurEquipeActif: async () => false,
}));

import { lireEquipeAccueil } from "../carte-source";

const membre = (p: Partial<MembrePublic> & { slug: string }): MembrePublic => ({
  category: "apporteur",
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle aide les TPE à démarrer avec l'IA.",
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
  ...p,
});

const point = (p: Partial<PointCarteMembre> & { slug: string }): PointCarteMembre => ({
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  category: "apporteur",
  citySlug: null,
  afficherVille: true,
  locationLabel: "Lyon (69)",
  departmentCode: "69",
  latitude: 45.7,
  longitude: 4.8,
  ...p,
});

describe("lireEquipeAccueil : équipe publiée de l'accueil", () => {
  beforeEach(() => {
    lecture.echec = false;
    lecture.membres = [];
    lecture.points = [];
  });

  it("base stub ou vide : aucune fiche", async () => {
    expect(await lireEquipeAccueil()).toEqual([]);
  });

  it("lecture en échec : [] sans lever", async () => {
    lecture.echec = true;
    await expect(lireEquipeAccueil()).resolves.toEqual([]);
  });

  it("template automatique : un nouveau collaborateur publié apparaît, prénom seul", async () => {
    lecture.membres = [membre({ slug: "alice" }), membre({ slug: "bruno" })];
    lecture.points = [
      point({ slug: "alice" }),
      point({ slug: "bruno", departmentCode: "13", locationLabel: "Marseille (13)" }),
    ];
    const avant = (await lireEquipeAccueil()).map((f) => f.slug).sort();
    expect(avant).toEqual(["alice", "bruno"]);
    lecture.membres = [...lecture.membres, membre({ slug: "chloe" })];
    lecture.points = [
      ...lecture.points,
      point({ slug: "chloe", departmentCode: "33", locationLabel: "Bordeaux (33)" }),
    ];
    const apres = await lireEquipeAccueil();
    expect(apres.map((f) => f.slug).sort()).toEqual(["alice", "bruno", "chloe"]);
    for (const f of apres) expect(f.nom).toMatch(/^[A-ZÉ][a-zé]+$/);
  });

  it("même filtre que le plan des pages : jamais Williams, Manon ni un slug sans membre publié", async () => {
    lecture.membres = [membre({ slug: "alice" }), membre({ slug: "manon" })];
    lecture.points = [
      point({ slug: "alice" }),
      point({ slug: "manon" }),
      point({ slug: "williams" }),
      point({ slug: "inconnu" }),
    ];
    expect((await lireEquipeAccueil()).map((f) => f.slug)).toEqual(["alice"]);
  });

  it("profils variés : ville masquée, outre-mer, sans département", async () => {
    lecture.membres = [
      membre({ slug: "alice", afficherVille: false }),
      membre({ slug: "bruno" }),
      membre({ slug: "chloe" }),
      membre({ slug: "dora" }),
    ];
    lecture.points = [
      point({ slug: "alice", afficherVille: false }),
      point({ slug: "bruno", departmentCode: "974", locationLabel: "Saint-Denis (974)" }),
      point({ slug: "chloe", departmentCode: "2A", locationLabel: "Ajaccio (2A)" }),
      point({ slug: "dora", departmentCode: null, locationLabel: null }),
    ];
    const slugs = (await lireEquipeAccueil()).map((f) => f.slug).sort();
    expect(slugs).toEqual(["alice", "bruno", "chloe"]);
  });
});
