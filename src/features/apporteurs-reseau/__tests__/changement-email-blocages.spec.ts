/**
 * Blocages du changement d'adresse e-mail (correction de la PR 3592, paquet A) : dernier changement effectif et
 * opposition « sans retour ». Base simulée (les filtres sont rejoués), adresses jamais réelles.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const APPORTEUR = "33333333-3333-4333-8333-333333333333";
const JOUR = 86_400_000;
const T0 = new Date("2026-12-13T10:00:00Z");
const il = (j: number) => new Date(T0.getTime() - j * JOUR);

type Ligne = Record<string, unknown>;
const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  erreur: null as unknown,
  orderBy: undefined as unknown,
}));

function egal(v: unknown, a: unknown): boolean {
  if (a !== null && typeof a === "object" && !(a instanceof Date)) {
    const op = a as Ligne;
    if ("in" in op) return (op["in"] as unknown[]).includes(v);
    if ("gt" in op) return v instanceof Date && v > (op["gt"] as Date);
    return false;
  }
  return (v ?? null) === (a ?? null);
}
function correspond(l: Ligne, w: Ligne): boolean {
  return Object.entries(w).every(([k, v]) =>
    k === "OR" ? (v as Ligne[]).some((x) => correspond(l, x)) : egal(l[k], v),
  );
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurChangementEmail: {
      findMany: vi.fn(async (a: { where: Ligne; take?: number; orderBy?: unknown }) => {
        h.orderBy = a.orderBy;
        if (h.erreur) throw h.erreur;
        return h.lignes.filter((l) => correspond(l, a.where)).slice(0, a.take ?? 1000);
      }),
      findFirst: vi.fn(async (a: { where: Ligne; orderBy?: { confirmeeAt: "desc" } }) => {
        if (h.erreur) throw h.erreur;
        const l = h.lignes
          .filter((x) => correspond(x, a.where))
          .sort(
            (x, y) =>
              ((y["confirmeeAt"] as Date | null)?.getTime() ?? 0) -
              ((x["confirmeeAt"] as Date | null)?.getTime() ?? 0),
          );
        return l[0] ?? null;
      }),
    },
  },
}));

import { dernierChangementAdresse, oppositionSansRetourActive } from "../changement-email-blocages";

const ligne = (over: Ligne): Ligne => ({
  apporteurId: APPORTEUR,
  origine: "espace",
  statut: "confirmee",
  confirmeeAt: null,
  opposeeAt: null,
  motifAbandon: null,
  ...over,
});

beforeEach(() => {
  h.lignes = [];
  h.erreur = null;
});

describe("dernierChangementAdresse", () => {
  it("rien : null", async () => {
    expect(await dernierChangementAdresse(APPORTEUR, il(7))).toBeNull();
  });

  it("une ligne confirmée dans la fenêtre : sa date ; hors fenêtre : null", async () => {
    h.lignes.push(ligne({ confirmeeAt: il(3) }));
    expect(await dernierChangementAdresse(APPORTEUR, il(7))).toEqual(il(3));
    expect(await dernierChangementAdresse(APPORTEUR, il(2))).toBeNull();
  });

  it("un retour en arrière est daté par l'OPPOSITION, pas par la confirmation (J-10 / opposition J-2)", async () => {
    h.lignes.push(ligne({ statut: "annulee_retour", confirmeeAt: il(10), opposeeAt: il(2) }));
    expect(await dernierChangementAdresse(APPORTEUR, il(7))).toEqual(il(2));
    // Sans date d'opposition : repli sur la confirmation.
    h.lignes = [ligne({ statut: "annulee_retour", confirmeeAt: il(3) })];
    expect(await dernierChangementAdresse(APPORTEUR, il(7))).toEqual(il(3));
  });

  it("le plus récent des changements est rendu", async () => {
    h.lignes.push(ligne({ confirmeeAt: il(5) }), ligne({ origine: "console", confirmeeAt: il(1) }));
    expect(await dernierChangementAdresse(APPORTEUR, il(7))).toEqual(il(1));
  });

  it("filtre par origine : l'espace seul ignore la console", async () => {
    h.lignes.push(ligne({ origine: "console", confirmeeAt: il(1) }), ligne({ confirmeeAt: il(5) }));
    expect(await dernierChangementAdresse(APPORTEUR, il(7), { origines: ["espace"] })).toEqual(
      il(5),
    );
    h.lignes = [ligne({ origine: "console", confirmeeAt: il(1) })];
    expect(await dernierChangementAdresse(APPORTEUR, il(7), { origines: ["espace"] })).toBeNull();
  });

  it("M-h : lecture triée par date décroissante (nulls en dernier), plafonnée à 20", async () => {
    h.lignes.push(ligne({ confirmeeAt: il(3) }));
    await dernierChangementAdresse(APPORTEUR, il(7));
    expect(h.orderBy).toEqual([
      { opposeeAt: { sort: "desc", nulls: "last" } },
      { confirmeeAt: { sort: "desc", nulls: "last" } },
    ]);
  });

  it("ne lit que les lignes de l'apporteur", async () => {
    h.lignes.push(ligne({ apporteurId: "autre", confirmeeAt: il(1) }));
    expect(await dernierChangementAdresse(APPORTEUR, il(7))).toBeNull();
  });

  it("F1 : une ligne de VÉRIFICATION (ancien = nouveau, « Adresse vérifiée par appel ») n'est pas un changement d'adresse", async () => {
    h.lignes.push(
      ligne({
        origine: "console",
        confirmeeAt: il(1),
        ancienEmailHash: "H1",
        nouvelEmailHash: "H1",
      }),
    );
    expect(await dernierChangementAdresse(APPORTEUR, il(30))).toBeNull();
    // Un vrai changement antérieur reste vu ; la vérification ne le masque ni ne le remplace.
    h.lignes.push(ligne({ confirmeeAt: il(10), ancienEmailHash: "H0", nouvelEmailHash: "H1" }));
    expect(await dernierChangementAdresse(APPORTEUR, il(30))).toEqual(il(10));
  });

  it("table absente (P2021) : pas de blocage ; autre erreur : remontée", async () => {
    h.erreur = Object.assign(new Error("t"), { code: "P2021" });
    expect(await dernierChangementAdresse(APPORTEUR, il(7))).toBeNull();
    h.erreur = new Error("autre");
    await expect(dernierChangementAdresse(APPORTEUR, il(7))).rejects.toThrow("autre");
  });
});

describe("oppositionSansRetourActive", () => {
  const marque = (opposeeAt: Date) =>
    ligne({ confirmeeAt: il(20), opposeeAt, motifAbandon: "opposition_sans_retour" });

  it("aucune marque : faux", async () => {
    h.lignes.push(ligne({ confirmeeAt: il(2) }));
    expect(await oppositionSansRetourActive(APPORTEUR)).toBe(false);
  });

  it("marque seule : vraie", async () => {
    h.lignes.push(marque(il(2)));
    expect(await oppositionSansRetourActive(APPORTEUR)).toBe(true);
  });

  it("levée par une correction console POSTÉRIEURE ; pas levée par une correction ANTÉRIEURE", async () => {
    h.lignes.push(marque(il(5)), ligne({ origine: "console", confirmeeAt: il(1) }));
    expect(await oppositionSansRetourActive(APPORTEUR)).toBe(false);
    h.lignes = [marque(il(1)), ligne({ origine: "console", confirmeeAt: il(5) })];
    expect(await oppositionSansRetourActive(APPORTEUR)).toBe(true);
  });

  it("F1 : la ligne de vérification, ignorée par dernierChangementAdresse, LÈVE bien la marque", async () => {
    h.lignes.push(
      marque(il(5)),
      ligne({
        origine: "console",
        confirmeeAt: il(1),
        ancienEmailHash: "H1",
        nouvelEmailHash: "H1",
      }),
    );
    expect(await oppositionSansRetourActive(APPORTEUR)).toBe(false);
    // Opposition « sans retour » : la ligne reste « confirmee » (l'adresse n'a pas rebougé), donc date = confirmation.
    expect(await dernierChangementAdresse(APPORTEUR, il(30))).toEqual(il(20));
  });

  it("une correction faite par l'espace ne lève rien", async () => {
    h.lignes.push(marque(il(5)), ligne({ origine: "espace", confirmeeAt: il(1) }));
    expect(await oppositionSansRetourActive(APPORTEUR)).toBe(true);
  });

  it("table absente (P2021) : faux", async () => {
    h.erreur = Object.assign(new Error("t"), { code: "P2021" });
    expect(await oppositionSansRetourActive(APPORTEUR)).toBe(false);
  });
});
