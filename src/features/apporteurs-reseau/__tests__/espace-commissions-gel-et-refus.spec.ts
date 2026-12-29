// Le câblage de l'argent dans l'espace : le gel des virements (lu, périmé, illisible) et la facture refusée
// (la dernière seulement, celle de CETTE personne). La base factice applique vraiment les filtres.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  demandes: [] as Array<Record<string, unknown>>,
  gelEnPanne: false,
  commissions: [] as Array<Record<string, unknown>>,
  factures: [] as Array<Record<string, unknown>>,
}));
vi.mock("../examen-commission", () => ({
  detailExamenPresentations: async () => ({
    enExamen: new Set(),
    nonRetenues: new Set(),
    maintenues: new Set(),
    ouvertLe: new Map(),
  }),
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const garde = (l: Ligne, where: Ligne = {}) =>
    Object.entries(where).every(([cle, f]) => {
      if (f && typeof f === "object" && "in" in f) return (f.in as unknown[]).includes(l[cle]);
      if (f !== null && typeof f === "object") throw new Error(`filtre inconnu : ${cle}`);
      return l[cle] === f;
    });
  const table = (lignes: () => Ligne[]) => ({
    findMany: async (a: { where?: Ligne; orderBy?: Ligne } = {}) => {
      const r = lignes().filter((l) => garde(l, a.where));
      const [tri] = Object.entries(a.orderBy ?? {});
      if (!tri) return r;
      const [cle, sens] = tri;
      return [...r].sort(
        (x, y) => (sens === "asc" ? 1 : -1) * (Number(x[cle] ?? 0) - Number(y[cle] ?? 0)),
      );
    },
  });
  return {
    prisma: {
      apporteurChangementIban: {
        findMany: async (a: { where: Ligne }) => {
          if (h.gelEnPanne) throw new Error("panne fictive");
          return table(() => h.demandes).findMany(a);
        },
      },
      presentationEntreprise: table(() => []),
      commissionApporteur: table(() => h.commissions),
      apporteurFactureRecue: table(() => h.factures),
    },
  };
});

import { lireEspaceCommissions } from "../espace-commissions";
import { MOTIF_FACTURE_APPORTEUR } from "../contrat-primes-reglement";
import { signalerErreurReseau } from "../signaler";

const MOI = "aaaaaaaa-0000-4000-8000-000000000001";
const AUTRE = "aaaaaaaa-0000-4000-8000-000000000002";
const MAINTENANT = new Date("2027-01-05T10:00:00Z");
const ilYA = (heures: number) => new Date(MAINTENANT.getTime() - heures * 3_600_000);
const lire = () => lireEspaceCommissions({ id: MOI, regimeTva: "franchise_293b" }, MAINTENANT);

const prime = {
  id: "c-prime",
  apporteurId: MOI,
  factureId: "f-prime",
  presentationId: null,
  presentation: null,
  parrainage: false,
  activite: "prime_challenge",
  palier: "challenge:x",
  montantCents: 8_800,
  statut: "due",
  releveMois: null,
  autofactureNumero: null,
  autofactureEmiseAt: null,
  avoirNumero: null,
  autofactureAttenteMotif: MOTIF_FACTURE_APPORTEUR,
  litigeDepuis: null,
  verseeAt: null,
  majAt: ilYA(48),
  creeAt: ilYA(48),
  regleAppliquee: "prime_challenge",
  motifNul: null,
};
const demande = (sur: Ligne = {}) => ({
  id: "d1",
  apporteurId: MOI,
  statut: "a_confirmer",
  demandeeAt: ilYA(1),
  confirmeeAt: null,
  ...sur,
});
const facture = (heures: number, statut: string, sur: Ligne = {}) => ({
  apporteurId: MOI,
  genre: "facture",
  commissionIds: ["c-prime"],
  statut,
  motifCode: statut === "refusee" ? "tva" : null,
  saisieAt: ilYA(heures),
  ...sur,
});

beforeEach(() => {
  vi.mocked(signalerErreurReseau).mockClear();
  h.demandes = [];
  h.gelEnPanne = false;
  h.commissions = [prime];
  h.factures = [];
  delete process.env.DATABASE_URL;
});

describe("virements gelés par un changement de compte", () => {
  it("dit QUI doit agir : la personne tant qu'elle n'a pas confirmé, nous ensuite", async () => {
    expect((await lire()).virementsGeles).toBeUndefined();
    h.demandes = [demande()];
    expect((await lire()).virementsGeles).toBe("a_confirmer");
    h.demandes = [demande({ statut: "confirmee", confirmeeAt: ilYA(1), demandeeAt: ilYA(100) })];
    expect((await lire()).virementsGeles).toBe("confirmee");
  });

  it("demande non confirmée de plus de 24 heures, décidée, ou d'une autre personne : aucun gel", async () => {
    for (const d of [
      demande({ demandeeAt: ilYA(25) }),
      demande({ statut: "validee" }),
      demande({ apporteurId: AUTRE }),
    ]) {
      h.demandes = [d];
      expect((await lire()).virementsGeles).toBeUndefined();
    }
  });

  it("lecture du gel en panne : aucun virement annoncé, « indisponible », et la panne est signalée", async () => {
    expect((await lire()).virementsIndisponibles).toBeFalsy();
    h.gelEnPanne = true;
    expect(await lire()).toMatchObject({
      virements: [],
      virementsIndisponibles: true,
      gelIllisible: true,
    });
    expect(signalerErreurReseau).toHaveBeenCalledTimes(1);
  });
});

describe("facture refusée", () => {
  const refus = async () => (await lire()).horsEntreprise[0]!.factureRefusee;

  it("la dernière facture est refusée : le code du motif", async () => {
    h.factures = [facture(10, "refusee")];
    expect(await refus()).toEqual({ motif: "tva" });
  });

  it("refus puis nouvelle facture : la ligne n'est plus « à refaire »", async () => {
    for (const statut of ["a_controler", "acceptee"]) {
      h.factures = [facture(2, statut), facture(10, "refusee")];
      expect(await refus()).toBeUndefined();
    }
  });

  it("nouvelle facture refusée à son tour : le dernier motif", async () => {
    h.factures = [facture(2, "refusee", { motifCode: "montant" }), facture(10, "refusee")];
    expect(await refus()).toEqual({ motif: "montant" });
  });

  it("facture refusée d'une AUTRE personne qui cite la ligne : rien", async () => {
    h.factures = [facture(2, "refusee", { apporteurId: AUTRE })];
    expect(await refus()).toBeUndefined();
  });
});
