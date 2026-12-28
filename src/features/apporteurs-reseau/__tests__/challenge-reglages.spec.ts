// Réglages des challenges : saisie, priorité des sources, historique, plafond qui avertit seulement.
// Tous les montants sont inventés.
import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  upsert: vi.fn(),
  historique: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const tx = {
    challengeReglage: { findUnique: db.findUnique, upsert: db.upsert },
    challengeHistorique: { create: db.historique },
  };
  return {
    prisma: {
      challengeReglage: { findMany: db.findMany },
      $transaction: (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});

import {
  alertePlafondAnnuel,
  CLES_REGLAGES,
  ecrireReglageChallenge,
  lireReglagesChallenges,
  validerValeurReglage,
  REGLAGES_LUS,
} from "../challenge-reglages";
import { DEFINITIONS_REGLAGES } from "../challenge-reglages-defaut";

beforeEach(() => {
  vi.clearAllMocks();
  db.findMany.mockResolvedValue([]);
  db.findUnique.mockResolvedValue(null);
});
afterEach(() => vi.unstubAllEnvs());

describe("aucun montant dans le code", () => {
  it("aucun réglage en euros n'a de valeur de départ", () => {
    const enEuros = CLES_REGLAGES.filter((c) => DEFINITIONS_REGLAGES[c].type === "euros");
    expect(enEuros.length).toBeGreaterThan(0);
    for (const cle of enEuros) expect(DEFINITIONS_REGLAGES[cle].defaut).toBeNull();
  });
});

describe("priorité des sources", () => {
  it("sans ligne ni réglage du serveur, le prix minimum est absent", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "");
    const r = await lireReglagesChallenges();
    expect(r.prix_net_minimum_cents).toMatchObject({ valeur: null, origine: "absent" });
  });

  it("le réglage du serveur sert de premier prix minimum, la console l'emporte ensuite", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "12300");
    expect((await lireReglagesChallenges()).prix_net_minimum_cents).toMatchObject({
      valeur: 12300,
      origine: "serveur",
    });
    db.findMany.mockResolvedValue([
      {
        cle: "prix_net_minimum_cents",
        valeur: 45600,
        modifieLe: new Date("2027-01-02T10:00:00Z"),
        modifiePar: "admin-1",
        motif: "essai",
      },
    ]);
    expect((await lireReglagesChallenges()).prix_net_minimum_cents).toMatchObject({
      valeur: 45600,
      origine: "console",
    });
  });

  it("une valeur illisible en base est ignorée", async () => {
    db.findMany.mockResolvedValue([
      {
        cle: "carence_jours",
        valeur: "trente",
        modifieLe: new Date(),
        modifiePar: null,
        motif: null,
      },
    ]);
    expect((await lireReglagesChallenges()).carence_jours).toMatchObject({ origine: "depart" });
  });
});

describe("saisie", () => {
  it.each([
    ["prix_net_minimum_cents", "1 234,50", 123450],
    ["marches_max", "5", 5],
    ["depart_au_plus_tot_le", "2027-05-03", "2027-05-03"],
  ] as const)("%s accepte %s", (cle, brut, valeur) => {
    expect(validerValeurReglage(cle, brut)).toEqual({ ok: true, valeur });
  });

  it.each([
    ["prix_net_minimum_cents", "0"],
    ["marches_max", "11"],
    ["marches_max", "2.5"],
    ["carence_jours", "-1"],
    ["depart_au_plus_tot_le", "2027-02-30"],
  ] as const)("%s refuse %s", (cle, brut) => {
    expect(validerValeurReglage(cle, brut).ok).toBe(false);
  });
});

describe("écriture", () => {
  it("garde l'avant, l'après, l'auteur et le motif", async () => {
    db.findUnique.mockResolvedValue({ valeur: 30 });
    await expect(
      ecrireReglageChallenge({ cle: "carence_jours", valeur: 45, auteur: "a1", motif: " essai " }),
    ).resolves.toEqual({ change: true });
    expect(db.historique).toHaveBeenCalledWith({
      data: {
        objetType: "reglage",
        objetId: "carence_jours",
        avant: { valeur: 30 },
        apres: { valeur: 45 },
        auteur: "a1",
        motif: "essai",
      },
    });
  });

  it("même valeur : rien n'est écrit", async () => {
    db.findUnique.mockResolvedValue({ valeur: 45 });
    await ecrireReglageChallenge({ cle: "carence_jours", valeur: 45, auteur: "a1", motif: "x" });
    expect(db.upsert).not.toHaveBeenCalled();
    expect(db.historique).not.toHaveBeenCalled();
  });

  it("sans motif : refus, aucune écriture", async () => {
    await expect(
      ecrireReglageChallenge({ cle: "carence_jours", valeur: 45, auteur: "a1", motif: "  " }),
    ).rejects.toThrow();
    expect(db.upsert).not.toHaveBeenCalled();
  });
});

describe("plafond annuel : une alerte, jamais un refus", () => {
  it("se tait au plafond pile, avertit au-dessus, se tait sans plafond", () => {
    const base = { dejaValideCents: 9000, primeCents: 1000 };
    expect(alertePlafondAnnuel({ ...base, plafondCents: 10000 })).toBeNull();
    expect(alertePlafondAnnuel({ ...base, plafondCents: 9999 })).toContain("n'est pas réduite");
    expect(alertePlafondAnnuel({ ...base, plafondCents: null })).toBeNull();
  });
});

it("chaque réglage annoncé comme lu l'est vraiment", () => {
  const code = [
    "actions-challenges-console",
    "actions-primes-console",
    "challenge-budget",
    "presentations-mesure",
  ]
    .map((f) => readFileSync(`src/features/apporteurs-reseau/${f}.ts`, "utf8"))
    .join("\n");
  for (const cle of REGLAGES_LUS) expect(code).toContain(`${cle}.valeur`);
});
