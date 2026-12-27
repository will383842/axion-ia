// Lot 5-C3 (CH-OR6) : contrat de l'origine des ventes entre le serveur, la console et l'espace.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import { A1, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { corrigerOrigineVenteAction, poserOrigineVenteAction } from "../actions-origine-console";
import * as serveur from "../origine-vente";
import { lireOriginesVentes } from "../origine-vente-rgpd";
import {
  estOrigine,
  LIBELLES_ORIGINE,
  lireOrigine,
  ORIGINES_VENTE,
  type CorrigerOrigine,
  type OrigineAffichee,
  type OrigineVente,
  type PoserOrigine,
  type VenteApporteur,
} from "../origine-vente-types";

const INCONNUES: unknown[] = ["autre", "a_verifier", "TROUVEE_PAR_AXION", "", 1, {}];

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [], paliers: [], origines: [], historique: [] });
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T08:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("un seul type", () => {
  it("deux valeurs, et le serveur réemploie les mêmes objets", () => {
    expect(ORIGINES_VENTE).toEqual(["trouvee_par_apporteur", "trouvee_par_axion"]);
    expect(serveur.ORIGINES_VENTE).toBe(ORIGINES_VENTE);
    expect(serveur.estOrigine).toBe(estOrigine);
    expectTypeOf<serveur.OrigineVente>().toEqualTypeOf<OrigineVente>();
    expectTypeOf<VenteApporteur["origine"]>().toEqualTypeOf<OrigineAffichee>();
    expectTypeOf<PoserOrigine>().toExtend<Parameters<typeof poserOrigineVenteAction>[0]>();
    expectTypeOf<CorrigerOrigine>().toExtend<Parameters<typeof corrigerOrigineVenteAction>[0]>();
  });

  it("sans dépendance : importable par un écran", () => {
    const source = readFileSync("src/features/apporteurs-reseau/origine-vente-types.ts", "utf8");
    expect(source).not.toMatch(/^\s*import\s/m);
  });
});

describe("serveur", () => {
  it("accepte les deux valeurs", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    const [apporteur, axion] = ORIGINES_VENTE;
    expect(await poserOrigineVenteAction({ factureId: f, origine: apporteur })).toEqual({
      ok: true,
    });
    expect(
      await corrigerOrigineVenteAction({ factureId: f, origine: axion, motif: "erreur" }),
    ).toEqual({ ok: true });
  });

  it("refuse toute autre valeur, à la pose comme à la correction, sans rien écrire", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    for (const v of INCONNUES) {
      const origine = v as string;
      for (const r of [
        await poserOrigineVenteAction({ factureId: f, origine }),
        await corrigerOrigineVenteAction({ factureId: f, origine, motif: "erreur" }),
      ])
        expect(r).toMatchObject({ ok: false, code: "origine_inconnue" });
    }
    expect(h.e.origines).toEqual([]);
    expect(h.e.historique).toEqual([]);
  });

  it("éteint : rien n'est lu ni écrit, même une valeur inconnue", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    expect(await poserOrigineVenteAction({ factureId: f, origine: "autre" })).toMatchObject({
      code: "eteint",
    });
    expect(h.e.origines).toEqual([]);
  });
});

describe("console et espace : lecture", () => {
  it("les deux valeurs se relisent telles quelles, avec un libellé chacune", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 3 });
    await poserOrigineVenteAction({ factureId: f, origine: "trouvee_par_axion" });
    const [lue] = await lireOriginesVentes(A1);
    expect(lireOrigine(lue?.origine)).toBe("trouvee_par_axion");
    for (const v of ORIGINES_VENTE) expect(lireOrigine(v)).toBe(v);
    expect(LIBELLES_ORIGINE).toEqual({
      trouvee_par_apporteur: "Trouvée par l'apporteur",
      trouvee_par_axion: "Trouvée par Axion-IA.com",
      a_verifier: "À vérifier",
    });
  });

  it("valeur inconnue lue en base : « à vérifier », et elle ne compte pas", () => {
    for (const v of INCONNUES) {
      expect(lireOrigine(v)).toBe("a_verifier");
      expect(serveur.compteAuxChallenges(v as string)).toBe(false);
    }
  });

  it("sans ligne : trouvée par l'apporteur, comme au constat", () => {
    for (const v of [null, undefined]) {
      expect(lireOrigine(v)).toBe("trouvee_par_apporteur");
      expect(serveur.compteAuxChallenges(v)).toBe(true);
    }
  });
});
