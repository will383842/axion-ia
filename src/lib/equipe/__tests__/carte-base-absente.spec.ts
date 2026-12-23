// Garde de la cause « carte absente en ligne » (22/12/2026). Les pages construites à l'avance (accueil, /equipe,
// /journee-ia…) sont rendues pendant la construction de l'image, avec la base FACTICE (« stub.invalid », ADR 0026) :
// la lecture répond `[]`. Ce `[]` n'est pas « aucune fiche publiée » : il ne doit JAMAIS entrer dans le cache, et la
// page rendue ainsi doit être refaite vite (durée de vie courte), pas servie une heure sans carte.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  appels: [] as { cle: string[]; revalidate: number | false | undefined; resultat: unknown }[],
  lectures: 0,
  echec: false,
  points: [] as unknown[],
}));

vi.mock("next/cache", () => ({
  // Faux cache qui note ce qu'on lui confie : la clé, la durée, et la valeur mise en cache.
  unstable_cache:
    (fn: () => Promise<unknown>, cle: string[], options?: { revalidate?: number | false }) =>
    async () => {
      const resultat = await fn();
      etat.appels.push({ cle, revalidate: options?.revalidate, resultat });
      return resultat;
    },
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));
vi.mock("../collaborateurs", () => ({
  listPublishedMembers: async () => {
    etat.lectures += 1;
    if (etat.echec) throw new Error("base injoignable");
    return [];
  },
  listMapPoints: async () => {
    if (etat.echec) throw new Error("base injoignable");
    return etat.points;
  },
  lireNouveauxArrivants: async () => new Set<string>(),
}));
vi.mock("../provisoire-lecture", () => ({ listPointsProvisoires: async () => [] }));
vi.mock("../types-collaborateur", () => ({ lireTypesCollaborateur: async () => [] }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {},
  interrupteurEquipeActif: async () => false,
}));

import { baseAbsente } from "../base-absente";
import {
  REVALIDATE_CARTE_S,
  REVALIDATE_SANS_BASE_S,
  lireCarteCollaborateurs,
  lireEquipeAccueil,
} from "../carte-source";

const BASE_FACTICE = "postgresql://stub:stub@stub.invalid:5432/stub";
const BASE_REELLE = "postgresql://axion:secret@db.interne:5432/axion";
const clesDonnees = () => etat.appels.filter((a) => a.cle[0] !== "carte-rendu-sans-base");
const signaux = () => etat.appels.filter((a) => a.cle[0] === "carte-rendu-sans-base");

describe("carte : « base absente » n'est jamais « aucune fiche »", () => {
  const avant = process.env["DATABASE_URL"];
  beforeEach(() => {
    etat.appels = [];
    etat.lectures = 0;
    etat.echec = false;
    etat.points = [];
  });
  afterEach(() => {
    if (avant === undefined) delete process.env["DATABASE_URL"];
    else process.env["DATABASE_URL"] = avant;
  });

  it("la base factice de la construction est reconnue ; une vraie adresse ne l'est pas", () => {
    process.env["DATABASE_URL"] = BASE_FACTICE;
    expect(baseAbsente()).toBe(true);
    process.env["DATABASE_URL"] = BASE_REELLE;
    expect(baseAbsente()).toBe(false);
  });

  it.each([
    ["lireEquipeAccueil (accueil)", () => lireEquipeAccueil()],
    [
      "lireCarteCollaborateurs (/equipe, /journee-ia…)",
      async () => (await lireCarteCollaborateurs()).fiches,
    ],
  ])(
    "%s, base absente : aucune lecture, RIEN en cache, page à refaire sous une minute",
    async (_nom, lire) => {
      process.env["DATABASE_URL"] = BASE_FACTICE;
      expect(await lire()).toEqual([]);
      expect(etat.lectures).toBe(0);
      // Aucune liste (surtout pas une liste vide) n'est mise en cache sous une clé de données.
      expect(clesDonnees()).toEqual([]);
      // La page porte une durée de vie courte : elle est refaite à la première visite après la mise en ligne.
      expect(signaux()).toHaveLength(1);
      expect(signaux()[0]!.revalidate).toBe(REVALIDATE_SANS_BASE_S);
      expect(REVALIDATE_SANS_BASE_S).toBeLessThanOrEqual(60);
      expect(JSON.stringify(signaux()[0]!.resultat)).not.toContain("fiches");
    },
  );

  it("base présente mais SANS fiche : c'est une vraie réponse, mise en cache une heure, sans signal", async () => {
    process.env["DATABASE_URL"] = BASE_REELLE;
    expect(await lireEquipeAccueil()).toEqual([]);
    expect(etat.lectures).toBe(1);
    expect(clesDonnees()).toHaveLength(1);
    expect(clesDonnees()[0]!.cle).toEqual(["carte-collaborateurs", "v3"]);
    expect(clesDonnees()[0]!.revalidate).toBe(REVALIDATE_CARTE_S);
    expect(signaux()).toEqual([]);
  });

  it("lecture en échec (base injoignable) : liste vide NON mise en cache, et page à refaire vite", async () => {
    process.env["DATABASE_URL"] = BASE_REELLE;
    etat.echec = true;
    expect(await lireEquipeAccueil()).toEqual([]);
    expect(clesDonnees()).toEqual([]);
    expect(signaux()).toHaveLength(1);
    expect(signaux()[0]!.revalidate).toBe(REVALIDATE_SANS_BASE_S);
  });
});
