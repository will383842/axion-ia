// Console V10, liste des apporteurs : liste complète (1 000 lignes fictives), recherche, tri,
// filtres, colonnes et vues enregistrées, tous traités côté serveur.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fiches: [] as Array<Record<string, unknown>>,
  where: undefined as unknown,
  retires: [] as string[],
}));

/** Comme la base : seules les colonnes de commissions DEMANDÉES sont rendues. */
const selon = (fiches: Array<Record<string, unknown>>, select: unknown) => {
  const cles = Object.keys(
    (select as { commissions: { select: Record<string, true> } }).commissions.select,
  );
  return (
    fiches &&
    fiches.map((f) => ({
      ...f,
      commissions: (f.commissions as Array<Record<string, unknown>>).map((c) =>
        Object.fromEntries(cles.map((k) => [k, c[k]])),
      ),
    }))
  );
};

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  idsRetires: async () => new Set(h.retires),
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  PAR_PAGE: 100,
  LIBELLE_STATUT_APPORTEUR: { signe: "Signé", a_verifier: "À vérifier" },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findMany: async ({ where, select }: { where: unknown; select: unknown }) => {
        h.where = where;
        return selon(h.fiches, select);
      },
    },
    pieceApporteur: {
      groupBy: async () => [{ apporteurId: "a0007", _count: { _all: 4 } }],
    },
  },
}));

import {
  adresseListe,
  lireCriteres,
  parametresDe,
} from "@/components/admin/apporteurs/v10/criteres-liste";

import { lireListeApporteurs } from "../lecture";
import { lireVues, requeteDeVue, VUES_MAX } from "../vues";

const fiche = (i: number) => ({
  id: `a${String(i).padStart(4, "0")}`,
  prenom: "Prénom",
  nom: `Fictif ${String(i).padStart(4, "0")}`,
  email: `f${i}@exemple.test`,
  siren: null,
  adresse: i % 2 === 0 ? "1 rue des Essais, 00000 Villeneuve" : "2 rue des Essais, 00001 Bourg",
  statut: "signe",
  denomination: null,
  creeAt: new Date(Date.UTC(2026, 0, 1) + (1000 - i) * 3_600_000),
  signeParSocieteAt: null,
  _count: { presentations: i % 7 },
  commissions: [{ statut: "due", montantCents: i }],
});

const versee = (montantCents: number) => ({
  statut: "versee",
  activite: "formation",
  montantCents,
  verseeAt: new Date("2026-11-05T10:00:00Z"),
  releveMois: null,
});
/** 500 € versés, 400 € déduits et soldés : net 100 €. */
const AVEC_REPRISE = [
  versee(50_000),
  {
    statut: "reprise",
    activite: "reprise",
    montantCents: -40_000,
    verseeAt: new Date("2026-12-05T10:00:00Z"),
    releveMois: "2026-12",
  },
];

const lire = (
  sp: Record<string, unknown> = {},
  page = 1,
  identiteSeulement = false,
  retires = false,
) =>
  lireListeApporteurs({
    statuts: ["signe"],
    retires,
    criteres: lireCriteres(sp, { identiteSeulement }),
    page,
    identiteSeulement,
  });

beforeEach(() => {
  h.retires = [];
  h.fiches = Array.from({ length: 1000 }, (_, i) => fiche(i));
});

describe("liste complète", () => {
  it("1 000 lignes : dix pages de 100, chaque fiche une fois, aucune perdue", async () => {
    const vus = new Set<string>();
    for (let page = 1; page <= 10; page++) {
      const r = await lire({}, page);
      expect(r.total).toBe(1000);
      expect(r.pages).toBe(10);
      expect(r.lignes).toHaveLength(100);
      for (const l of r.lignes) vus.add(l.id);
    }
    expect(vus.size).toBe(1000);
  });

  it("la recherche par nom trouve la fiche la plus ancienne", async () => {
    const r = await lire({ q: "prenom fictif 0999" });
    expect(r.lignes.map((l) => l.id)).toEqual(["a0999"]);
  });

  it("trie sur tout l'onglet, pas sur la page", async () => {
    expect((await lire({ tri: "a_verser" })).lignes[0]!.id).toBe("a0999");
    expect((await lire({ tri: "a_verser", sens: "asc" })).lignes[0]!.id).toBe("a0000");
    expect((await lire({ tri: "nom" })).lignes[0]!.id).toBe("a0000");
    expect((await lire({ tri: "pieces" })).lignes[0]!.id).toBe("a0007");
    // Sans tri demandé : la plus récente d'abord.
    expect((await lire()).lignes[0]!.id).toBe("a0000");
  });

  it("filtre par ville, par date d'entrée, par TVA et par parrain", async () => {
    expect((await lire({ ville: "villeneuve" })).total).toBe(500);
    expect((await lire({ du: "2026-02-01" })).total).toBeLessThan(1000);
    expect((await lire({ au: "2025-12-31" })).total).toBe(0);
    await lire({ tva: "assujetti", parrain: "sans" });
    expect(h.where).toMatchObject({ regimeTva: "assujetti", parrainId: null });
  });

  it("rôle limité : ni filtre ni recherche sur le contenu du dossier", async () => {
    const sp = { ville: "villeneuve", tva: "assujetti", parrain: "avec" };
    expect((await lire(sp, 1, true)).total).toBe(1000);
    expect(h.where).not.toHaveProperty("regimeTva");
    expect(h.where).not.toHaveProperty("parrainId");
    expect((await lire({ q: "Villeneuve" }, 1, true)).total).toBe(0);
    expect((await lire({ q: "f12@exemple" }, 1, true)).total).toBe(0);
  });

  it("un dossier effacé n'est jamais lu ; un apporteur retiré n'est que dans « Retirés »", async () => {
    await lire();
    expect(h.where).toMatchObject({ effaceLe: null });
    expect(h.where).not.toHaveProperty("id");
    h.retires = ["a0003"];
    await lire();
    expect(h.where).toMatchObject({ effaceLe: null, id: { notIn: ["a0003"] } });
    await lire({}, 1, false, true);
    expect(h.where).toMatchObject({ effaceLe: null, id: { in: ["a0003"] } });
  });

  it("onglet vide, page hors limites, et erreur de lecture non masquée", async () => {
    expect((await lire({}, 99)).page).toBe(10);
    h.fiches = [];
    expect(await lire()).toEqual({ lignes: [], total: 0, page: 1, pages: 1 });
    h.fiches = null as unknown as typeof h.fiches;
    await expect(lire()).rejects.toThrow();
  });
});

describe("« Versé » net des reprises", () => {
  beforeEach(() => {
    h.fiches = [
      { ...fiche(0), commissions: AVEC_REPRISE },
      { ...fiche(1), commissions: [versee(20_000)] },
    ];
  });

  it("la liste rend le net, pas le brut", async () => {
    expect((await lire()).lignes.map((l) => l.commissionsVerseesCents)).toEqual([10_000, 20_000]);
  });

  it("le tri par « Versé » se fait sur le net", async () => {
    expect((await lire({ tri: "verse" })).lignes.map((l) => l.id)).toEqual(["a0001", "a0000"]);
  });
});

describe("critères et vues", () => {
  it("l'adresse redit les critères, sans les valeurs par défaut", () => {
    expect(parametresDe(lireCriteres({}))).toEqual({});
    const c = lireCriteres({ tri: "nom", col: ["etat", "verse"], ville: "Bourg" });
    expect(parametresDe(c)).toEqual({ tri: "nom", ville: "Bourg", col: "etat,verse" });
    expect(lireCriteres(parametresDe(c))).toEqual(c);
    expect(adresseListe("/b", "actifs", lireCriteres({ tri: "inconnu", du: "hier" }))).toBe(
      "/b?onglet=actifs",
    );
  });

  it("une vue ne garde jamais la recherche ni un paramètre inconnu", () => {
    expect(requeteDeVue("q=Personne&tri=nom&autre=1&page=3")).toBe("tri=nom");
    expect(requeteDeVue("ville=Bourg&tri=nom", true)).toBe("tri=nom");
  });

  it("une vue ne garde de la ville qu'un code postal ou un nom de commune", () => {
    for (const ville of ["38000", "38", "L'Haÿ-les-Roses"])
      expect(new URLSearchParams(requeteDeVue(`ville=${ville}`)).get("ville")).toBe(ville);
    for (const ville of ["12 rue des Essais", "Essai, 00000", "a@exemple.test"])
      expect(requeteDeVue(`tri=nom&ville=${encodeURIComponent(ville)}`)).toBe("tri=nom");
  });

  it("une date impossible est ignorée", () => {
    expect(lireCriteres({ du: "2026-02-31", au: "2026-13-01" })).toMatchObject({ du: "", au: "" });
    expect(lireCriteres({ du: "2028-02-29" }).du).toBe("2028-02-29");
  });

  it("un cookie illisible donne une liste vide, et le nombre de vues est borné", () => {
    expect(lireVues("{")).toEqual([]);
    expect(lireVues('{"nom":"x"}')).toEqual([]);
    const beaucoup = Array.from({ length: 20 }, (_, i) => ({ nom: `v${i}`, requete: "" }));
    expect(lireVues(JSON.stringify(beaucoup))).toHaveLength(VUES_MAX);
  });
});
