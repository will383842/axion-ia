// La lecture publique des challenges : jours de Paris, liste vide à la moindre incertitude, jamais un
// montant sans ses conditions. Montants inventés.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = Record<string, unknown> & { statut: string; debutLe: Date; finLe: Date };
const base = vi.hoisted(() => ({
  lignes: [] as unknown[],
  paliers: [] as unknown[],
  panne: false,
  appels: 0,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePalier: {
      findMany: async () => base.paliers,
      count: async () => base.paliers.length,
    },
    challengeApporteur: {
      findMany: async (a: {
        where: { statut: string; debutLe: { lte: Date }; finLe: { gte: Date } };
      }) => {
        base.appels += 1;
        if (base.panne) throw new Error("base en panne");
        // « Premiers pas » : toutes les lignes sont rendues, la lecture doit juger elle-même.
        if ((a.where as { niveau?: unknown }).niveau === "demarrage") return base.lignes;
        const w = a.where;
        return (base.lignes as Ligne[])
          .filter((l) => l.statut === w.statut && l.debutLe <= w.debutLe.lte)
          .filter((l) => l.finLe >= w.finLe.gte)
          .sort((x, y) => x.debutLe.getTime() - y.debutLe.getTime());
      },
    },
  },
}));

import { lireChallengesPublics, lirePremiersPasPublic } from "../challenge-public";

const jour = (j: string) => new Date(`${j}T00:00:00.000Z`);
function ligne(titre: string, debut: string, fin: string, plus: Record<string, unknown> = {}) {
  return {
    titre,
    statut: "publie",
    produit: "journee-ia",
    critere: "facturees_dans_la_periode",
    seuil: 3,
    primeHtCents: 12_300,
    reglement: "Règlement d'essai.",
    debutLe: jour(debut),
    finLe: jour(fin),
    paiementJusquAu: null,
    ...plus,
  };
}
const titres = async (instant: string) =>
  (await lireChallengesPublics(new Date(instant))).map((c) => c.titre);

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "true");
  base.lignes = [];
  base.panne = false;
  base.appels = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("plusieurs niveaux (réglage allumé)", () => {
  const palier = (rang: number, seuilJournees: number, montantHtCents: number) => ({
    challengeId: "c1",
    versionReglement: 1,
    rang,
    seuilJournees,
    montantHtCents,
  });
  const mars = () => [ligne("Mars", "2027-03-01", "2027-03-31", { id: "c1", version: 1 })];
  const lire = () => lireChallengesPublics(new Date("2027-03-10T12:00:00Z"));
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    base.lignes = mars();
    base.paliers = [palier(1, 3, 12_300), palier(2, 8, 45_600)];
  });
  it("trois niveaux : le challenge est rendu, aucun montant ne sort", async () => {
    base.paliers = [palier(1, 3, 11_100), palier(2, 8, 22_200), palier(3, 12, 33_300)];
    base.lignes = [{ ...mars()[0], primeHtCents: 11_100 }];
    const [c] = await lire();
    expect(Object.keys(c!).sort()).toEqual(["conditions", "dernierJour", "premierJour", "titre"]);
    expect(JSON.stringify(c)).not.toMatch(/111|222|333|Cents|€|total/);
  });
  it("illisibles : challenge non rendu ; réglage éteint : rendu", async () => {
    base.paliers = [palier(1, 3, 12_300), palier(3, 8, 45_600)];
    expect(await lire()).toEqual([]);
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    expect((await lire()).map((c) => c.titre)).toEqual(["Mars"]);
  });
});

describe("lireChallengesPublics", () => {
  it("rend la règle publiée, avec ses conditions et sans montant", async () => {
    base.lignes = [
      ligne("Mars", "2027-03-01", "2027-03-31", { paiementJusquAu: jour("2027-04-30") }),
    ];
    const [c] = await lireChallengesPublics(new Date("2027-03-10T12:00:00Z"));
    expect(c).toEqual({
      titre: "Mars",
      premierJour: "2027-03-01",
      dernierJour: "2027-03-31",
      conditions: expect.any(Array),
    });
    const texte = c!.conditions.join(" ");
    expect(texte).toContain("que vous apportez");
    expect(texte).toContain("entre le 1er et le 31 mars 2027 et payées en entier");
    expect(texte).toContain("au plus tard le 30 avril 2027");
    expect(texte).toContain("toutes les conditions du règlement");
    expect(texte).toContain("lui seul fait foi");
    expect(texte).not.toMatch(/automatique|cumule|vend/i);
  });

  it("ne dit le non-cumul que si le règlement le dit", async () => {
    const clause =
      "Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.";
    base.lignes = [ligne("x", "2027-03-01", "2027-03-31", { reglement: clause })];
    const [c] = await lireChallengesPublics(new Date("2027-03-10T12:00:00Z"));
    expect(c!.conditions).toContain(clause);
  });

  it.each([
    ["hiver", "2027-01-01", "2027-01-31", "2027-02-01", "2027-02-28", "2027-01-31T22:59:00Z"],
    ["été", "2027-07-01", "2027-07-31", "2027-08-01", "2027-08-31", "2027-07-31T21:59:00Z"],
  ])("change à minuit, heure de Paris (%s)", async (_s, d1, f1, d2, f2, a2359) => {
    base.lignes = [ligne("ancien", d1, f1), ligne("nouveau", d2, f2)];
    expect(await titres(a2359)).toEqual(["ancien"]);
    expect(await titres(new Date(Date.parse(a2359) + 60_000).toISOString())).toEqual(["nouveau"]);
  });

  it("deux challenges en même temps : les deux, le plus ancien d'abord", async () => {
    base.lignes = [
      ligne("second", "2027-03-05", "2027-03-31"),
      ligne("premier", "2027-03-01", "2027-03-31"),
    ];
    expect(await titres("2027-03-10T12:00:00Z")).toEqual(["premier", "second"]);
  });

  it("ni brouillon ni archivé", async () => {
    base.lignes = [
      ligne("b", "2027-03-01", "2027-03-31", { statut: "brouillon" }),
      ligne("a", "2027-03-01", "2027-03-31", { statut: "archive" }),
    ];
    expect(await titres("2027-03-10T12:00:00Z")).toEqual([]);
  });

  it("ne renvoie pas le visiteur vers un espace qu'il n'a pas", async () => {
    base.lignes = [ligne("x", "2027-03-01", "2027-03-31")];
    const [c] = await lireChallengesPublics(new Date("2027-03-10T12:00:00Z"));
    expect(c!.conditions).toContain(
      "Montant hors taxes. La prime est versée si toutes les conditions du règlement sont remplies. Chaque apporteur peut lire le règlement dans son espace : lui seul fait foi.",
    );
  });

  it("un challenge publié écarté laisse une trace au journal, sans son titre", async () => {
    const journal = vi.spyOn(console, "warn").mockImplementation(() => {});
    base.lignes = [
      ligne("Secret 1", "2027-03-01", "2027-03-31", { produit: "autre" }),
      ligne("Secret 2", "2027-03-01", "2027-03-31", { critere: "autre" }),
      ligne("Secret 3", "2027-03-01", "2027-03-31", { primeHtCents: 0 }),
      ligne("Secret 4", "2027-03-01", "2027-03-31", { reglement: "Derniers jours." }),
    ];
    expect(await titres("2027-03-10T12:00:00Z")).toEqual([]);
    expect(journal.mock.calls).toEqual(
      Array(4).fill(["[challenge] challenge publié non affiché au public : règle ou texte refusé"]),
    );
    journal.mockRestore();
  });

  it.each([
    ["sans règlement", { reglement: "  " }],
    ["formule de pression au règlement", { reglement: "Derniers jours." }],
    ["formule de pression au titre", { titre: "Dépêchez-vous" }],
    ["produit inconnu", { produit: "autre" }],
    ["critère inconnu", { critere: "autre" }],
    ["montant nul", { primeHtCents: 0 }],
  ])("%s : aucun montant rendu", async (_n, plus) => {
    base.lignes = [ligne("x", "2027-03-01", "2027-03-31", plus)];
    expect(await titres("2027-03-10T12:00:00Z")).toEqual([]);
  });

  it("aucun challenge, base en panne : liste vide", async () => {
    expect(await titres("2027-03-10T12:00:00Z")).toEqual([]);
    base.panne = true;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await titres("2027-03-10T12:00:00Z")).toEqual([]);
  });

  it.each(["", "TRUE", "1"])("réglage « %s » : liste vide sans lire la base", async (v) => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", v);
    // Les trois anciens réglages allumés n'y changent rien.
    for (const n of ["CONSOLE", "ESPACE", "PRIMES"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    base.lignes = [ligne("x", "2027-03-01", "2027-03-31")];
    expect(await titres("2027-03-10T12:00:00Z")).toEqual([]);
    expect(base.appels).toBe(0);
  });
});

describe("conditions du bloc public : prix minimum et mots du titre", () => {
  const lire = () => lireChallengesPublics(new Date("2027-03-10T12:00:00Z"));
  const avec = (plus: Record<string, unknown>) => {
    base.lignes = [ligne("Mars", "2027-03-01", "2027-03-31", { id: "c1", ...plus })];
    base.paliers = [];
  };
  const regle = "Une Journée compte si son prix net facturé est d’au moins 1 234 € HT.";

  it("niveaux allumés : le prix minimum du règlement est annoncé sans la somme", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    avec({ reglement: regle });
    const [c] = await lire();
    expect(c!.conditions).toContain("Un prix minimum peut s’appliquer : il est dans le règlement.");
    expect(c!.conditions.join(" ")).not.toMatch(/1\s?234|€/);
  });

  it("sans prix minimum : aucune condition de prix", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    avec({});
    expect((await lire())[0]!.conditions.join(" ")).not.toMatch(/prix (net|minimum)/);
  });

  it("condition de prix douteuse : challenge non affiché", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    avec({ reglement: "Un prix minimum s’applique." });
    expect(await lire()).toEqual([]);
  });

  it.each(["Prime de 50 € HT", "Challenge 50\u00a0€", "Les 900 HT de mars", "5 k€ en mars"])(
    "titre « %s » : cite une somme, non affiché",
    async (titre) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      base.lignes = [ligne(titre, "2027-03-01", "2027-03-31")];
      expect(await lire()).toEqual([]);
    },
  );

  it.each(["Prime garantie", "Gain GARANTI en mars", "Journée offerte", "Un lot offert"])(
    "titre « %s » : non affiché",
    async (titre) => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      base.lignes = [ligne(titre, "2027-03-01", "2027-03-31")];
      expect(await lire()).toEqual([]);
    },
  );
});

describe("lirePremiersPasPublic", () => {
  const premiersPas = (plus: Record<string, unknown> = {}) =>
    ligne("Premiers pas", "2027-01-01", "2027-12-31", {
      niveau: "demarrage",
      dureeIndividuelleJours: 100,
      departAuPlusTotLe: jour("2027-02-01"),
      entrantsJusquAu: jour("2027-06-30"),
      ...plus,
    });
  const lire = (instant = "2027-03-10T12:00:00Z") => lirePremiersPasPublic(new Date(instant));
  beforeEach(() => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    base.lignes = [premiersPas()];
  });

  it("ouvert : le titre et la durée, et JAMAIS un montant", async () => {
    const p = await lire();
    expect(p).toEqual({ titre: "Premiers pas", dureeJours: 100 });
    expect(Object.keys(p!).sort()).toEqual(["dureeJours", "titre"]);
    expect(JSON.stringify(p)).not.toMatch(/12300|123|€|Cents/);
  });

  it("du premier départ au dernier jour d'entrée, jours de Paris, bornes comprises", async () => {
    expect(await lire("2027-01-31T22:59:00Z")).toBeNull();
    expect(await lire("2027-01-31T23:00:00Z")).not.toBeNull();
    expect(await lire("2027-06-30T21:59:00Z")).not.toBeNull();
    expect(await lire("2027-06-30T22:00:00Z")).toBeNull();
  });

  it.each([
    ["suspendu", { suspenduLe: jour("2027-03-01") }],
    ["brouillon", { statut: "brouillon" }],
    ["archivé", { statut: "archive" }],
    ["d'un autre niveau", { niveau: "mensuel" }],
    ["fini", { finLe: jour("2027-03-09") }],
    ["sans durée", { dureeIndividuelleJours: null }],
    ["sans date de départ", { departAuPlusTotLe: null }],
    ["sans dernier jour d'entrée", { entrantsJusquAu: null }],
    ["sans règlement", { reglement: " " }],
    ["au titre refusé", { titre: "Prime garantie" }],
    ["au titre qui cite une somme", { titre: "Premiers 50 €" }],
    ["au titre pressant", { titre: "Dernière chance" }],
    ["au règlement pressant", { reglement: "Dépêchez-vous." }],
  ])("%s : rien", async (_n, plus) => {
    base.lignes = [premiersPas(plus)];
    expect(await lire()).toBeNull();
  });

  it.each(["APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "APPORTEUR_CHALLENGES_PALIERS_ENABLED"])(
    "réglage %s éteint : rien, sans requête",
    async (reglage) => {
      vi.stubEnv(reglage, "");
      expect(await lire()).toBeNull();
      expect(base.appels).toBe(0);
    },
  );

  it("base en panne : rien, aucune erreur", async () => {
    base.panne = true;
    await expect(lire()).resolves.toBeNull();
  });
});
