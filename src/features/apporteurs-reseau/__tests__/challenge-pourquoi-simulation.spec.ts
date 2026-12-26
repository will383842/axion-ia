import { beforeEach, describe, expect, it, vi } from "vitest";

import { A1, A2, commande, neuf, Etat } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({ e: null as unknown as Etat, essais: [] as string[] }));
vi.mock("@/lib/prisma", async () => {
  const f = await import("./challenge-constat-faux");
  h.e = f.neuf();
  return { prisma: f.creerPrisma(h.e) };
});
vi.mock("../paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async (ids: string[]) =>
    new Map(ids.map((i) => [i, h.e.paiements.get(i) ?? null])),
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: async () => true }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../dossiers-essai-lecture", () => ({
  idsDossiersEssai: async () => new Set(h.essais),
}));

import { constaterChallenges } from "../challenge-constat";
import { expliquerPrime, type ExplicationPrime } from "../challenge-pourquoi";
import { simulerChallenge } from "../challenge-simulation";

const APRES = new Date("2027-01-01T08:00:00Z"); // 1er janvier, Paris
const CONSOLE = "APPORTEUR_CHALLENGES_CONSOLE_ENABLED";
const PALIERS = "APPORTEUR_CHALLENGES_PALIERS_ENABLED";
// Un prix de client reconnaissable : il ne doit sortir d'aucun des deux objets.
const PRIX_CLIENT = 7_654_321;

beforeEach(() => {
  const v = neuf();
  h.e.challenges = v.challenges;
  h.e.commissions = [];
  h.e.factures = [];
  h.e.devis = [];
  h.e.paiements = new Map();
  h.e.primes = [];
  h.e.alertes = [];
  h.e.paliers = [];
  h.e.versements = [];
  h.e.origines = [];
  h.e.historique = [];
  h.e.refuserCreation = false;
  h.essais = [];
  vi.stubEnv(CONSOLE, "true");
  vi.stubEnv(PALIERS, "true");
});

const challenge = () => h.e.challenges[0]!;
const idChallenge = () => challenge()["id"] as string;

async function expliquer(apporteurId: string): Promise<ExplicationPrime> {
  const prime = h.e.primes.find((p) => p["apporteurId"] === apporteurId)!;
  const r = await expliquerPrime(prime["id"] as string);
  if (!r.ok) throw new Error(r.code);
  return r.explication;
}

const lignes = async () => {
  const r = await simulerChallenge(idChallenge());
  if (!r.ok) throw new Error(r.code);
  return r;
};

describe("réglages éteints", () => {
  it.each([CONSOLE, PALIERS])("sans %s : rien n'est lu ni rendu", async (nom) => {
    vi.stubEnv(nom, "false");
    expect(await simulerChallenge(idChallenge())).toEqual({ ok: false, code: "eteint" });
    expect(await expliquerPrime("x")).toEqual({ ok: false, code: "eteint" });
  });
});

describe("simulation « qui toucherait quoi » (R75)", () => {
  it("donne les mêmes montants que le constat, et n'écrit rien", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 12 });
    const avant = JSON.stringify([h.e.primes, h.e.paliers, h.e.alertes]);
    const sim = await lignes();
    expect(JSON.stringify([h.e.primes, h.e.paliers, h.e.alertes])).toBe(avant);

    await constaterChallenges(APRES);
    expect(h.e.primes).toHaveLength(sim.lignes.length);
    for (const l of sim.lignes) {
      const p = h.e.primes.find((x) => x["apporteurId"] === l.apporteurId)!;
      expect([p["nbJournees"], p["palierRang"], p["montantHtCents"]]).toEqual([
        l.nbJournees,
        l.palierRang,
        l.montantHtCents,
      ]);
    }
    expect(sim.totalHtCents).toBe(
      h.e.primes.reduce((n, p) => n + (p["montantHtCents"] as number), 0),
    );
  });

  it("un dossier d'essai et un compte sous le seuil n'y sont pas", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    commande(h.e, { apporteurId: A2, journees: 1 });
    h.essais = [A1];
    expect((await lignes()).lignes).toEqual([]);
  });

  it("une prime déjà décidée est montrée mais hors du total", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    await constaterChallenges(APRES);
    h.e.primes[0]!["statut"] = "validee";
    const sim = await lignes();
    expect(sim.lignes[0]!.primeStatut).toBe("validee");
    expect(sim.totalHtCents).toBe(0);
  });
});

describe("« Pourquoi ce montant ? »", () => {
  it("Journées comptées de la photographie, écartées avec leur motif (R39)", async () => {
    commande(h.e, { apporteurId: A1, journees: 10 });
    const nonPayee = commande(h.e, { apporteurId: A1, journees: 1, payeLe: null });
    const axion = commande(h.e, { apporteurId: A1, journees: 1 });
    challenge()["reglement"] = "Une vente trouvée par Axion ne compte pas.";
    h.e.origines!.push({ factureId: axion, origine: "trouvee_par_axion", poseePar: "adm" });
    await constaterChallenges(APRES);
    const x = await expliquer(A1);
    expect(x.comptees.map((c) => c.journees)).toEqual([10]);
    expect(x.comptees[0]!.origine).toMatchObject({
      origine: "trouvee_par_apporteur",
      confirmeeParUnePersonne: false,
    });
    const motifs = new Map(x.comparaison!.ecartees.map((e) => [e.factureId, e.motif]));
    expect(motifs.get(nonPayee)).toBe("pas_payee");
    expect(motifs.get(axion)).toBe("trouvee_par_axion");
    expect(x.comparaison!.ecart).toBe(false);
  });

  it("la photographie ne change pas si l'origine est corrigée ensuite ; l'écart est signalé", async () => {
    const f = commande(h.e, { apporteurId: A1, journees: 10 });
    challenge()["reglement"] = "Une vente trouvée par Axion ne compte pas.";
    await constaterChallenges(APRES);
    h.e.origines!.push({ factureId: f, origine: "trouvee_par_axion", poseePar: "adm" });
    h.e.historique!.push({ objetType: "vente_origine", objetId: f, motif: "correction" });
    const x = await expliquer(A1);
    expect(x.comptees).toHaveLength(1);
    expect(x.comptees[0]!.origine.confirmeeParUnePersonne).toBe(true);
    expect(x.comparaison).toMatchObject({ ecart: true, nbJourneesAujourdhui: 0 });
  });

  it("deux apporteurs : aucun ne voit les ventes ni la prime de l'autre", async () => {
    const f1 = commande(h.e, { apporteurId: A1, journees: 10 });
    const f2 = commande(h.e, { apporteurId: A2, journees: 10 });
    const g2 = commande(h.e, { apporteurId: A2, journees: 1, payeLe: null });
    await constaterChallenges(APRES);
    const x = await expliquer(A1);
    const rendu = JSON.stringify(x);
    expect(rendu).toContain(f1);
    for (const autre of [A2, `"${f2}"`, `"${g2}"`]) expect(rendu).not.toContain(autre);
    expect(await expliquerPrime(x.primeId, { apporteurId: A2 })).toEqual({
      ok: false,
      code: "inconnue",
    });
  });

  it("aucun prix de client dans les objets rendus", async () => {
    commande(h.e, { apporteurId: A1, journees: 10, montantHtCents: PRIX_CLIENT });
    commande(h.e, { apporteurId: A1, journees: 1, payeLe: null, montantHtCents: PRIX_CLIENT });
    await constaterChallenges(APRES);
    const rendu = JSON.stringify([await expliquer(A1), await lignes()]);
    expect(rendu).not.toContain(String(PRIX_CLIENT));
    expect(rendu).not.toMatch(/netHtCents|netJournees|brutJournees|factureHtCents/);
  });
});
