// F5 : une Journée remboursée ne compte plus — au prorata de l'argent gardé (net / brut), arrondi
// au plus proche, la moitié pile vers le bas. Un geste commercial ne retire rien. Données FICTIVES.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("../geste-commercial", () => ({
  horsGesteCommercial: async () => ({ gesteCommercial: false }),
}));
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallenges } from "../challenge-constat";
import { journeesAuProrata } from "../challenge-regles";

const APRES = new Date("2027-01-01T08:00:00Z");
beforeEach(() => {
  const v = neuf();
  h.e.challenges = [challenge({ seuil: 1 })];
  h.e.commissions = [];
  h.e.factures = [];
  h.e.devis = [];
  h.e.paiements = new Map();
  h.e.primes = [];
  h.e.alertes = [];
  h.e.refuserCreation = false;
  void v;
});

const PRIX = 150_000;
const compte = async (o: {
  journees: number;
  avoirHtCents?: number;
  gesteCommercial?: boolean;
}) => {
  commande(h.e, { apporteurId: A1, ...o });
  await constaterChallenges(APRES);
  return h.e.primes[0]?.["nbJournees"] ?? 0;
};

describe("journeesAuProrata (pur)", () => {
  it.each([
    [3, 300_000, 450_000, 2],
    [1, 135_000, 150_000, 1],
    [1, 75_000, 150_000, 0],
    [2, 225_000, 300_000, 1],
    [10, 1_500_000, 1_500_000, 10],
    [3, 0, 450_000, 0],
    [3, -10, 450_000, 0],
    [3, 100, 0, 0],
    [5, 1_500_000, 1_500_000, 5],
  ])("%i Journée(s), net %i / brut %i → %i", (j, net, brut, attendu) => {
    expect(journeesAuProrata(j, net, brut)).toBe(attendu);
  });
});

describe("le constat compte les Journées au prorata", () => {
  it("3 Journées, 1 remboursée → 2", async () => {
    expect(await compte({ journees: 3, avoirHtCents: PRIX })).toBe(2);
  });
  it("1 Journée, 10 % de remise → 1", async () => {
    expect(await compte({ journees: 1, avoirHtCents: 15_000 })).toBe(1);
  });
  it("1 Journée, 50 % → 0 : aucune prime", async () => {
    expect(await compte({ journees: 1, avoirHtCents: 75_000 })).toBe(0);
    expect(h.e.primes).toHaveLength(0);
  });
  it("2 Journées, 25 % → 1 (moitié pile vers le bas)", async () => {
    expect(await compte({ journees: 2, avoirHtCents: 75_000 })).toBe(1);
  });
  it("10 Journées, geste commercial de 30 % → 10", async () => {
    expect(await compte({ journees: 10, avoirHtCents: 450_000, gesteCommercial: true })).toBe(10);
  });
  it("3 Journées, tout remboursé → 0", async () => {
    expect(await compte({ journees: 3, avoirHtCents: 3 * PRIX })).toBe(0);
    expect(h.e.primes).toHaveLength(0);
  });
  it("la preuve garde le nombre compté et ajoute `journeesDevis`", async () => {
    await compte({ journees: 3, avoirHtCents: PRIX });
    const preuves = h.e.primes[0]!["preuves"] as Array<Record<string, unknown>>;
    expect(preuves[0]).toMatchObject({ journees: 2, journeesDevis: 3 });
  });
  it("aucune ligne ne disparaît du faux", async () => {
    commande(h.e, { apporteurId: A1, journees: 3, avoirHtCents: PRIX });
    const avant = [h.e.factures.length, h.e.commissions.length, h.e.devis.length];
    await constaterChallenges(APRES);
    expect([h.e.factures.length, h.e.commissions.length, h.e.devis.length]).toEqual(avant);
  });
});

describe("le prorata ne compte pas un solde non payé annulé par avoir", () => {
  const PIECE = {
    devisId: null as string | null,
    avoirDeId: null as string | null,
    gesteCommercial: false,
    emiseAt: new Date("2026-12-12T10:00:00Z"),
    paidAt: new Date("2026-12-20T10:00:00Z"),
  };
  /** Acompte de 600 payé, puis d'autres pièces sous le même devis. */
  const acompte = (journees: number): { id: string; devisId: string } => {
    const id = commande(h.e, { apporteurId: A1, journees, montantHtCents: 60_000 });
    const devisId = h.e.factures.find((f) => f["id"] === id)!["devisId"] as string;
    return { id, devisId };
  };
  const piece = (o: Record<string, unknown>) =>
    h.e.factures.push({ ...PIECE, numero: o["id"], ...o });

  it("acompte payé, solde annulé par avoir, solde refait payé : 2 Journées restent 2", async () => {
    const { devisId } = acompte(2);
    piece({ id: "solde", devisId, statut: "emise", montantHtCents: 140_000 });
    piece({ id: "avoir-solde", avoirDeId: "solde", statut: "emise", montantHtCents: -140_000 });
    piece({ id: "solde-refait", devisId, statut: "payee", montantHtCents: 140_000 });
    await constaterChallenges(APRES);
    expect(h.e.primes[0]?.["nbJournees"]).toBe(2);
  });

  it("facture payée puis remboursée en partie : prorata inchangé", async () => {
    const { devisId } = acompte(4);
    piece({ id: "solde", devisId, statut: "payee", montantHtCents: 140_000 });
    piece({ id: "avoir-solde", avoirDeId: "solde", statut: "payee", montantHtCents: -70_000 });
    await constaterChallenges(APRES);
    expect(h.e.primes[0]?.["nbJournees"]).toBe(3); // 4 × 1300 / 2000
  });
});

describe("la date et la preuve viennent d'une facture qui compte", () => {
  const ORIGINE = "2026-11-30T10:00:00Z";
  const REFAITE = "2026-12-05T10:00:00Z";
  const preuve = () =>
    (h.e.primes[0]?.["preuves"] as Array<Record<string, unknown>> | undefined)?.[0];
  /** Ajoute sous le devis de `id` une autre pièce (facture ou avoir). */
  const ajouter = (id: string, o: Record<string, unknown>) =>
    h.e.factures.push({
      devisId: h.e.factures.find((f) => f["id"] === id)!["devisId"],
      avoirDeId: null,
      numero: o["id"],
      paidAt: null,
      ...o,
    });
  const avoir = (cible: string, montantHtCents: number) =>
    h.e.factures.push({
      id: `avoir-${cible}`,
      devisId: null,
      numero: `avoir-${cible}`,
      statut: "emise",
      avoirDeId: cible,
      gesteCommercial: false,
      montantHtCents: -montantHtCents,
      emiseAt: new Date(REFAITE),
      paidAt: null,
    });

  it("facture annulée en entier sans paiement puis refaite et payée : la facture refaite", async () => {
    const id = commande(h.e, { apporteurId: A1, journees: 1, emiseAt: REFAITE });
    ajouter(id, {
      id: "origine",
      statut: "emise",
      montantHtCents: PRIX,
      emiseAt: new Date(ORIGINE),
    });
    avoir("origine", PRIX);
    await constaterChallenges(APRES);
    expect(preuve()).toMatchObject({
      factureId: id,
      numero: h.e.factures[0]!["numero"],
      jourFacture: "2026-12-05",
    });
  });

  it("facture normale : inchangée", async () => {
    const id = commande(h.e, { apporteurId: A1, journees: 1 });
    await constaterChallenges(APRES);
    expect(preuve()).toMatchObject({ factureId: id, jourFacture: "2026-12-10" });
  });

  it("avoir partiel sur la facture d'origine non payée : sa date reste", async () => {
    const id = commande(h.e, { apporteurId: A1, journees: 2, emiseAt: REFAITE });
    ajouter(id, {
      id: "origine",
      statut: "emise",
      montantHtCents: PRIX,
      emiseAt: new Date("2026-12-02T10:00:00Z"),
    });
    avoir("origine", 15_000);
    await constaterChallenges(APRES);
    expect(preuve()).toMatchObject({ numero: "origine", jourFacture: "2026-12-02" });
  });

  it("aucune facture qui compte : aucune ligne, aucune erreur", async () => {
    const id = commande(h.e, { apporteurId: A1, journees: 1 });
    h.e.factures.find((f) => f["id"] === id)!["statut"] = "emise";
    avoir(id, PRIX);
    await expect(constaterChallenges(APRES)).resolves.toBeDefined();
    expect(h.e.primes).toHaveLength(0);
  });
});
