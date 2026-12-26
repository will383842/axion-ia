// Lot 5-B2 : paliers des challenges (montant TOTAL, jamais la somme). Montants INVENTÉS.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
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

import { EXCEPTIONS_EFFACEMENT_DOSSIER } from "@/lib/rgpd-erase";
import { constaterChallenges } from "../challenge-constat";
import {
  jourAtteint,
  niveauDe,
  palierAtteint,
  palierDu,
  paliersLisibles,
} from "../challenge-paliers";

const APRES = new Date("2027-01-01T08:00:00Z");
const TROIS = [
  { marche: 1, seuil: 2, montantHtCents: 11_100 },
  { marche: 2, seuil: 4, montantHtCents: 33_300 },
  { marche: 3, seuil: 7, montantHtCents: 77_700 },
];
const enBase = (version = 1) =>
  TROIS.map((p) => ({
    challengeId: CH,
    versionReglement: version,
    rang: p.marche,
    seuilJournees: p.seuil,
    montantHtCents: p.montantHtCents,
  }));

beforeEach(() => {
  Object.assign(h.e, neuf(), { traces: [], paliers: [] });
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("règles pures", () => {
  it("le palier le plus haut atteint, jamais la somme", () => {
    expect(palierAtteint(TROIS, 1)).toBeNull();
    expect(palierAtteint(TROIS, 2)?.montantHtCents).toBe(11_100);
    expect(palierAtteint(TROIS, 6)?.montantHtCents).toBe(33_300);
    expect(palierAtteint(TROIS, 50)?.montantHtCents).toBe(77_700);
  });
  it("paliers non croissants, en double ou absents : illisibles", () => {
    expect(paliersLisibles([])).toBeNull();
    expect(
      paliersLisibles([TROIS[0]!, { marche: 2, seuil: 4, montantHtCents: 11_100 }]),
    ).toBeNull();
    expect(
      paliersLisibles([TROIS[0]!, { marche: 2, seuil: 2, montantHtCents: 22_200 }]),
    ).toBeNull();
    expect(paliersLisibles([TROIS[0]!, TROIS[0]!])).toBeNull();
    expect(paliersLisibles([TROIS[2]!, TROIS[0]!])?.map((p) => p.marche)).toEqual([1, 3]);
  });
  it("jour du franchissement, et niveau nul = mensuel", () => {
    const preuves = [
      { jourFacture: "2026-12-02", journees: 2 },
      { jourFacture: "2026-12-09", journees: 2 },
    ];
    expect(jourAtteint(preuves, 3)).toBe("2026-12-09");
    expect(palierDu(TROIS, { nbJournees: 4, preuves })?.atteintLe).toBe("2026-12-09");
    expect(niveauDe({})).toBe("mensuel");
    expect(niveauDe({ niveau: "temps_fort" })).toBe("temps_fort");
  });
});

describe("constat avec paliers", () => {
  it("trois paliers : la prime porte le palier atteint et son total", async () => {
    h.e.paliers = enBase();
    h.e.challenges = [challenge({ seuil: 2, primeHtCents: 11_100, version: null })];
    commande(h.e, { apporteurId: A1, journees: 4, emiseAt: "2026-12-05T10:00:00Z" });
    commande(h.e, { apporteurId: A2, journees: 1 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]).toMatchObject({
      apporteurId: A1,
      palierRang: 2,
      montantHtCents: 33_300,
      versionReglement: 1,
    });
  });
  it("le compte monte : la prime à valider suit, sans doublon", async () => {
    h.e.paliers = enBase();
    h.e.challenges = [challenge({ seuil: 2, primeHtCents: 11_100, version: null })];
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constaterChallenges(APRES);
    commande(h.e, { apporteurId: A1, journees: 5 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]).toMatchObject({ palierRang: 3, montantHtCents: 77_700 });
  });
  it("seule la version en cours du règlement compte", async () => {
    h.e.paliers = enBase(1);
    h.e.challenges = [challenge({ seuil: 2, primeHtCents: 11_100, version: 2 })];
    commande(h.e, { apporteurId: A1, journees: 7 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
    expect(h.e.alertes.join()).toContain("challenge-paliers-illisibles");
  });
  it("challenge d'avant les paliers : un palier posé une seule fois, même résultat", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    await constaterChallenges(APRES);
    expect(h.e.paliers).toHaveLength(1);
    const avec = { ...h.e.primes[0]! };

    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    Object.assign(h.e, neuf(), { paliers: [] });
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    const sans = h.e.primes[0]!;
    expect(h.e.paliers).toEqual([]);
    expect("palierRang" in sans).toBe(false);
    for (const k of ["statut", "nbJournees", "atteintLe", "apporteurId"])
      expect(sans[k]).toEqual(avec[k]);
    expect(avec).toMatchObject({ palierRang: 1, montantHtCents: 200_000 });
  });
});

describe("effacement et export des tables M-CH1", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf8");
  const bloc = (m: string) => schema.slice(0, schema.indexOf(`model ${m} {`));
  it.each(["ChallengePrimeVersement", "VenteOrigine", "ChallengeHistorique"])(
    "%s est gardé à l'effacement, avec son motif",
    (modele) => {
      const e = EXCEPTIONS_EFFACEMENT_DOSSIER.find((x) => x.modele === modele);
      expect(e?.motif).toMatch(/L\.123-22/);
    },
  );
  it.each(["ChallengePalier", "ChallengeReglage"])("%s ne porte aucune personne", (modele) => {
    expect(bloc(modele).trimEnd().split("\n").at(-1)).toContain("rgpd: technique");
  });
});
