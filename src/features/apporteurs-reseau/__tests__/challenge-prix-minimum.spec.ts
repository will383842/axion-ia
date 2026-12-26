// CH-02a et C-04 : une Journée compte si le prix net restant par Journée atteint le minimum, pour les
// seuls challenges dont le règlement porte cette condition. Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("../alerte-interne", () => ({
  alerteInterne: async (a: { jobId: string }) => {
    h.e.alertes.push(a.jobId);
    return true;
  },
}));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { constaterChallengesAvecEtat, recompterPrime } from "../challenge-constat";
import { prixMinimumJourneeCents } from "../challenge-reglages-defaut";
import { reglementPorteUnPrixMinimum } from "../challenge-regles";

const APRES = new Date("2027-01-01T08:00:00Z");
const MINI = 70_000;
const AVEC =
  "Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d’au moins 700 € HT.";
const REGLAGE = "APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS";

beforeEach(() => {
  Object.assign(h.e, neuf());
  h.e.challenges = [challenge({ seuil: 1, reglement: AVEC })];
  vi.stubEnv(REGLAGE, String(MINI));
});
afterEach(() => vi.unstubAllEnvs());

const compte = async (o: {
  journees: number;
  montantHtCents: number;
  avoirHtCents?: number;
  gesteCommercial?: boolean;
}) => {
  commande(h.e, { apporteurId: A1, ...o });
  await constaterChallengesAvecEtat(APRES);
  return h.e.primes[0]?.["nbJournees"] ?? 0;
};

describe("prix minimum par Journée", () => {
  it("2 Journées au double du minimum : 2 comptées", async () => {
    expect(await compte({ journees: 2, montantHtCents: 4 * MINI })).toBe(2);
  });
  it("net pile au minimum : compte", async () => {
    expect(await compte({ journees: 2, montantHtCents: 2 * MINI })).toBe(2);
  });
  it("un euro sous le minimum : 0", async () => {
    expect(await compte({ journees: 2, montantHtCents: 2 * MINI - 100 })).toBe(0);
  });
  it("5 % remboursés sur 10 Journées bien au-dessus du minimum : 10", async () => {
    const montantHtCents = 30 * MINI;
    expect(await compte({ journees: 10, montantHtCents, avoirHtCents: montantHtCents / 20 })).toBe(
      10,
    );
  });
  it("après remboursement, sous le minimum : aucune Journée de la commande", async () => {
    expect(await compte({ journees: 2, montantHtCents: 2 * MINI, avoirHtCents: 100 })).toBe(0);
  });
  it("un prorata à 0 ne fait pas perdre une Journée restée au-dessus du minimum", async () => {
    expect(await compte({ journees: 1, montantHtCents: 5 * MINI, avoirHtCents: 3 * MINI })).toBe(1);
  });
  it("un geste commercial ne retire rien", async () => {
    expect(
      await compte({
        journees: 2,
        montantHtCents: 2 * MINI,
        avoirHtCents: MINI,
        gesteCommercial: true,
      }),
    ).toBe(2);
  });
});

describe("challenge publié sans cette condition : règle d'origine inchangée", () => {
  beforeEach(() => {
    h.e.challenges = [challenge({ seuil: 1 })];
  });
  it("sous le minimum : compte comme avant", async () => {
    expect(await compte({ journees: 2, montantHtCents: 100 })).toBe(2);
  });
  it("5 % remboursés sur 10 Journées : 9, au prorata, comme avant", async () => {
    expect(await compte({ journees: 10, montantHtCents: 1_000_000, avoirHtCents: 50_000 })).toBe(9);
  });
  it("réglage absent : le constat tourne", async () => {
    vi.stubEnv(REGLAGE, "");
    expect(await compte({ journees: 2, montantHtCents: 100 })).toBe(2);
  });
});

describe("réglage absent ou illisible", () => {
  it.each(["", "0", "-5", "700,00", "abc"])("« %s » : aucun montant supposé", (v) => {
    vi.stubEnv(REGLAGE, v);
    expect(prixMinimumJourneeCents()).toBeNull();
  });

  it("le constat ne crée ni ne modifie rien, avec une alerte", async () => {
    vi.stubEnv(REGLAGE, "");
    h.e.primes.push({
      id: "p0",
      challengeId: h.e.challenges[0]!["id"],
      apporteurId: A1,
      statut: "a_valider",
    });
    commande(h.e, { apporteurId: "a9", journees: 2, montantHtCents: 4 * MINI });
    const r = await constaterChallengesAvecEtat(APRES);
    expect(r).toEqual({ creees: 0, interrompu: "source" });
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]!["statut"]).toBe("a_valider");
    expect(h.e.alertes[0]).toContain("challenge-prix-minimum-absent");
  });

  it("le recompte du clic refuse", async () => {
    vi.stubEnv(REGLAGE, "");
    await expect(
      recompterPrime(
        {
          debutLe: new Date("2026-12-01"),
          finLe: new Date("2026-12-31"),
          paiementJusquAu: null,
          seuil: 1,
          reglement: AVEC,
        },
        A1,
      ),
    ).rejects.toThrow("prix minimum");
  });
});

describe("lecture du règlement", () => {
  it.each([AVEC, "Un prix minimum par Journée s'applique."])("condition reconnue : %s", (t) => {
    expect(reglementPorteUnPrixMinimum(t)).toBe(true);
  });
  it.each([
    "Une Journée à prix réduit compte.",
    "Dix Journées IA facturées en décembre. 500 € hors taxes, une seule fois.",
    "La prime est d'au moins 500 € HT.",
  ])("pas de condition : %s", (t) => {
    expect(reglementPorteUnPrixMinimum(t)).toBe(false);
  });
});

describe("auto-achat, au constat", () => {
  const CLAUSE = "Une Journée commandée par vous ou par votre propre entreprise ne compte pas.";
  it.each([
    ["123456789", 0],
    ["987654321", 2],
  ])("client de SIREN %s : %s Journées", async (siren, attendu) => {
    h.e.challenges = [challenge({ seuil: 1, reglement: CLAUSE })];
    commande(h.e, { apporteurId: A1, journees: 2 });
    h.e.devis[0]!["clientId"] = "C1";
    const { prisma } = await import("@/lib/prisma");
    Object.assign(prisma, { client: { findMany: async () => [{ id: "C1", siren, siret: null }] } });
    await constaterChallengesAvecEtat(APRES);
    expect(h.e.primes[0]?.["nbJournees"] ?? 0).toBe(attendu);
  });
});
