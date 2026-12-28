// CH-02a et C-04 : une Journée compte si le prix net restant par Journée atteint le minimum, pour les
// seuls challenges dont le règlement porte cette condition. Montants INVENTÉS.
import { readFileSync } from "node:fs";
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
import {
  lireConditionDePrix,
  primeAbsenteDuReglement,
  prixCiteSansEtreLu,
} from "../challenge-regles";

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
    expect(r).toEqual({ creees: 0, interrompu: "prix_minimum" });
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
          suspenduLe: null,
          produit: "journee-ia",
          produitsEligibles: null,
        },
        A1,
      ),
    ).rejects.toThrow("prix minimum");
  });
});

describe("réglage différent du montant écrit dans le règlement", () => {
  beforeEach(() => vi.stubEnv(REGLAGE, "700"));
  it("le constat ne crée rien et alerte", async () => {
    commande(h.e, { apporteurId: A1, journees: 2, montantHtCents: 100_000 });
    const r = await constaterChallengesAvecEtat(APRES);
    expect(r).toEqual({ creees: 0, interrompu: "prix_minimum" });
    expect(h.e.primes).toHaveLength(0);
    expect(h.e.alertes[0]).toContain("challenge-prix-minimum-absent");
  });
});

describe("commande qui mêle des Journées et une autre prestation", () => {
  /** `journees` Journées à `prix`, plus une formation à `autre`, sur le même devis. */
  const mixte = async (journees: number, prix: number, autre: number) => {
    commande(h.e, { apporteurId: A1, journees, montantHtCents: journees * prix + autre });
    h.e.devis[0]!["lignes"] = [
      {
        offreCode: "journee-ia",
        designation: "Journée IA",
        quantite: journees,
        prixUnitaireHtCents: prix,
      },
      { offreCode: "formation", designation: "Formation", quantite: 1, prixUnitaireHtCents: autre },
    ];
    await constaterChallengesAvecEtat(APRES);
    return h.e.primes[0]?.["nbJournees"] ?? 0;
  };
  it("une Journée trop remisée ne passe pas grâce au prix de la formation", async () => {
    expect(await mixte(1, MINI / 2, 265_000)).toBe(0);
  });
  it("des Journées au minimum comptent", async () => {
    expect(await mixte(2, MINI, 265_000)).toBe(2);
  });
  it("sans condition de prix : inchangé", async () => {
    h.e.challenges = [challenge({ seuil: 1 })];
    expect(await mixte(1, MINI / 2, 265_000)).toBe(1);
  });
  describe("un avoir fait passer les Journées sous le minimum", () => {
    const alertesMixtes = () =>
      h.e.alertes.filter((a) => a.startsWith("challenge-avoir-commande-mixte"));
    const avoir = (cents: number) => {
      const f = h.e.factures[0]!;
      h.e.factures.push({
        ...f,
        id: `${String(f["id"])}-avoir`,
        devisId: null,
        avoirDeId: f["id"],
        gesteCommercial: false,
        montantHtCents: -cents,
      });
    };
    it("avoir du montant de la formation : aucune prime, mais une alerte pour trancher", async () => {
      expect(await mixte(2, MINI, 265_000)).toBe(2);
      expect(alertesMixtes()).toEqual([]);
      h.e.primes = [];
      avoir(265_000);
      await constaterChallengesAvecEtat(APRES);
      expect(h.e.primes).toEqual([]);
      expect(alertesMixtes()).toHaveLength(1);
    });
    it.each([
      ["les Journées étaient déjà sous le minimum", MINI / 2, 265_000],
      ["les Journées restent au-dessus du minimum", MINI * 4, 1_000],
    ])("%s : pas d'alerte", async (_n, prix, remise) => {
      await mixte(2, prix, 265_000);
      avoir(remise);
      await constaterChallengesAvecEtat(APRES);
      expect(alertesMixtes()).toEqual([]);
    });
    it("commande de Journées seules, ou facturée hors période : pas d'alerte", async () => {
      await compte({ journees: 2, montantHtCents: 2 * MINI, avoirHtCents: MINI });
      expect(alertesMixtes()).toEqual([]);
      Object.assign(h.e, neuf());
      h.e.challenges = [challenge({ seuil: 1, reglement: AVEC })];
      await mixte(2, MINI, 265_000);
      h.e.factures[0]!["emiseAt"] = new Date("2026-11-10T10:00:00Z");
      avoir(265_000);
      await constaterChallengesAvecEtat(APRES);
      expect(alertesMixtes()).toEqual([]);
    });
  });
  it("prix de ligne manquant : on ne suppose rien", async () => {
    commande(h.e, { apporteurId: A1, journees: 1, montantHtCents: 5 * MINI });
    h.e.devis[0]!["lignes"] = [
      { offreCode: "journee-ia", designation: "Journée IA", quantite: 1 },
      { offreCode: "formation", designation: "Formation", quantite: 1, prixUnitaireHtCents: 100 },
    ];
    await constaterChallengesAvecEtat(APRES);
    expect(h.e.primes).toHaveLength(0);
  });
});

describe("réglage absent : une prime validée puis remboursée en entier est tout de même gelée", () => {
  const prime = (statut: string) => ({
    id: "p0",
    challengeId: h.e.challenges[0]!["id"],
    apporteurId: A1,
    statut,
    commissionId: "com-prime",
  });
  beforeEach(() => {
    vi.stubEnv(REGLAGE, "");
    h.e.commissions.push({
      id: "com-prime",
      apporteurId: A1,
      factureId: "sans-facture",
      parrainage: false,
      activite: "prime_challenge",
      statut: "due",
      litigeDepuis: null,
    });
  });
  it("validée, remboursée en entier : à reprendre et commission suspendue", async () => {
    h.e.primes.push(prime("validee"));
    commande(h.e, {
      apporteurId: A1,
      journees: 2,
      montantHtCents: 4 * MINI,
      avoirHtCents: 4 * MINI,
    });
    const r = await constaterChallengesAvecEtat(APRES);
    expect(r.interrompu).toBe("prix_minimum");
    expect(h.e.primes[0]!["statut"]).toBe("a_reprendre");
    expect(h.e.commissions[0]!["litigeDepuis"]).toEqual(APRES);
  });
  it("validée, commande intacte : rien ne change", async () => {
    h.e.primes.push(prime("validee"));
    commande(h.e, { apporteurId: A1, journees: 2, montantHtCents: 4 * MINI });
    await constaterChallengesAvecEtat(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("validee");
  });
  it("validée, commande mixte intacte dont un prix de ligne manque : rien ne change", async () => {
    h.e.primes.push(prime("validee"));
    commande(h.e, { apporteurId: A1, journees: 2, montantHtCents: 4 * MINI });
    h.e.devis[0]!["lignes"] = [
      { offreCode: "journee-ia", designation: "Journée IA", quantite: 2 },
      { offreCode: "formation", designation: "Formation", quantite: 1, prixUnitaireHtCents: 100 },
    ];
    await constaterChallengesAvecEtat(APRES);
    expect(h.e.primes[0]!["statut"]).toBe("validee");
    expect(h.e.commissions[0]!["litigeDepuis"]).toBeNull();
  });
  it("validée et gelée par le constat, commande intacte : le gel reste, on ne suppose rien", async () => {
    h.e.primes.push(prime("validee"));
    Object.assign(h.e.commissions[0]!, {
      litigeDepuis: APRES,
      litigeMotif: "[prime à reprendre] essai",
    });
    commande(h.e, { apporteurId: A1, journees: 2, montantHtCents: 4 * MINI });
    await constaterChallengesAvecEtat(APRES);
    expect(h.e.commissions[0]!["litigeDepuis"]).toEqual(APRES);
  });
  it.each(["a_valider", "a_reprendre"])("%s : rien ne change", async (statut) => {
    h.e.primes.push(prime(statut));
    await constaterChallengesAvecEtat(APRES);
    expect(h.e.primes[0]!["statut"]).toBe(statut);
  });
});

describe("lecture du règlement", () => {
  const PRIME = [50_000];
  it.each([
    AVEC,
    "Son prix net facturé par Axion-IA.com est d’au moins 700 € HT.",
    "Son prix net est au minimum 700 euros HT.",
    "Son prix net est supérieur ou égal à 700,00\u00a0€ HT. Prime : 500 €.",
  ])("condition lue : %s", (t) => {
    expect(lireConditionDePrix(t)).toEqual({ etat: "minimum", cents: MINI });
    expect(prixCiteSansEtreLu(t, PRIME)).toBe(false);
  });
  it.each([
    "Un prix minimum par Journée s'applique.",
    "Aucun prix minimum n'est demandé.",
    "Son prix est d'au moins 700 € HT.",
    "Une Journée facturée moins de 700 € HT ne compte pas.",
    "Seule compte une Journée au prix public ou avec une remise de 10 % au plus.",
    "Le tarif ne doit pas être inférieur au tarif public.",
    "Le prix plancher est de sept cents euros.",
    "Il faut au moins 700 EUR HT par Journée.",
    "Le prix net est d'au moins 700 € HT, ou son prix net est d'au moins 900 € HT.",
    "Chaque Journée est vendue 700 euros au moins.",
    "Son prix net facturé est d’au moins 700 € TTC.",
    "Son prix net facturé est d’au moins 700 € (TTC).",
    `${AVEC} Une remise de plus de 10 % exclut la Journée.`,
    `Une remise de plus de 10 % exclut la Journée. ${AVEC}`,
  ])("condition que le calcul ne sait pas lire : %s", (t) => {
    expect(prixCiteSansEtreLu(t, PRIME)).toBe(true);
  });
  it.each([
    "Dix Journées IA facturées en décembre. 500 € hors taxes, une seule fois.",
    "La prime est d'au moins 500 € HT.",
  ])("pas de condition : %s", (t) => {
    expect(lireConditionDePrix(t)).toEqual({ etat: "aucune" });
    expect(prixCiteSansEtreLu(t, PRIME)).toBe(false);
  });
  it("le règlement type publié en décembre : aucune condition", () => {
    const t = readFileSync(`${__dirname}/challenge-reglement-type.txt`, "utf8");
    expect(lireConditionDePrix(t)).toEqual({ etat: "aucune" });
    expect(prixCiteSansEtreLu(t, [200_000])).toBe(false);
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

describe("M8 : le message dit ce qui ne va pas", () => {
  it("le règlement écrit 111 €, la prime saisie vaut 112 €", () => {
    expect(primeAbsenteDuReglement("Une prime de 111 € HT est versée.", [11_200])).toBe(true);
  });
  it("une phrase de prix seule ne parle pas de la prime", () => {
    expect(
      primeAbsenteDuReglement("Prime de 111 € HT. Son prix est d'au moins 700 € HT.", [11_100]),
    ).toBe(false);
    expect(primeAbsenteDuReglement("Son prix est d'au moins 700 € HT.", [11_100])).toBe(false);
  });
});
