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
import { empreinteChallenge } from "../challenge-regles";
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
/** Un challenge tel que la publication le laisse : l'empreinte porte ses trois paliers. */
const fige = (o: Record<string, unknown> = {}) => {
  const c = challenge({ critere: "facturees_dans_la_periode", ...o });
  const jour = (k: string) => (c[k] as Date).toISOString().slice(0, 10);
  const regle = {
    ...c,
    debutLe: jour("debutLe"),
    finLe: jour("finLe"),
    paiementJusquAu: jour("paiementJusquAu"),
  };
  return { ...c, reglementSha256: empreinteChallenge(regle as never, TROIS) };
};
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
    // Une marche manque : on ne paie pas la marche d'en dessous en silence.
    expect(paliersLisibles([TROIS[2]!, TROIS[0]!])).toBeNull();
    expect(paliersLisibles([TROIS[1]!, TROIS[2]!])).toBeNull();
    expect(paliersLisibles([TROIS[1]!, TROIS[0]!])?.map((p) => p.marche)).toEqual([1, 2]);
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
    h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, version: null })];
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
    h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, version: null })];
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constaterChallenges(APRES);
    commande(h.e, { apporteurId: A1, journees: 5 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(1);
    expect(h.e.primes[0]).toMatchObject({ palierRang: 3, montantHtCents: 77_700 });
  });
  it("seule la version en cours du règlement compte", async () => {
    h.e.paliers = enBase(1);
    h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, version: 2 })];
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

describe("constat avec paliers : ce qui ne doit pas bouger", () => {
  const trois = () => {
    h.e.paliers = enBase();
    h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, version: null })];
  };
  it("validée pendant le constat : elle garde son palier et son montant", async () => {
    trois();
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constaterChallenges(APRES);
    commande(h.e, { apporteurId: A1, journees: 5 });
    const { prisma } = await import("@/lib/prisma");
    const espion = vi.spyOn(prisma.challengePrime, "findMany").mockImplementationOnce((async () => {
      const lues = h.e.primes.map((p) => ({ ...p }));
      h.e.primes[0]!["statut"] = "validee";
      return lues;
    }) as never);
    await constaterChallenges(APRES);
    espion.mockRestore();
    expect(h.e.primes[0]).toMatchObject({
      statut: "validee",
      palierRang: 1,
      montantHtCents: 11_100,
    });
  });
  it("première marche différente du seuil ou de la prime du challenge : aucune prime", async () => {
    trois();
    h.e.challenges = [fige({ seuil: 7, primeHtCents: 77_700, version: null })];
    commande(h.e, { apporteurId: A1, journees: 7 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
  });
  it.each([{ niveau: "mensuel" }, { version: 1 }])(
    "challenge d'après les paliers, sans aucun palier (%o) : rien d'inventé",
    async (champ) => {
      h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, ...champ })];
      commande(h.e, { apporteurId: A1, journees: 7 });
      await constaterChallenges(APRES);
      expect(h.e.paliers).toEqual([]);
      expect(h.e.primes).toHaveLength(0);
    },
  );
  it("paliers illisibles : une prime validée et remboursée est tout de même à reprendre", async () => {
    trois();
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constaterChallenges(APRES);
    h.e.primes[0]!["statut"] = "validee";
    h.e.paliers = [];
    h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, version: 2 })];
    h.e.commissions = [];
    await constaterChallenges(APRES);
    expect(h.e.primes[0]).toMatchObject({ statut: "a_reprendre", palierRang: 1 });
  });
  it("le jour d'atteinte est celui du palier payé", async () => {
    trois();
    commande(h.e, { apporteurId: A1, journees: 2, emiseAt: "2026-12-03T10:00:00Z" });
    commande(h.e, { apporteurId: A1, journees: 2, emiseAt: "2026-12-09T10:00:00Z" });
    await constaterChallenges(APRES);
    expect((h.e.primes[0]!["atteintLe"] as Date).toISOString().slice(0, 10)).toBe("2026-12-09");
  });
  it("fenêtre de création fermée : le palier d'une prime à valider descend avec le compte", async () => {
    trois();
    commande(h.e, { apporteurId: A1, journees: 2 });
    commande(h.e, { apporteurId: A1, journees: 5 });
    await constaterChallenges(APRES);
    expect(h.e.primes[0]).toMatchObject({ palierRang: 3 });
    h.e.commissions = h.e.commissions.slice(0, 1);
    await constaterChallenges(new Date("2028-01-01T08:00:00Z"));
    expect(h.e.primes[0]).toMatchObject({ palierRang: 1, montantHtCents: 11_100 });
  });
});

describe("challenge de présentation", () => {
  it.each(["true", "false"])("paliers « %s » : le constat ne touche à rien", async (reglage) => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = reglage;
    h.e.challenges = [fige({ seuil: 1, niveau: "cooptation" })];
    commande(h.e, { apporteurId: A2, journees: 3 });
    h.e.commissions.push({
      id: "com-prime",
      apporteurId: A1,
      factureId: "sans-facture",
      parrainage: false,
      activite: "prime_challenge",
      statut: "due",
      litigeDepuis: null,
    });
    h.e.primes = [
      {
        id: "p1",
        challengeId: CH,
        apporteurId: A1,
        statut: "validee",
        commissionId: "com-prime",
        presenteId: "x1",
      },
      { id: "p2", challengeId: CH, apporteurId: A1, statut: "a_valider", presenteId: "x2" },
    ];
    const avant = structuredClone([h.e.primes, h.e.commissions]);
    await constaterChallenges(APRES);
    expect([h.e.primes, h.e.commissions]).toEqual(avant);
    expect(h.e.alertes).toEqual([]);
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

describe("brouillon mis à l'écart", () => {
  it("archivé sans avoir jamais été publié : aucune prime", async () => {
    h.e.paliers = [];
    h.e.challenges = [
      fige({ statut: "archive", publieAt: null, archiveAt: new Date("2026-12-20T10:00:00Z") }),
    ];
    commande(h.e, { apporteurId: A1, journees: 12, emiseAt: "2026-12-03T10:00:00Z" });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
  });
});

describe("empreinte des paliers au constat", () => {
  it("dernier palier effacé après la publication : aucune prime, jamais le palier d'en dessous", async () => {
    h.e.paliers = enBase().slice(0, 2);
    h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, version: null })];
    commande(h.e, { apporteurId: A1, journees: 7 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
  });

  it("il ne reste que le premier palier : aucune prime non plus", async () => {
    h.e.paliers = enBase().slice(0, 1);
    h.e.challenges = [fige({ seuil: 2, primeHtCents: 11_100, version: 1, niveau: "mensuel" })];
    commande(h.e, { apporteurId: A1, journees: 7 });
    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(0);
  });
});
