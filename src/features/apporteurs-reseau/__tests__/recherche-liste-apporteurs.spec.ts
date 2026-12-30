// Lot L11 : recherche dans la liste des apporteurs. Une ligne par cas du rapport d'audit :
// SIREN exact, e-mail exact (empreinte), morceau de dénomination, nom chiffré, q vide.
import { beforeEach, describe, expect, it, vi } from "vitest";

const p = vi.hoisted(() => ({ retraitFindMany: vi.fn(), findMany: vi.fn() }));

// Les « chiffrés » sont en clair dans le test : seul compte ce qui est cherché, et où.
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => `hash:${e.trim().toLowerCase()}`,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseauRetrait: { findMany: p.retraitFindMany },
    apporteurReseau: { findMany: p.findMany },
  },
}));

import { LIMITE_RECHERCHE, rechercherApporteurs } from "../requetes-console";

const fiches = [
  { id: "A", prenom: "Hélène", nom: "Martin", email: "helene@exemple.fr" },
  { id: "B", prenom: "Karim", nom: "Durand", email: "karim@autre.fr" },
];

/** 1er appel : la base (SIREN, empreinte, dénomination, adresse) ; 2e : les fiches à déchiffrer. */
const brancher = (parBase: string[], candidats = fiches) => {
  p.findMany.mockImplementation(async (a: { take?: number }) =>
    a.take ? candidats : parBase.map((id) => ({ id })),
  );
};
const orDeLaBase = () =>
  p.findMany.mock.calls.find((c) => !c[0].take)![0].where.AND[1].OR as Array<
    Record<string, unknown>
  >;

beforeEach(() => {
  vi.clearAllMocks();
  p.retraitFindMany.mockResolvedValue([]);
  brancher([]);
});

describe("rechercherApporteurs", () => {
  it("SIREN exact : cherché par égalité, une ligne", async () => {
    brancher(["B"]);
    const r = await rechercherApporteurs({ q: "123 456 789", statuts: ["signe"] });
    expect(orDeLaBase()).toContainEqual({ siren: "123456789" });
    expect(r.ids).toEqual(["B"]);
  });

  it("e-mail complet : cherché par empreinte, une ligne", async () => {
    brancher(["A"]);
    const r = await rechercherApporteurs({ q: " Helene@Exemple.fr ", statuts: ["signe"] });
    expect(orDeLaBase()).toContainEqual({ emailHash: "hash:helene@exemple.fr" });
    expect(r.ids).toEqual(["A"]);
  });

  it("morceau de dénomination ou de ville : cherché par la base, sans tenir compte de la casse", async () => {
    brancher(["A", "B"]);
    const r = await rechercherApporteurs({ q: "lyon", statuts: ["signe"] });
    expect(orDeLaBase()).toContainEqual({
      denomination: { contains: "lyon", mode: "insensitive" },
    });
    expect(orDeLaBase()).toContainEqual({ adresse: { contains: "lyon", mode: "insensitive" } });
    expect(r.ids).toEqual(["A", "B"]);
  });

  it("nom chiffré : filtré après déchiffrement, sans accent ni majuscule", async () => {
    const r = await rechercherApporteurs({ q: "HELENE", statuts: ["signe"] });
    expect(r.ids).toEqual(["A"]);
    expect((await rechercherApporteurs({ q: "durand", statuts: ["signe"] })).ids).toEqual(["B"]);
  });

  it("morceau d'e-mail : trouvé après déchiffrement", async () => {
    expect((await rechercherApporteurs({ q: "autre.fr", statuts: ["signe"] })).ids).toEqual(["B"]);
  });

  it("une fiche trouvée deux fois n'apparaît qu'une fois", async () => {
    brancher(["A"]);
    expect((await rechercherApporteurs({ q: "martin", statuts: ["signe"] })).ids).toEqual(["A"]);
  });

  it("🔴 les noms d'abord, avant les adresses et dénominations", async () => {
    brancher(["B", "C"]);
    expect((await rechercherApporteurs({ q: "martin", statuts: ["signe"] })).ids).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  it("le nom passe avant un e-mail qui contient le mot", async () => {
    brancher(
      [],
      [
        { id: "E", prenom: "Zoé", nom: "Petit", email: "martin@exemple.fr" },
        { id: "N", prenom: "Luc", nom: "Martin", email: "luc@exemple.fr" },
      ],
    );
    expect((await rechercherApporteurs({ q: "martin", statuts: ["signe"] })).ids).toEqual([
      "N",
      "E",
    ]);
  });

  it("q vide ou blanc : rien n'est cherché (la liste garde son comportement actuel)", async () => {
    expect(await rechercherApporteurs({ q: "   ", statuts: ["signe"] })).toEqual({
      ids: [],
      partielle: false,
    });
    expect(p.findMany).not.toHaveBeenCalled();
  });

  it("reste dans l'onglet : le périmètre (statut, retirés, effacés) est repris", async () => {
    await rechercherApporteurs({ q: "x", statuts: ["signe"] });
    for (const c of p.findMany.mock.calls) {
      const w = c[0].where.AND ? c[0].where.AND[0] : c[0].where;
      expect(w).toMatchObject({ effaceLe: null, statut: { in: ["signe"] } });
    }
  });

  it("signale la limite quand elle est atteinte", async () => {
    brancher(
      [],
      Array.from({ length: LIMITE_RECHERCHE }, (_, i) => ({ ...fiches[1]!, id: `z${i}` })),
    );
    expect((await rechercherApporteurs({ q: "x", statuts: ["signe"] })).partielle).toBe(true);
    expect((await rechercherApporteurs({ q: "x", statuts: ["signe"] })).ids).toEqual([]);
  });

  describe("rôle sans accès au dossier (identiteSeulement)", () => {
    it("ne cherche ni SIREN, ni empreinte d'e-mail, ni adresse : seulement la dénomination", async () => {
      await rechercherApporteurs({ q: "123456789", statuts: ["signe"], identiteSeulement: true });
      await rechercherApporteurs({
        q: "helene@exemple.fr",
        statuts: ["signe"],
        identiteSeulement: true,
      });
      for (const c of p.findMany.mock.calls.filter((c) => !c[0].take)) {
        const ou = c[0].where.AND[1].OR as Array<Record<string, unknown>>;
        expect(ou).toEqual([
          { denomination: { contains: expect.any(String), mode: "insensitive" } },
        ]);
      }
    });

    it("ne lit pas l'e-mail : un morceau d'e-mail ne trouve rien, un nom si", async () => {
      const parEmail = await rechercherApporteurs({
        q: "exemple",
        statuts: ["signe"],
        identiteSeulement: true,
      });
      expect(parEmail.ids).toEqual([]);
      const parNom = await rechercherApporteurs({
        q: "helene",
        statuts: ["signe"],
        identiteSeulement: true,
      });
      expect(parNom.ids).toEqual(["A"]);
      const candidats = p.findMany.mock.calls.find((c) => c[0].take)![0];
      expect(candidats.select.email).toBeUndefined();
    });

    it("sans l'option (rôle autorisé) : l'e-mail reste cherché", async () => {
      const r = await rechercherApporteurs({ q: "exemple", statuts: ["signe"] });
      expect(r.ids).toEqual(["A"]);
    });
  });
});
