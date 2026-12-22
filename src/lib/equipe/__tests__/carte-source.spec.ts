import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PointCarteMembre } from "../collaborateurs";

const lecture = vi.hoisted(() => ({
  points: [] as unknown[],
  recents: new Set<string>(),
  echecRecents: false,
  nouvelArrivantAllume: true,
  lus: 0,
  provisoires: [] as unknown[],
  echecProvisoires: false,
}));

vi.mock("next/cache", () => ({
  // Passe-plat : exécute la lecture, comme un cache vide.
  unstable_cache: (fn: () => Promise<unknown>) => fn,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("../collaborateurs", () => ({
  listPublishedMembers: async () => [],
  listMapPoints: async () => lecture.points,
  lireNouveauxArrivants: async () => {
    lecture.lus += 1;
    if (lecture.echecRecents) throw new Error("base indisponible");
    return lecture.recents;
  },
}));

vi.mock("../provisoire-lecture", () => ({
  listPointsProvisoires: async () => {
    if (lecture.echecProvisoires) throw new Error("base indisponible");
    return lecture.provisoires;
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { nouvelArrivant: "equipe.nouvel_arrivant" },
  // Seul `equipe.nouvel_arrivant` est piloté ici ; tout autre interrupteur reste éteint.
  interrupteurEquipeActif: async (cle: string) =>
    cle === "equipe.nouvel_arrivant" && lecture.nouvelArrivantAllume,
}));

import { preparerCarte } from "@/components/equipe/carte-donnees";

import { lireCarteCollaborateurs, lireProvisoiresDuDepartement } from "../carte-source";

const point = (p: Partial<PointCarteMembre> & { slug: string }): PointCarteMembre => ({
  firstName: p.slug.charAt(0).toUpperCase() + p.slug.slice(1),
  category: "apporteur",
  citySlug: null,
  afficherVille: true,
  locationLabel: "Villetest (38)",
  departmentCode: "38",
  latitude: 45.19,
  longitude: 5.72,
  ...p,
});

describe("lireCarteCollaborateurs : source unique de la carte", () => {
  beforeEach(() => {
    lecture.recents = new Set();
    lecture.echecRecents = false;
    lecture.nouvelArrivantAllume = true;
    lecture.lus = 0;
    lecture.provisoires = [];
    lecture.echecProvisoires = false;
    lecture.points = [
      point({
        slug: "alice",
        departmentCode: "38",
        locationLabel: "Villetest (38)",
        citySlug: "villetest",
      }),
      point({ slug: "bruno", departmentCode: "69", locationLabel: "Lyon (69)", citySlug: "lyon" }),
      point({
        slug: "chloe",
        departmentCode: "13",
        locationLabel: "Marseille (13)",
        citySlug: "marseille",
      }),
      point({ slug: "sans-dep", departmentCode: null, locationLabel: null }),
    ];
  });

  it("une fiche avec département est présente dans la France, sa région et son département", async () => {
    const france = await lireCarteCollaborateurs();
    const region = await lireCarteCollaborateurs({ region: "auvergne-rhone-alpes" });
    const dep = await lireCarteCollaborateurs({ departement: "38" });
    expect(france.fiches.map((f) => f.slug)).toEqual(
      expect.arrayContaining(["alice", "bruno", "chloe"]),
    );
    expect(region.fiches.map((f) => f.slug).sort()).toEqual(["alice", "bruno"]);
    expect(dep.fiches.map((f) => f.slug)).toEqual(["alice"]);
    expect(preparerCarte(dep.fiches).total).toBe(1);
  });

  it("une page provisoire dont les 90 jours passent pendant que la carte est en cache disparaît à la lecture", async () => {
    const echeance = new Date("2027-03-16T09:00:00.000Z");
    lecture.provisoires = [point({ slug: "prov", provisoireJusquau: echeance.toISOString() })];
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(echeance.getTime() - 1000));
      expect((await lireCarteCollaborateurs()).fiches.map((f) => f.slug)).toContain("prov");
      vi.setSystemTime(new Date(echeance.getTime() + 1000));
      expect((await lireCarteCollaborateurs()).fiches.map((f) => f.slug)).not.toContain("prov");
    } finally {
      vi.useRealTimers();
    }
  });

  it("lireProvisoiresDuDepartement : présente une seconde avant l'échéance, absente une seconde après", async () => {
    const echeance = new Date("2027-03-16T09:00:00.000Z");
    lecture.provisoires = [
      point({ slug: "prov", departmentCode: "38", provisoireJusquau: echeance.toISOString() }),
    ];
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(echeance.getTime() - 1000));
      expect((await lireProvisoiresDuDepartement("38")).map((p) => p.slug)).toEqual(["prov"]);
      vi.setSystemTime(new Date(echeance.getTime() + 1000));
      expect(await lireProvisoiresDuDepartement("38")).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("une fiche sans département est absente de toutes les variantes", async () => {
    for (const filtre of [{}, { region: "auvergne-rhone-alpes" }, { departement: "38" }]) {
      const r = await lireCarteCollaborateurs(filtre);
      expect(r.fiches.map((f) => f.slug)).not.toContain("sans-dep");
    }
  });

  it("ville masquée : aucune ville dans la fiche, le point est au centre du département", async () => {
    lecture.points = [
      point({ slug: "masquee", afficherVille: false, citySlug: "villetest", departmentCode: "38" }),
      point({
        slug: "cachee-aussi",
        afficherVille: false,
        citySlug: "voiron",
        departmentCode: "38",
      }),
    ];
    const { fiches } = await lireCarteCollaborateurs({ departement: "38" });
    expect(fiches).toHaveLength(2);
    for (const f of fiches) expect(f.ville ?? "").toBe("");
    const carte = preparerCarte(fiches);
    // Deux villes différentes masquées : un seul lieu, celui du département (jamais deux positions de ville).
    expect(carte.amas).toHaveLength(1);
    // Jamais « département 38 » : le nom du département.
    expect(carte.amas[0]!.libelle).toBe("Isère");
  });

  it("nouvel arrivant : le booléen est posé sur la seule fiche concernée, sans date", async () => {
    lecture.recents = new Set(["alice"]);
    const { fiches } = await lireCarteCollaborateurs();
    expect(fiches.find((f) => f.slug === "alice")?.nouvelArrivant).toBe(true);
    expect(fiches.find((f) => f.slug === "bruno")?.nouvelArrivant).toBeUndefined();
    expect(JSON.stringify(fiches)).not.toMatch(/signe|contresign|Z"/);
  });

  it("interrupteur equipe.nouvel_arrivant éteint : aucune mention, aucune lecture", async () => {
    lecture.recents = new Set(["alice"]);
    lecture.nouvelArrivantAllume = false;
    const { fiches } = await lireCarteCollaborateurs();
    expect(fiches.length).toBeGreaterThan(0);
    expect(fiches.some((f) => f.nouvelArrivant)).toBe(false);
    expect(lecture.lus).toBe(0);
  });

  it("lecture des nouveaux arrivants en échec : la carte reste, sans mention", async () => {
    lecture.echecRecents = true;
    const { fiches } = await lireCarteCollaborateurs();
    expect(fiches.length).toBeGreaterThan(0);
    expect(fiches.some((f) => f.nouvelArrivant)).toBe(false);
  });

  it("page provisoire visible : son point est sur la France et sur son département, au département sans ville", async () => {
    lecture.provisoires = [
      point({
        slug: "lea-lyon",
        firstName: "Léa",
        departmentCode: "69",
        afficherVille: false,
        citySlug: null,
        locationLabel: null,
      }),
    ];
    const france = await lireCarteCollaborateurs();
    const dep = await lireCarteCollaborateurs({ departement: "69" });
    expect(france.fiches.map((f) => f.slug)).toContain("lea-lyon");
    expect(dep.fiches.map((f) => f.slug)).toContain("lea-lyon");
    expect(dep.fiches.find((f) => f.slug === "lea-lyon")?.ville ?? "").toBe("");
  });

  it("interrupteurs éteints (lecture []) : la carte est celle d'aujourd'hui", async () => {
    const { fiches } = await lireCarteCollaborateurs();
    expect(fiches.map((f) => f.slug)).not.toContain("lea-lyon");
  });

  it("lecture des provisoires en échec : les fiches publiées restent sur la carte", async () => {
    lecture.echecProvisoires = true;
    const { fiches } = await lireCarteCollaborateurs();
    expect(fiches.map((f) => f.slug)).toEqual(expect.arrayContaining(["alice", "bruno", "chloe"]));
  });

  it("remplacement : la page finale publiée et la générique de la même fiche ne font qu'UN point", async () => {
    lecture.points = [point({ slug: "marie" })];
    lecture.provisoires = [point({ slug: "marie" })];
    const carte = await lireCarteCollaborateurs();
    expect(carte.fiches.filter((f) => f.slug === "marie")).toHaveLength(1);
  });

  it("page provisoire : marquée `provisoire` même sans date de fin, une page publiée ne l'est jamais", async () => {
    lecture.points = [point({ slug: "pub" })];
    lecture.provisoires = [point({ slug: "prov" })];
    const { fiches } = await lireCarteCollaborateurs();
    expect(fiches.find((f) => f.slug === "prov")?.provisoire).toBe(true);
    expect(fiches.find((f) => f.slug === "pub")?.provisoire).toBeUndefined();
  });
});
