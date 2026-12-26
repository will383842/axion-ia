// Lot 5-E8 : l'étiquette d'origine n'est lue que réglages allumés, pour les lignes de CET apporteur,
// et jamais devinée.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const base = vi.hoisted(() => ({
  commissions: [] as Array<Record<string, unknown>>,
  factures: [] as Array<{ id: string; devisId: string | null; emiseAt: Date }>,
  devis: [] as Array<{ id: string; journeeIa: boolean }>,
  origines: [] as Array<{ factureId: string; origine: string }>,
  lectures: [] as unknown[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findMany: vi.fn(async ({ where }) => {
        base.lectures.push(where);
        return base.commissions.filter(
          (c) =>
            c.apporteurId === where.apporteurId &&
            where.autofactureNumero.in.includes(c.autofactureNumero),
        );
      }),
    },
    factureFormation: {
      findMany: vi.fn(async ({ where }) =>
        base.factures.filter((f) =>
          where.id ? where.id.in.includes(f.id) : where.devisId.in.includes(f.devisId),
        ),
      ),
    },
    devis: {
      findMany: vi.fn(async ({ where }) =>
        base.devis.filter((d) => where.id.in.includes(d.id) && d.journeeIa),
      ),
    },
    venteOrigine: {
      findMany: vi.fn(async ({ where }) =>
        base.origines.filter((o) => where.factureId.in.includes(o.factureId)),
      ),
    },
  },
}));

import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { lireChallengesDesCommissions } from "../lecture-challenges";

const vue = (...numeros: string[]) =>
  ({
    entreprises: [{ commissions: numeros.map((n) => ({ numeroFacture: n })) }],
    horsEntreprise: [],
  }) as unknown as EspaceCommissionsVue;

/** Une commission, sa facture et son devis. */
function vente(n: string, o: { apporteur?: string; jour?: string; journee?: boolean } = {}) {
  base.commissions.push({
    apporteurId: o.apporteur ?? "a1",
    autofactureNumero: n,
    factureId: `f-${n}`,
    parrainage: false,
  });
  base.factures.push({
    id: `f-${n}`,
    devisId: `d-${n}`,
    emiseAt: new Date(`${o.jour ?? "2027-02-10"}T10:00:00Z`),
  });
  base.devis.push({ id: `d-${n}`, journeeIa: o.journee ?? true });
}

const lues = async (...n: string[]) =>
  Object.fromEntries((await lireChallengesDesCommissions("a1", vue(...n)))!.origines);

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  for (const k of ["commissions", "factures", "devis", "origines", "lectures"] as const)
    base[k].length = 0;
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("origine d'une vente", () => {
  it.each(["APPORTEUR_CHALLENGES_ESPACE_ENABLED", "APPORTEUR_CHALLENGES_PALIERS_ENABLED"])(
    "%s éteint : null, sans aucune lecture",
    async (k) => {
      delete process.env[k];
      vente("A1");
      expect(await lireChallengesDesCommissions("a1", vue("A1"))).toBeNull();
      expect(base.lectures).toHaveLength(0);
    },
  );

  it("sans identifiant d'apporteur : rien n'est lu", async () => {
    expect(await lireChallengesDesCommissions("", vue("A1"))).toBeNull();
    expect(base.lectures).toHaveLength(0);
  });

  it("sans ligne : apportée par vous ; ligne « Axion » sur la commande : Axion ; inconnue : à vérifier", async () => {
    vente("A1");
    vente("A2");
    vente("A3");
    base.origines.push(
      { factureId: "f-A2", origine: "trouvee_par_axion" },
      { factureId: "f-A3", origine: "autre_chose" },
    );
    expect(await lues("A1", "A2", "A3")).toEqual({
      A1: "trouvee_par_apporteur",
      A2: "trouvee_par_axion",
      A3: "a_verifier",
    });
  });

  it("aucune étiquette hors Journée IA ni avant 2027", async () => {
    vente("A1", { journee: false });
    vente("A2", { jour: "2026-12-15" });
    expect(await lues("A1", "A2")).toEqual({});
  });

  it("un numéro qui mêle des ventes différentes ne reçoit rien", async () => {
    vente("A1");
    base.commissions.push({
      apporteurId: "a1",
      autofactureNumero: "A1",
      factureId: "inconnue",
      parrainage: false,
    });
    expect(await lues("A1")).toEqual({});
  });

  it("la vente d'un autre apporteur n'est jamais lue", async () => {
    vente("B1", { apporteur: "a2" });
    expect(await lues("B1")).toEqual({});
    expect(base.lectures).toEqual([expect.objectContaining({ apporteurId: "a1" })]);
  });
});
