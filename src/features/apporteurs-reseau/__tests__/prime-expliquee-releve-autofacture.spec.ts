import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Lot 5-E3 : la prime s'explique sur le relevé et la facture, réglage des paliers allumé ; éteint, rien
// ne change. Montants inventés.

const CHALLENGE = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";

const d = vi.hoisted(() => ({
  lectures: 0,
  versements: [] as Array<Record<string, unknown>>,
  primes: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findMany: async () => [
        {
          id: CHALLENGE,
          titre: "Paliers d'essai",
          debutLe: new Date("2027-02-01T00:00:00Z"),
          finLe: new Date("2027-02-28T00:00:00Z"),
          seuil: 3,
          primeHtCents: 11_100,
        },
      ],
    },
    challengePrime: {
      findMany: async () => {
        d.lectures += 1;
        return d.primes;
      },
    },
    challengePrimeVersement: {
      findMany: async (a: { where: Record<string, unknown> }) => {
        d.lectures += 1;
        return "commissionId" in a.where
          ? d.versements.filter((v) =>
              (a.where["commissionId"] as { in: string[] }).in.includes(
                v["commissionId"] as string,
              ),
            )
          : d.versements;
      },
    },
    challengePalier: {
      findMany: async () =>
        [
          [1, 3, 11_100],
          [2, 6, 44_400],
        ].map(([rang, seuilJournees, montantHtCents]) => ({
          challengeId: CHALLENGE,
          versionReglement: 1,
          rang,
          seuilJournees,
          montantHtCents,
        })),
    },
  },
}));

import { designationCommission } from "../autofacture-donnees";
import { explicationsDesPrimes, titresDesPrimes } from "../prime-challenge";
import { calculerReleve } from "../releve-mensuel/calcul";
import { textesDuReleve } from "../releve-mensuel/pdf";
import type { CommissionLue, EntreeReleve } from "../releve-mensuel/types";

const PALIER = `challenge:${CHALLENGE}`;
const LIGNES = [
  { id: "c1", activite: "prime_challenge", palier: PALIER },
  { id: "c2", activite: "prime_challenge", palier: PALIER },
];

function commission(id: string, montantCents: number): CommissionLue {
  return {
    id,
    activite: "prime_challenge",
    palier: PALIER,
    parrainage: false,
    statut: "autofacturee",
    montantCents,
    factureHtCents: 0,
    prixPublicHtCents: null,
    entreprise: null,
    factureClientNumero: null,
    factureClientDate: null,
    encaissementIntegralAt: null,
    autofactureNumero: "AXI-APP-2027-0001",
    autofactureEmiseAt: new Date("2027-03-10T10:00:00Z"),
    avoirNumero: null,
    autofactureAttenteMotif: null,
    autofactureAttenteDepuis: null,
    litigeDepuis: null,
    verseeAt: null,
    creeAt: new Date("2027-03-05T10:00:00Z"),
    majAt: new Date("2027-03-10T10:00:00Z"),
    regleAppliquee: "prime_challenge",
    versionContrat: null,
  };
}

const entree = (commissions: CommissionLue[]): EntreeReleve => ({
  periode: "2027-03",
  preparationAt: new Date("2027-04-02T08:00:00Z"),
  commissions,
  pieces: [],
});

const textes = (e: EntreeReleve) =>
  textesDuReleve(calculerReleve(e).contenu, { numero: "REL-2027-03-0001", destinataire: "Essai" })
    .join(" ")
    .replace(/\s+/g, " ");

beforeEach(() => {
  d.lectures = 0;
  d.primes = [
    {
      id: "p1",
      challengeId: CHALLENGE,
      commissionId: "c1",
      versionReglement: 1,
      fenetreDebutLe: null,
      fenetreFinLe: null,
    },
  ];
  d.versements = [
    { primeId: "p1", palierRang: 1, montantHtCents: 11_100, commissionId: "c1" },
    { primeId: "p1", palierRang: 2, montantHtCents: 33_300, commissionId: "c2" },
  ];
});
afterEach(() => vi.unstubAllEnvs());

describe("réglage des paliers éteint : rien ne change", () => {
  it("la ligne du relevé est celle d'avant, même avec une explication", async () => {
    const e = entree([commission("c1", 11_100)]);
    expect((await explicationsDesPrimes(LIGNES)).size).toBe(0);
    expect(d.lectures).toBe(0);
    const ligne = calculerReleve(e).contenu.facturees.lignes[0]!;
    expect(ligne).toMatchObject({
      entreprise: null,
      prestation: "Prime exceptionnelle",
      baseHtCents: 0,
    });
    // Le défaut connu (R56), inchangé tant que le réglage est éteint.
    expect(textes(e)).toContain("Entreprise présentée");
    expect(textes(e)).toContain("Base 0,00 € HT");
  });

  it("l'autofacture porte le seul titre", async () => {
    const titres = await titresDesPrimes(LIGNES);
    expect(titres.get(CHALLENGE)).toBe("Paliers d'essai");
  });
});

describe("réglage des paliers allumé", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true"));

  it("R56 : ni « Entreprise présentée » ni « Base 0,00 € HT », même sans explication", () => {
    const e = entree([commission("c1", 11_100)]);
    expect(textes(e)).toContain("Prime de challenge");
    expect(textes(e)).not.toContain("Entreprise présentée");
    expect(textes(e)).not.toMatch(/Base 0,00/);
  });

  it("le relevé dit le titre, la période, le palier et le calcul du complément", async () => {
    const x = await explicationsDesPrimes(LIGNES);
    const e = entree([
      { ...commission("c1", 11_100), prime: x.get("c1")! },
      { ...commission("c2", 33_300), prime: x.get("c2")! },
    ]);
    const t = textes(e);
    expect(t).toContain("Paliers d'essai");
    expect(t).toContain(
      "Prime exceptionnelle, du 01/02/2027 au 28/02/2027, palier de 3 Journées comptées",
    );
    expect(t).toContain(
      "Complément de prime, du 01/02/2027 au 28/02/2027, palier de 6 Journées comptées : 444,00 € HT en tout, moins 111,00 € HT déjà comptés",
    );
    expect(t).not.toMatch(/reprise|prorata|sans remboursement/i);
    // Les montants sont ceux des commissions, inchangés.
    expect(
      calculerReleve(e)
        .contenu.facturees.lignes.map((l) => l.montantHtCents)
        .sort(),
    ).toEqual([11_100, 33_300]);
  });

  it("des montants qui ne se recoupent pas : aucun calcul affiché", async () => {
    d.versements[1]!["montantHtCents"] = 20_000;
    expect((await explicationsDesPrimes(LIGNES)).get("c2")!.dejaCompteCents).toBeNull();
  });

  it("une prime sans versement (d'avant les paliers) dit sa période, sans palier", async () => {
    d.versements = [];
    const x = await explicationsDesPrimes([LIGNES[0]!]);
    expect(x.get("c1")).toMatchObject({ seuil: null, complement: false });
  });

  it("l'autofacture dit le titre, la période et le palier", async () => {
    const titres = await titresDesPrimes([LIGNES[1]!]);
    expect(
      designationCommission({
        activite: "prime_challenge",
        palier: PALIER,
        parrainage: false,
        montantCents: 33_300,
        prixPublicHtCents: null,
        factureHtCents: 0,
        statut: "autofacturee",
        titrePrime: titres.get(CHALLENGE)!,
      } as never),
    ).toBe(
      "Prime exceptionnelle — Paliers d'essai, du 01/02/2027 au 28/02/2027, palier de 6 Journées comptées (complément de commission)",
    );
  });
});
