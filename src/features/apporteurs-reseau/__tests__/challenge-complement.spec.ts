// Lot 5-B3 : verser un palier, puis seulement son complément. Montants INVENTÉS.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { empreinteChallenge } from "../challenge-regles";
import { A1, A2, CH, challenge, commande, Etat, neuf } from "./challenge-constat-faux";

const h = vi.hoisted(() => ({
  e: null as unknown as Etat,
  pannes: new Set<string>(),
  emails: [] as string[],
}));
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
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "admin-1", role: "super_admin" } }),
}));
vi.mock("../annuaire", () => ({
  lireRegistre: async () => ({ ok: true, entreprise: { active: true } }),
  lireEntrepriseParSiren: async () => ({ ok: true, entreprise: { active: true } }),
}));
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (a: Array<{ id: string }>) => new Map(a.map((x) => [x.id, "autofacture"])),
  apporteursCouvertsParLesPrimes: async (l: Array<{ id: string }>) => new Set(l.map((a) => a.id)),
}));
// Les trois mouvements d'argent, réduits à leur effet sur la commission.
vi.mock("../ajustement", () => ({
  annulerCommission: async (id: string) => {
    if (h.pannes.has(id)) return { ok: false, message: "panne" };
    h.e.commissions.find((c) => c["id"] === id)!["statut"] = "annulee";
    return { ok: true };
  },
}));
vi.mock("../manquement", () => ({
  retenir: async (c: { id: string }) => {
    h.e.commissions.find((x) => x["id"] === c.id)!["statut"] = "retenue";
    return { ok: true, numero: "AV-1" };
  },
}));
vi.mock("../resiliation", async (original) => ({
  ...(await original<typeof import("../resiliation")>()),
  enregistrerReprise: async (r: { commissionId: string; demandeeCents: number }) => {
    h.e.commissions.push({
      id: `rep-${r.commissionId}`,
      apporteurId: A1,
      activite: "reprise",
      palier: `reprise-de:${r.commissionId}`,
      montantCents: -r.demandeeCents,
      statut: "reprise",
    });
    return { ok: true, message: "ok", repriseId: `rep-${r.commissionId}` };
  },
}));
vi.mock("../avoir-client", () => ({
  prevenirAjustement: async (a: { ligneId: string }) => void h.emails.push(a.ligneId),
  prevenirRetenue: async (_: string, n: string) => void h.emails.push(n),
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  PII_DECRYPT_PLACEHOLDER: "[illisible]",
}));
vi.mock("../commissions", () => ({
  demanderVigilance: vi.fn(),
  statutApresVigilance: async () => ({ statut: "due", demander: false }),
}));

import {
  confirmerReprisePrime,
  garderPrime,
  refuserPrime,
  refuserPrimeAction,
  reprendrePrimePourFraude,
  validerPrime,
  validerPrimeAction,
} from "../actions-primes-console";
import { constaterChallenges, constaterChallengesAvecEtat } from "../challenge-constat";
import { challengeIdDuPalier } from "../prime-challenge";

const APRES = new Date("2027-01-01T08:00:00Z");
const PRIME = "9c1d0f3a-2b4e-4c8a-8f55-3a7e6d5c4b21";
const TROIS = [
  [1, 2, 11_100],
  [2, 4, 33_300],
  [3, 7, 77_700],
] as const;

const commissions = () => h.e.commissions.filter((c) => c["activite"] === "prime_challenge");
const verse = () => commissions().reduce((n, c) => n + (c["montantCents"] as number), 0);
const prime = () => h.e.primes[0]!;
/** La prime du faux porte un identifiant court : la console exige un UUID. */
const constater = async () => {
  await constaterChallenges(APRES);
  if (h.e.primes[0]) h.e.primes[0]["id"] = PRIME;
};
const valider = () => validerPrime(PRIME, true);
const enAttente = () => h.e.versements!.filter((v) => v["statut"] === "a_valider");
const versement = (rang: number) => h.e.versements!.find((v) => v["palierRang"] === rang);
/** `journees` de plus, constatées puis validées. */
const gagner = async (journees: number, emiseAt?: string) => {
  const id = commande(h.e, { apporteurId: A1, journees, ...(emiseAt ? { emiseAt } : {}) });
  await constater();
  expect(await valider()).toEqual({ ok: true });
  return id;
};
/** Toutes les commandes des clients sont remboursées : plus aucune Journée. */
const toutRembourser = () => {
  h.e.commissions = h.e.commissions.filter((c) => c["activite"] !== "formation");
};
/** Ce que l'apporteur garde ou touchera : les commissions vivantes, reprises déduites. */
const net = () =>
  h.e.commissions
    .filter((c) => c["activite"] !== "formation")
    .filter((c) => !["annulee", "retenue"].includes(c["statut"] as string))
    .reduce((n, c) => n + (c["montantCents"] as number), 0);

beforeEach(() => {
  h.pannes.clear();
  h.emails.length = 0;
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  Object.assign(h.e, neuf(), {
    traces: [],
    versements: [],
    paliers: TROIS.map(([rang, seuil, montant]) => ({
      challengeId: CH,
      versionReglement: 1,
      rang,
      seuilJournees: seuil,
      montantHtCents: montant,
    })),
    challenges: [challenge({ seuil: 2, primeHtCents: 11_100, version: null })],
    apporteurs: [
      {
        id: A1,
        siren: "123456789",
        nom: "Fictif",
        email: "fictif@exemple.test",
        noteInterne: null,
        signatureApporteur: null,
        signeParSocieteAt: new Date("2026-11-01T00:00:00Z"),
        resilieAt: null,
      },
    ],
  });
  h.e.challenges[0]!["reglementSha256"] = empreinte(h.e.challenges[0]!);
});
afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

/** Empreinte de publication, niveaux compris : le second argument sert dès que la fonction le lit. */
const empreinte = (c: Record<string, unknown>) => {
  const jour = (d: unknown) => (d as Date).toISOString().slice(0, 10);
  return (empreinteChallenge as (regle: unknown, paliers: unknown) => string)(
    {
      ...c,
      debutLe: jour(c["debutLe"]),
      finLe: jour(c["finLe"]),
      paiementJusquAu: jour(c["paiementJusquAu"]),
      affiche: undefined,
    },
    h.e.paliers!.map((p) => ({
      marche: p["rang"],
      seuil: p["seuilJournees"],
      montantHtCents: p["montantHtCents"],
    })),
  );
};

describe("palier puis complément", () => {
  it("accord demandé par le règlement : exigé aussi pour le complément", async () => {
    const c = h.e.challenges[0]!;
    c["reglement"] = "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.";
    c["acceptationRequise"] = true;
    c["reglementSha256"] = empreinte(c);
    h.e.acceptations = [{ challengeId: c["id"], apporteurId: A1, accepteLe: new Date() }];
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    h.e.acceptations = [];
    expect(await valider()).toMatchObject({ ok: false, code: "reglement_non_accepte" });
    expect(verse()).toBe(11_100);
    h.e.acceptations = [{ challengeId: c["id"], apporteurId: A1, accepteLe: new Date() }];
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(33_300);
  });

  it("premier palier versé, puis la différence seulement, deux fois de suite", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(11_100);

    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    await constater();
    expect(h.e.versements!.filter((v) => v["statut"] === "a_valider")).toHaveLength(1);
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(33_300);

    commande(h.e, { apporteurId: A1, journees: 3 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(77_700);
    expect(commissions()).toHaveLength(3);
    expect(prime()["montantHtCents"]).toBe(77_700);
  });

  it("deux clics : un seul versement", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    const r = await Promise.all([valider(), valider()]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    const r2 = await Promise.all([valider(), valider()]);
    expect(r2.filter((x) => x.ok)).toHaveLength(1);
    expect(verse()).toBe(33_300);
  });

  it("deux paliers sautés avant validation : le total du plus haut, une seule fois", async () => {
    commande(h.e, { apporteurId: A1, journees: 8 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    await constater();
    expect(verse()).toBe(77_700);
    expect(h.e.versements!.filter((v) => v["statut"] === "a_valider")).toHaveLength(0);
  });

  it("un palier plus haut remplace le complément en attente", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    await valider();
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    commande(h.e, { apporteurId: A1, journees: 3 });
    await constater();
    const attente = h.e.versements!.filter((v) => v["statut"] === "a_valider");
    expect(attente).toHaveLength(1);
    expect(attente[0]).toMatchObject({ palierRang: 3, montantHtCents: 66_600 });
  });

  it("complément refusé par une personne : la prime reste validée, rien ne revient", async () => {
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    await valider();
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(await refuserPrime(PRIME, "à revoir")).toEqual({ ok: true });
    await constater();
    expect(prime()["statut"]).toBe("validee");
    expect(h.e.versements!.filter((v) => v["statut"] === "a_valider")).toHaveLength(0);
    expect(verse()).toBe(11_100);
  });

  it("interrupteur éteint : aucun complément ni versement", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(await valider()).toEqual({ ok: true });
    commande(h.e, { apporteurId: A1, journees: 7 });
    await constater();
    expect(verse()).toBe(11_100);
    expect(h.e.versements).toEqual([]);
    expect(await valider()).toMatchObject({ ok: false, code: "deja_decidee" });
  });
});

describe("quel palier, quel montant", () => {
  it("le montant de la prime ne monte qu'à la validation du complément", async () => {
    await gagner(2);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(enAttente()[0]).toMatchObject({ palierRang: 2, montantHtCents: 22_200 });
    expect(prime()).toMatchObject({ palierRang: 1, montantHtCents: 11_100 });
    expect(await refuserPrime(PRIME, "à revoir")).toEqual({ ok: true });
    expect(prime()["montantHtCents"]).toBe(11_100);
  });

  it("contrat fini entre deux paliers : le palier franchi avant la fin reste dû", async () => {
    await gagner(2, "2026-12-02T10:00:00Z");
    commande(h.e, { apporteurId: A1, journees: 2, emiseAt: "2026-12-08T10:00:00Z" });
    commande(h.e, { apporteurId: A1, journees: 3, emiseAt: "2026-12-20T10:00:00Z" });
    h.e.apporteurs![0]!["resilieAt"] = new Date("2026-12-15T10:00:00Z");
    await constater();
    expect(await valider()).toEqual({ ok: true });
    await constater();
    expect(verse()).toBe(33_300);
    expect(enAttente()).toHaveLength(0);
  });

  it("contrat fini avant le plus haut palier : la première validation paie le palier couvert", async () => {
    commande(h.e, { apporteurId: A1, journees: 4, emiseAt: "2026-12-08T10:00:00Z" });
    commande(h.e, { apporteurId: A1, journees: 3, emiseAt: "2026-12-20T10:00:00Z" });
    h.e.apporteurs![0]!["resilieAt"] = new Date("2026-12-15T10:00:00Z");
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(33_300);
  });

  it("complément annulé à la main : le palier suivant paie bien son total", async () => {
    await gagner(2);
    await gagner(2);
    commissions()[1]!["statut"] = "annulee";
    await constater();
    expect(enAttente()).toHaveLength(0);
    expect(versement(2)!["statut"]).toBe("reprise");
    await gagner(3);
    expect(net()).toBe(77_700);
  });

  it("première commission annulée : aucun complément, et celui en attente est retiré", async () => {
    await gagner(2);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(enAttente()).toHaveLength(1);
    commissions()[0]!["statut"] = "annulee";
    await constater();
    expect(enAttente()).toHaveLength(0);
  });

  it("prime validée réglage éteint, puis allumé : le complément se crée et se valide", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    await gagner(2);
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    await gagner(2);
    expect(verse()).toBe(33_300);
  });

  it("2, 6, 7 puis 10 Journées, avec les seuils 2, 6 et 10 : la différence, puis rien à 7", async () => {
    h.e.paliers!.forEach((p, i) => (p["seuilJournees"] = [2, 6, 10][i]));
    h.e.challenges[0]!["reglementSha256"] = empreinte(h.e.challenges[0]!);
    await gagner(2);
    expect(verse()).toBe(11_100);
    await gagner(4);
    expect(verse()).toBe(33_300);
    commande(h.e, { apporteurId: A1, journees: 1 });
    await constater();
    expect(enAttente()).toHaveLength(0);
    await gagner(3);
    expect(commissions().map((c) => c["montantCents"])).toEqual([11_100, 22_200, 44_400]);
  });
});

describe("chaque versement a sa ligne", () => {
  it("une commission par versement, le même challenge au palier, jamais la même clé", async () => {
    await gagner(2);
    await gagner(2);
    const [un, deux] = commissions();
    expect(un!["factureId"]).toBe(PRIME);
    expect(deux!["factureId"]).toBe(versement(2)!["id"]);
    expect(deux!["id"]).toBe(versement(2)!["commissionId"]);
    expect([un, deux].map((c) => challengeIdDuPalier(c!["palier"] as string))).toEqual([CH, CH]);
  });

  it("retiré puis de nouveau dû : la même ligne se met à jour", async () => {
    await gagner(2);
    const f = commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    const { id } = versement(2)!;
    const lignes = h.e.commissions;
    h.e.commissions = lignes.filter((c) => c["factureId"] !== f);
    await constater();
    expect(versement(2)!["statut"]).toBe("refusee");
    h.e.commissions = lignes;
    await constater();
    expect(h.e.versements!.filter((v) => v["palierRang"] === 2)).toHaveLength(1);
    expect(versement(2)).toMatchObject({ id, statut: "a_valider", montantHtCents: 22_200 });
  });

  it("refus d'un complément : la trace dit lequel", async () => {
    await gagner(2);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    await refuserPrime(PRIME, "à revoir");
    expect(h.e.traces!.at(-1)).toMatchObject({
      action: "challenge_prime.complement_refuse",
      changes: { complement: true, palierRang: 2, versementId: versement(2)!["id"] },
    });
  });

  it("page ouverte avant le constat : le formulaire ne décide pas d'un complément qu'il n'a pas montré", async () => {
    await gagner(2);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    const fd = new FormData();
    for (const [k, v] of [
      ["id", PRIME],
      ["challengeId", CH],
      ["origine", "on"],
      ["motif", "à revoir"],
    ] as const)
      fd.set(k, v);
    await validerPrimeAction(fd);
    await refuserPrimeAction(fd);
    expect(enAttente()).toHaveLength(1);
    expect(verse()).toBe(11_100);
    fd.set("versement", enAttente()[0]!["id"] as string);
    fd.set("montant", String(enAttente()[0]!["montantHtCents"]));
    await validerPrimeAction(fd);
    expect(verse()).toBe(33_300);
  });
});

describe("remboursement : toutes les commissions de la prime suivent", () => {
  it("rien n'est viré : tout est gelé, puis tout est annulé", async () => {
    await gagner(2);
    await gagner(2);
    toutRembourser();
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(commissions().every((c) => !!c["litigeDepuis"])).toBe(true);
    expect(h.e.versements!.map((v) => v["statut"])).toEqual(["a_reprendre", "a_reprendre"]);
    expect(await confirmerReprisePrime(PRIME, "client remboursé")).toEqual({ ok: true });
    expect(net()).toBe(0);
    expect(prime()["statut"]).toBe("reprise");
    expect(h.e.versements!.map((v) => v["statut"])).toEqual(["reprise", "reprise"]);
    expect(h.emails).toHaveLength(2);
  });

  it("la première somme est virée : elle reste acquise, le complément est gelé puis annulé", async () => {
    await gagner(2);
    await gagner(2);
    commissions()[0]!["statut"] = "versee";
    toutRembourser();
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(commissions()[0]!["litigeDepuis"]).toBeNull();
    expect(commissions()[1]!["litigeDepuis"]).toBeTruthy();
    expect(await confirmerReprisePrime(PRIME, "client remboursé")).toEqual({ ok: true });
    expect(net()).toBe(11_100);
    expect(prime()).toMatchObject({ statut: "validee", montantHtCents: 11_100, palierRang: 1 });
    expect(h.e.versements!.map((v) => v["statut"])).toEqual(["validee", "reprise"]);
    await constater();
    expect(prime()["statut"]).toBe("validee");
    // Le compte remonte plus tard au dernier palier : son total, moins la somme gardée.
    await gagner(7);
    expect(net()).toBe(77_700);
  });

  it("tout est viré : acquis, rien ne bouge, et le complément en attente est retiré", async () => {
    await gagner(2);
    commissions()[0]!["statut"] = "versee";
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    toutRembourser();
    await constater();
    expect(prime()["statut"]).toBe("validee");
    expect(enAttente()).toHaveLength(0);
    expect(net()).toBe(11_100);
  });

  it("compte remonté, ou prime gardée : le gel est levé partout", async () => {
    await gagner(2);
    await gagner(2);
    const avant = h.e.commissions;
    toutRembourser();
    await constater();
    h.e.commissions = avant;
    await constater();
    expect(prime()["statut"]).toBe("validee");
    expect(commissions().every((c) => c["litigeDepuis"] === null)).toBe(true);
    expect(h.e.versements!.every((v) => v["statut"] === "validee")).toBe(true);
    toutRembourser();
    await constater();
    expect(await garderPrime(PRIME, "geste du dirigeant")).toEqual({ ok: true });
    expect(commissions().every((c) => c["litigeDepuis"] === null)).toBe(true);
    expect(h.e.versements!.every((v) => v["statut"] === "validee")).toBe(true);
    expect(net()).toBe(33_300);
  });

  it("panne au milieu : la prime reste à reprendre, un second clic termine sans rien reprendre deux fois", async () => {
    await gagner(2);
    await gagner(2);
    toutRembourser();
    await constater();
    const complement = commissions()[1]!["id"] as string;
    h.pannes.add(complement);
    expect(await confirmerReprisePrime(PRIME, "client remboursé")).toMatchObject({ ok: false });
    expect(prime()["statut"]).toBe("a_reprendre");
    expect(await garderPrime(PRIME, "trop tard")).toMatchObject({
      code: "commission_non_gardable",
    });
    h.pannes.clear();
    expect(await confirmerReprisePrime(PRIME, "client remboursé")).toEqual({ ok: true });
    expect(h.emails).toHaveLength(2);
    expect(net()).toBe(0);
  });

  it("fraude : les sommes virées sont reprises, les autres annulées ou retenues, aucun e-mail", async () => {
    await gagner(2);
    await gagner(2);
    await gagner(3);
    commissions()[0]!["statut"] = "versee";
    commissions()[1]!["autofactureNumero"] = "AF-1";
    expect(await reprendrePrimePourFraude(PRIME, "faux client")).toEqual({ ok: true });
    expect(commissions().map((c) => c["statut"])).toEqual(["versee", "retenue", "annulee"]);
    expect(net()).toBe(0);
    expect(prime()["statut"]).toBe("reprise");
    expect(h.e.versements!.every((v) => v["statut"] === "reprise")).toBe(true);
    expect(h.emails).toEqual([]);
  });
});

describe("reprise coupée, puis compte remonté", () => {
  it("la prime redevient validée avec une somme annulée : alerte critique", async () => {
    await gagner(2);
    await gagner(3);
    const avant = h.e.commissions.filter((c) => c["activite"] === "formation");
    toutRembourser();
    await constater();
    expect(prime()["statut"]).toBe("a_reprendre");
    // Coupure avant la dernière écriture : les commissions sont déjà annulées.
    for (const c of commissions()) c["statut"] = "annulee";
    h.e.commissions.push(...avant);
    await constater();
    expect(prime()["statut"]).toBe("validee");
    expect(h.e.alertes).toContain(`challenge-prime-remise-eteinte-${PRIME}`);
  });
});

describe("niveau regagné après une reprise : jamais perdu en silence", () => {
  const alertes = () => h.e.alertes.filter((a) => a.startsWith("challenge-niveau-regagne-"));
  const reprendreTout = async () => {
    const avant = h.e.commissions.filter((c) => c["activite"] === "formation");
    toutRembourser();
    await constater();
    expect(await confirmerReprisePrime(PRIME, "client remboursé")).toEqual({ ok: true });
    h.e.commissions.push(...avant);
  };

  it("première somme virée, compléments repris : le niveau revient, une personne est prévenue", async () => {
    await gagner(2);
    commissions()[0]!["statut"] = "versee";
    await gagner(2);
    await gagner(3);
    await reprendreTout();
    await constater();
    expect(net()).toBe(11_100);
    expect(enAttente()).toEqual([]);
    expect(alertes()).toEqual([`challenge-niveau-regagne-${PRIME}-3`]);
  });

  it("complément viré, première somme reprise : même alerte", async () => {
    await gagner(2);
    commissions()[0]!["litigeDepuis"] = new Date();
    await gagner(2);
    commissions()[1]!["statut"] = "versee";
    await reprendreTout();
    await constater();
    expect(net()).toBe(22_200);
    expect(alertes()).toEqual([`challenge-niveau-regagne-${PRIME}-2`]);
  });

  it("ligne « niveau à vérifier » : aucune alerte « réglez à la main » (elle ferait payer deux fois)", async () => {
    await gagner(2);
    commissions()[0]!["statut"] = "annulee";
    commissions()[0]!["litigeMotif"] = "[niveau à vérifier] le niveau atteint a baissé.";
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(alertes()).toEqual([]);
  });

  it("première somme annulée à la main : silence au même niveau, alerte au niveau suivant", async () => {
    await gagner(2);
    commissions()[0]!["statut"] = "annulee";
    await constater();
    expect(alertes()).toEqual([]);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    expect(alertes()).toEqual([`challenge-niveau-regagne-${PRIME}-2`]);
  });
});

describe("une erreur sur une personne n'arrête jamais les suivantes", () => {
  it("le complément de la première échoue : la seconde est tout de même mise à reprendre", async () => {
    await gagner(2);
    commande(h.e, { apporteurId: A1, journees: 2 });
    h.e.commissions.push({ id: "com-a2", statut: "due", montantCents: 11_100, litigeDepuis: null });
    h.e.primes.push({
      id: "p-a2",
      challengeId: CH,
      apporteurId: A2,
      statut: "validee",
      commissionId: "com-a2",
      motif: null,
    });
    const { prisma } = await import("@/lib/prisma");
    const panne = vi
      .spyOn(prisma.challengePrimeVersement, "create")
      .mockRejectedValue(new Error("base indisponible"));
    const r = await constaterChallengesAvecEtat(APRES);
    panne.mockRestore();
    expect(r.interrompu).toBe("technique");
    expect(h.e.primes[1]).toMatchObject({ statut: "a_reprendre" });
    expect(h.e.commissions.find((c) => c["id"] === "com-a2")!["litigeDepuis"]).toBeTruthy();
    expect(h.e.alertes).toContain(`challenge-prime-non-recomptee-${PRIME}-2027-01-01`);
  });
});

describe("après une demande d'effacement", () => {
  const marques: Array<[string, () => void]> = [
    ["la fiche", () => (h.e.apporteurs![0]!["effaceLe"] = new Date())],
    ["la prime", () => (prime()["motif"] = "effacement RGPD")],
  ];
  it.each(marques)(
    "aucun complément ne se crée seul, une seule alerte (marque sur %s)",
    async (_, m) => {
      await gagner(2);
      m();
      commande(h.e, { apporteurId: A1, journees: 7 });
      await constater();
      await constater();
      expect(enAttente()).toHaveLength(0);
      expect(new Set(h.e.alertes.filter((a) => a.includes("effacee")))).toEqual(
        new Set([`challenge-complement-personne-effacee-${PRIME}`]),
      );
      expect(prime()["statut"]).toBe("validee");
    },
  );

  it("un complément écarté par l'effacement ne revient pas, un palier plus haut non plus", async () => {
    await gagner(2);
    commande(h.e, { apporteurId: A1, journees: 2 });
    await constater();
    Object.assign(versement(2)!, { statut: "refusee", motif: "effacement RGPD" });
    commande(h.e, { apporteurId: A1, journees: 3 });
    await constater();
    expect(enAttente()).toHaveLength(0);
  });
});

describe("contrôle niveau par niveau", () => {
  const REGLEMENT =
    "La prime attend 30 jours après la remise du rapport de chaque Journée nécessaire au niveau versé.";
  /** Une commande d'un client à elle, avec un rapport par Journée (`null` : pas encore remis). */
  const vente = (journees: number, rapport: string | null) => {
    const id = commande(h.e, { apporteurId: A1, journees });
    const devis = h.e.devis.at(-1)!;
    devis["clientId"] = `client-${id}`;
    for (let i = 0; i < journees; i++)
      (h.e.garanties ??= []).push({
        clientId: `client-${id}`,
        devisId: devis["id"],
        factureId: null,
        auditMissionId: null,
        dateJournee: new Date(Date.UTC(2026, 11, 1 + i)),
        rapportRemisLe: rapport ? new Date(rapport) : null,
        demandeRecueLe: null,
        decision: null,
        archiveLe: null,
      });
    return id;
  };
  const contester = (f: string, oui = true) =>
    (h.e.commissions.find((c) => c["factureId"] === f)!["litigeDepuis"] = oui ? new Date() : null);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-01T10:00:00Z") });
    h.e.garanties = [];
    h.e.challenges[0]!["reglement"] = REGLEMENT;
    h.e.challenges[0]!["reglementSha256"] = empreinte(h.e.challenges[0]!);
  });
  afterEach(() => void vi.useRealTimers());

  it("un rapport manque : le palier atteint sans cette Journée se verse, puis la différence", async () => {
    vente(4, "2027-01-05");
    const tardive = vente(3, null);
    await constater();
    expect(prime()).toMatchObject({ palierRang: 3 });
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(33_300);
    expect(prime()).toMatchObject({ palierRang: 2, montantHtCents: 33_300 });
    await constater();
    expect(enAttente()[0]).toMatchObject({ palierRang: 3, montantHtCents: 44_400 });
    expect(await valider()).toMatchObject({ code: "rapport_non_date" });
    expect(enAttente()[0]!["motif"]).toContain("[contrôle] rapport_non_date");
    for (const g of h.e.garanties!)
      if (g["clientId"] === `client-${tardive}`) g["rapportRemisLe"] = new Date("2027-02-20");
    expect(await valider()).toMatchObject({ code: "attente_rapport" });
    vi.setSystemTime(new Date("2027-03-22T10:00:00Z"));
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(77_700);
  });

  it("une Journée contestée : le palier atteint sans elle se verse, elle attend", async () => {
    h.e.challenges[0]!["reglement"] = "Règlement d'essai.";
    h.e.challenges[0]!["reglementSha256"] = empreinte(h.e.challenges[0]!);
    vente(2, null);
    const contestee = vente(2, null);
    contester(contestee);
    await constater();
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(11_100);
    await constater();
    expect(await valider()).toMatchObject({ code: "litige" });
    contester(contestee, false);
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(33_300);
  });

  it("aucun palier sans la Journée qui manque : refus, avec sa raison", async () => {
    vente(1, "2027-01-05");
    vente(1, null);
    await constater();
    expect(await valider()).toMatchObject({ code: "rapport_non_date" });
    expect(verse()).toBe(0);
  });

  it("complément au dernier palier, seul celui du milieu est prêt : il se verse, l'autre garde sa différence", async () => {
    vente(2, "2027-01-05");
    await constater();
    await valider();
    vente(2, "2027-01-05");
    vente(3, null);
    await constater();
    expect(enAttente()[0]).toMatchObject({ palierRang: 3, montantHtCents: 66_600 });
    expect(await valider()).toEqual({ ok: true });
    expect(verse()).toBe(33_300);
    expect(enAttente()[0]).toMatchObject({ palierRang: 3, montantHtCents: 44_400 });
    const r = await Promise.all([valider(), valider()]);
    expect(r.every((x) => !x.ok)).toBe(true);
    for (const g of h.e.garanties!) g["rapportRemisLe"] = new Date("2027-01-05");
    const deux = await Promise.all([valider(), valider()]);
    expect(deux.filter((x) => x.ok)).toHaveLength(1);
    expect(verse()).toBe(77_700);
  });

  it("le palier du milieu refusé par une personne ne se verse pas par le clic sur le suivant", async () => {
    vente(2, "2027-01-05");
    await constater();
    await valider();
    vente(2, "2027-01-05");
    await constater();
    await refuserPrime(PRIME, "à revoir");
    vente(3, null);
    await constater();
    expect(await valider()).toMatchObject({ code: "rapport_non_date" });
    expect(verse()).toBe(11_100);
  });

  it.each(["éteint", "allumé"])(
    "challenge d'avant les niveaux, réglage %s : une Journée contestée retient toute la prime, comme avant",
    async (reglage) => {
      if (reglage === "éteint") delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
      h.e.paliers = [];
      h.e.challenges = [challenge({ seuil: 2, primeHtCents: 11_100, version: null })];
      vente(2, null);
      const contestee = vente(1, null);
      contester(contestee);
      await constater();
      expect(await valider()).toMatchObject({ code: "litige" });
      contester(contestee, false);
      expect(await valider()).toEqual({ ok: true });
      await constater();
      expect(verse()).toBe(11_100);
      expect(enAttente()).toHaveLength(0);
    },
  );
});
