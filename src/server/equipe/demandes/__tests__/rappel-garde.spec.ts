/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";

import {
  apporteursAvecRappel,
  choisirRappelGarde,
  neutraliserRappelGarde,
  rappelGardeActif,
} from "../rappel-garde";

const A = "11111111-2222-4333-8444-555555555555";
const B = "aaaaaaaa-2222-4333-8444-555555555555";

function faux() {
  const lignes = new Map<string, unknown>();
  return {
    lignes,
    db: {
      siteSetting: {
        findUnique: async (a: { where: { key: string } }) =>
          lignes.has(a.where.key) ? { value: lignes.get(a.where.key) } : null,
        upsert: async (a: { where: { key: string }; update: { value: unknown } }) => {
          lignes.set(a.where.key, a.update.value);
          return {};
        },
        updateMany: async (a: { where: { key: string }; data: { value: unknown } }) => {
          if (!lignes.has(a.where.key)) return { count: 0 };
          lignes.set(a.where.key, a.data.value);
          return { count: 1 };
        },
        findMany: async (a: { where: { key: { startsWith: string } } }) =>
          [...lignes]
            .filter(([k]) => k.startsWith(a.where.key.startsWith))
            .map(([key, value]) => ({ key, value })),
      },
    } as never,
  };
}

describe("rappel avant la fin d'une offre : choix de l'apporteur", () => {
  it("NON coché par défaut", async () => {
    const { db } = faux();
    expect(await rappelGardeActif(A, db)).toBe(false);
    expect(await apporteursAvecRappel(db)).toEqual([]);
  });

  it("coché puis décoché ; un seul apporteur concerné", async () => {
    const { db, lignes } = faux();
    expect(await choisirRappelGarde(A, true, db)).toBe(true);
    expect(await rappelGardeActif(A, db)).toBe(true);
    expect(await rappelGardeActif(B, db)).toBe(false);
    expect(await apporteursAvecRappel(db)).toEqual([A]);
    expect(await choisirRappelGarde(A, false, db)).toBe(true);
    expect(await rappelGardeActif(A, db)).toBe(false);
    expect(lignes.get(`equipe.demandes.rappel.${A}`)).toEqual({ actif: false });
  });

  it("identifiant invalide ou erreur de base : pas de rappel, jamais d'exception", async () => {
    const { db } = faux();
    expect(await choisirRappelGarde("pas-un-uuid", true, db)).toBe(false);
    expect(await rappelGardeActif("pas-un-uuid", db)).toBe(false);
    const casse = {
      siteSetting: {
        findUnique: async () => {
          throw new Error("base");
        },
        findMany: async () => {
          throw new Error("base");
        },
      },
    } as never;
    expect(await rappelGardeActif(A, casse)).toBe(false);
    expect(await apporteursAvecRappel(casse)).toEqual([]);
  });
});

describe("effacement RGPD : le choix est neutralisé, jamais supprimé", () => {
  it("coché → { actif: false }, la ligne reste, le passage planifié ne l'envoie plus", async () => {
    const { db, lignes } = faux();
    await choisirRappelGarde(A, true, db);
    await neutraliserRappelGarde(db as never, A);
    expect(lignes.get(`equipe.demandes.rappel.${A}`)).toEqual({ actif: false });
    expect(await rappelGardeActif(A, db)).toBe(false);
    expect(await apporteursAvecRappel(db)).toEqual([]);
  });

  it("sans ligne : rien n'est créé ; autre apporteur intact ; identifiant invalide ignoré", async () => {
    const { db, lignes } = faux();
    await choisirRappelGarde(B, true, db);
    await neutraliserRappelGarde(db as never, A);
    await neutraliserRappelGarde(db as never, "pas-un-uuid");
    expect(lignes.has(`equipe.demandes.rappel.${A}`)).toBe(false);
    expect(await rappelGardeActif(B, db)).toBe(true);
  });
});
